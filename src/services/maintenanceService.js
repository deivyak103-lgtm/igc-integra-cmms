// src/services/maintenanceService.js
import { db } from '../config/firebase';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  getDoc
} from 'firebase/firestore';
import { getEquipment, updateEquipment, getZones, updateZone } from './assetsService';

const STORAGE_KEYS = {
  PREVENTIVE_PLANS: 'igc_preventive_cache',
  SPECIALTIES: 'igc_custom_specialties_v2',
  WORK_ORDERS: 'igc_workorders_cache',
  DELETED_PLANS: 'igc_deleted_preventive_ids'
};

const obtenerSetPlanesEliminados = () => {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEYS.DELETED_PLANS) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarPlanesEliminados = (ids = []) => {
  try {
    const setActual = obtenerSetPlanesEliminados();
    ids.forEach((id) => {
      if (id) setActual.add(id);
    });
    localStorage.setItem(STORAGE_KEYS.DELETED_PLANS, JSON.stringify(Array.from(setActual)));
  } catch {
    // Ignorar error de storage
  }
};

// ============================================================================
// 1. CATÁLOGO DE ESPECIALIDADES TÉCNICAS EDITABLES (FIRESTORE + LOCAL)
// ============================================================================
export const DEFAULT_SPECIALTIES = [
  'Ingeniería Hospitalaria (Norma NFPA 99)',
  'Gases Medicinales y Vacío Clínico',
  'Sistemas HVAC, Chillers y Salas Limpias (ASHRAE 170)',
  'Electromedicina y Soporte de Vida',
  'Potencia Eléctrica, Plantas de Emergencia y Tableros LIM',
  'Infraestructura y Obras Civiles Clínicas',
  'Sistemas Hidroneumáticos, Bombas y Tratamiento de Agua',
  'Esterilización, Autoclaves y Vapor Clínico'
];

export const getSpecialties = async () => {
  try {
    const ref = doc(db, 'igc_config', 'especialidades_tecnicas');
    const snap = await getDoc(ref);
    if (snap.exists() && Array.isArray(snap.data().lista)) {
      const listaRemota = snap.data().lista;
      localStorage.setItem(STORAGE_KEYS.SPECIALTIES, JSON.stringify(listaRemota));
      return listaRemota;
    }
  } catch (err) {
    console.warn('Leyendo especialidades técnicas desde caché local:', err);
  }

  const guardadas = JSON.parse(localStorage.getItem(STORAGE_KEYS.SPECIALTIES) || 'null');
  if (Array.isArray(guardadas) && guardadas.length > 0) {
    return guardadas;
  }

  localStorage.setItem(STORAGE_KEYS.SPECIALTIES, JSON.stringify(DEFAULT_SPECIALTIES));
  return DEFAULT_SPECIALTIES;
};

export const addSpecialty = async (nuevaEspecialidad) => {
  const limpia = String(nuevaEspecialidad || '').trim();
  if (!limpia) return await getSpecialties();

  const actuales = await getSpecialties();
  if (actuales.some((e) => e.toLowerCase() === limpia.toLowerCase())) {
    return actuales;
  }

  const actualizadas = [...actuales, limpia];
  localStorage.setItem(STORAGE_KEYS.SPECIALTIES, JSON.stringify(actualizadas));

  try {
    await setDoc(
      doc(db, 'igc_config', 'especialidades_tecnicas'),
      { lista: actualizadas, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn('Especialidad guardada en almacenamiento local:', err);
  }

  return actualizadas;
};

export const deleteSpecialty = async (nombreEspecialidad) => {
  const actuales = await getSpecialties();
  const filtradas = actuales.filter((e) => e !== nombreEspecialidad);
  localStorage.setItem(STORAGE_KEYS.SPECIALTIES, JSON.stringify(filtradas));

  try {
    await setDoc(
      doc(db, 'igc_config', 'especialidades_tecnicas'),
      { lista: filtradas, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn('Especialidad eliminada en almacenamiento local:', err);
  }

  return filtradas;
};

// ============================================================================
// 2. CÁLCULO DE FRECUENCIA ABIERTA Y SEMÁFORO DE CONFIABILIDAD (FECHA + HORÓMETRO)
// ============================================================================
export const UNIDADES_FRECUENCIA = [
  'Horas de uso',
  'Días',
  'Semanas',
  'Meses',
  'Años'
];

export const calcularSiguienteFechaPreventiva = (
  fechaBaseISO,
  cantidad = 1,
  unidad = 'Meses'
) => {
  const cantNum = Math.max(1, Number(cantidad) || 1);
  const base = fechaBaseISO ? new Date(`${fechaBaseISO}T12:00:00`) : new Date();
  if (isNaN(base.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }

  const u = String(unidad || '').toLowerCase();
  if (u.includes('hora')) {
    // Para planes por horas de uso, estimamos control visual a 15 días además del horómetro
    base.setDate(base.getDate() + 15);
  } else if (u.includes('día') || u.includes('dia')) {
    base.setDate(base.getDate() + cantNum);
  } else if (u.includes('semana')) {
    base.setDate(base.getDate() + cantNum * 7);
  } else if (u.includes('mes')) {
    base.setMonth(base.getMonth() + cantNum);
  } else if (u.includes('año') || u.includes('ano')) {
    base.setFullYear(base.getFullYear() + cantNum);
  } else {
    base.setDate(base.getDate() + 30);
  }

  return base.toISOString().slice(0, 10);
};

export const evaluarSemaforoPreventivo = (plan) => {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const hoyMs = new Date(`${hoyISO}T00:00:00`).getTime();

  // Si es por Horas de uso y tiene horómetro meta configurado
  if (
    String(plan.frecuenciaUnidad || '').toLowerCase().includes('hora') &&
    Number(plan.proximoHorometro) > 0 &&
    Number(plan.horometroActual) > 0
  ) {
    const restantesHoras = Number(plan.proximoHorometro) - Number(plan.horometroActual);
    if (restantesHoras <= 0) {
      return {
        estadoAlerta: 'VENCIDO / URGENTE',
        diasRestantes: 0,
        detalleTiempo: `Excedido por ${Math.abs(restantesHoras)} Horas de uso`,
        colorHex: '#dc2626',
        bgHex: '#fee2e2'
      };
    }
    if (restantesHoras <= 50) {
      return {
        estadoAlerta: 'PRÓXIMO A VENCER',
        diasRestantes: 5,
        detalleTiempo: `Restan ${restantesHoras} Horas de uso`,
        colorHex: '#d97706',
        bgHex: '#fef3c7'
      };
    }
  }

  const proxISO = plan.proximaFecha || hoyISO;
  const proxMs = new Date(`${proxISO}T00:00:00`).getTime();
  const diffDias = Math.round((proxMs - hoyMs) / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    return {
      estadoAlerta: 'VENCIDO / URGENTE',
      diasRestantes: diffDias,
      detalleTiempo: `Vencido hace ${Math.abs(diffDias)} día(s)`,
      colorHex: '#dc2626',
      bgHex: '#fee2e2'
    };
  }
  if (diffDias <= 7) {
    return {
      estadoAlerta: 'PRÓXIMO A VENCER',
      diasRestantes: diffDias,
      detalleTiempo: diffDias === 0 ? 'Vence HOY' : `Vence en ${diffDias} día(s)`,
      colorHex: '#d97706',
      bgHex: '#fef3c7'
    };
  }
  return {
    estadoAlerta: 'AL DÍA / EN RANGO',
    diasRestantes: diffDias,
    detalleTiempo: `Programado en ${diffDias} días`,
    colorHex: '#059669',
    bgHex: '#dcfce7'
  };
};

// ============================================================================
// 3. CONSTANTE DE SEMILLA (VACÍA POR DEFECTO PARA EVITAR RESURRECCIÓN ZOMBIE)
// ============================================================================
export const INITIAL_PREVENTIVE_PLANS_SEED = [];

// ============================================================================
// 4. CRUD DE BIBLIOTECA DE PLANES PREVENTIVOS MAESTROS (CON BORRADO REAL EN NUBE)
// ============================================================================
export const getPreventivePlans = async () => {
  const eliminados = obtenerSetPlanesEliminados();
  const mapa = new Map();

  try {
    const snap = await getDocs(collection(db, 'preventivePlans'));
    snap.forEach((d) => {
      if (!eliminados.has(d.id)) {
        mapa.set(d.id, { id: d.id, ...d.data() });
      }
    });
  } catch (err) {
    console.warn('Leyendo planes preventivos desde caché local:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.PREVENTIVE_PLANS) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (loc && loc.id && !eliminados.has(loc.id) && !mapa.has(loc.id)) {
          mapa.set(loc.id, loc);
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const base = Array.from(mapa.values());

  const enriquecidos = base.map((p) => {
    const cant = Number(p.frecuenciaCantidad) || 1;
    const unid = p.frecuenciaUnidad || 'Meses';
    const semaforo = evaluarSemaforoPreventivo({
      ...p,
      frecuenciaCantidad: cant,
      frecuenciaUnidad: unid
    });

    return {
      ...p,
      frecuenciaCantidad: cant,
      frecuenciaUnidad: unid,
      frecuencia: `Cada ${cant} ${unid}`,
      equiposLigadosIds: Array.isArray(p.equiposLigadosIds) ? p.equiposLigadosIds : [],
      zonasLigadasIds: Array.isArray(p.zonasLigadasIds) ? p.zonasLigadasIds : [],
      actividadesChecklist: Array.isArray(p.actividadesChecklist) ? p.actividadesChecklist : [],
      ...semaforo
    };
  });

  localStorage.setItem(STORAGE_KEYS.PREVENTIVE_PLANS, JSON.stringify(enriquecidos));
  return enriquecidos;
};

export const createPreventivePlan = async (planData) => {
  const cant = Math.max(1, Number(planData.frecuenciaCantidad) || 1);
  const unid = planData.frecuenciaUnidad || 'Meses';
  const etiquetaFrecuencia = `Cada ${cant} ${unid}`;
  const idDoc = planData.id || 'plan-' + Date.now();

  const nuevoPlan = {
    ...planData,
    id: idDoc,
    codigo: (planData.codigo || `MP-${String(Date.now()).slice(-4)}`).trim().toUpperCase(),
    nombre: (planData.nombre || 'Nuevo Plan Preventivo Maestro').trim(),
    frecuenciaCantidad: cant,
    frecuenciaUnidad: unid,
    frecuencia: etiquetaFrecuencia,
    equiposLigadosIds: Array.isArray(planData.equiposLigadosIds)
      ? planData.equiposLigadosIds
      : [],
    zonasLigadasIds: Array.isArray(planData.zonasLigadasIds)
      ? planData.zonasLigadasIds
      : [],
    actividadesChecklist: Array.isArray(planData.actividadesChecklist)
      ? planData.actividadesChecklist
      : [],
    createdAt: new Date().toISOString()
  };

  const semaforo = evaluarSemaforoPreventivo(nuevoPlan);
  const planConSemaforo = { ...nuevoPlan, ...semaforo };

  // Si el ID estaba en la lista de eliminados, quitarlo al volver a crearlo
  const eliminados = obtenerSetPlanesEliminados();
  if (eliminados.has(idDoc)) {
    eliminados.delete(idDoc);
    localStorage.setItem(STORAGE_KEYS.DELETED_PLANS, JSON.stringify(Array.from(eliminados)));
  }

  try {
    await setDoc(doc(db, 'preventivePlans', idDoc), planConSemaforo, { merge: true });
  } catch (err) {
    console.warn('Plan preventivo guardado en caché local:', err);
  }

  const actuales = await getPreventivePlans();
  const actualizados = [
    planConSemaforo,
    ...actuales.filter((p) => p.id !== idDoc)
  ];
  localStorage.setItem(STORAGE_KEYS.PREVENTIVE_PLANS, JSON.stringify(actualizados));

  // Sincronizar asignaciones con equipos y zonas si fueron marcados al crear
  if (
    planConSemaforo.equiposLigadosIds.length > 0 ||
    planConSemaforo.zonasLigadasIds.length > 0
  ) {
    await linkPlanToTargets(idDoc, {
      equiposIds: planConSemaforo.equiposLigadosIds,
      zonasIds: planConSemaforo.zonasLigadasIds
    });
  }

  return planConSemaforo;
};

export const updatePreventivePlan = async (id, updates) => {
  const actuales = await getPreventivePlans();
  const previo = actuales.find((p) => p.id === id) || {};

  const cant = Math.max(
    1,
    Number(updates.frecuenciaCantidad ?? previo.frecuenciaCantidad ?? 1)
  );
  const unid = updates.frecuenciaUnidad || previo.frecuenciaUnidad || 'Meses';

  const fusionado = {
    ...previo,
    ...updates,
    id,
    frecuenciaCantidad: cant,
    frecuenciaUnidad: unid,
    frecuencia: `Cada ${cant} ${unid}`,
    updatedAt: new Date().toISOString()
  };

  const semaforo = evaluarSemaforoPreventivo(fusionado);
  const finalPlan = { ...fusionado, ...semaforo };

  try {
    if (id) {
      await setDoc(doc(db, 'preventivePlans', id), finalPlan, { merge: true });
    }
  } catch (err) {
    console.warn('Actualizando plan preventivo en local:', err);
  }

  const actualizados = actuales.map((p) => (p.id === id ? finalPlan : p));
  localStorage.setItem(STORAGE_KEYS.PREVENTIVE_PLANS, JSON.stringify(actualizados));
  return finalPlan;
};

export const deletePreventivePlan = async (id) => {
  if (!id) return false;
  agregarPlanesEliminados([id]);

  const actuales = await getPreventivePlans();
  const filtrados = actuales.filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEYS.PREVENTIVE_PLANS, JSON.stringify(filtrados));

  try {
    await deleteDoc(doc(db, 'preventivePlans', id)).catch(() => {});
  } catch (err) {
    console.warn('Eliminando plan preventivo en local:', err);
  }

  return true;
};

export const clearAllPreventivePlansToZero = async () => {
  const actuales = await getPreventivePlans();
  const ids = actuales.map((p) => p.id);
  agregarPlanesEliminados([
    ...ids,
    'plan-mp-nfpa99-vacio',
    'plan-mp-hvac-quirofano',
    'plan-mp-chiller-horas',
    'plan-mp-001',
    'plan-mp-002',
    'plan-mp-003'
  ]);
  localStorage.setItem(STORAGE_KEYS.PREVENTIVE_PLANS, JSON.stringify([]));

  for (const idBorrar of ids) {
    try {
      await deleteDoc(doc(db, 'preventivePlans', idBorrar)).catch(() => {});
    } catch {
      // Ignorar
    }
  }
  return true;
};

// ============================================================================
// 5. VINCULACIÓN MÚLTIPLE BIDIRECCIONAL (LIGAR / DESLIGAR A EQUIPOS Y ÁREAS)
// ============================================================================
export const linkPlanToTargets = async (planId, { equiposIds = [], zonasIds = [] }) => {
  const planes = await getPreventivePlans();
  const plan = planes.find((p) => p.id === planId);
  if (!plan) return null;

  const etiquetaPlan = `${plan.codigo} (${plan.frecuencia})`;

  // 1. Actualizar el Plan Maestro con los nuevos arreglos de IDs ligados
  const planActualizado = await updatePreventivePlan(planId, {
    equiposLigadosIds: equiposIds,
    zonasLigadasIds: zonasIds
  });

  // 2. Sincronizar con el Parque Tecnológico (Módulo 3)
  try {
    const todosEquipos = await getEquipment();
    for (const eq of todosEquipos) {
      const estabaLigado = (plan.equiposLigadosIds || []).includes(eq.id);
      const ahoraLigado = equiposIds.includes(eq.id);

      if (ahoraLigado) {
        await updateEquipment(eq.id, {
          planLigado: etiquetaPlan,
          proximaOT: plan.proximaFecha
        });
      } else if (estabaLigado && !ahoraLigado) {
        await updateEquipment(eq.id, {
          planLigado: 'Sin plan ligado'
        });
      }
    }
  } catch (e) {
    console.warn('Sincronizando equipos con plan preventivo:', e);
  }

  // 3. Sincronizar con el Árbol de Localizaciones (Módulo 2)
  try {
    const todasZonas = await getZones();
    for (const zn of todasZonas) {
      const estabaLigada = (plan.zonasLigadasIds || []).includes(zn.id);
      const ahoraLigada = zonasIds.includes(zn.id);

      if (ahoraLigada) {
        await updateZone(zn.id, {
          planAsignado: etiquetaPlan
        });
      } else if (estabaLigada && !ahoraLigada) {
        await updateZone(zn.id, {
          planAsignado: 'Sin plan'
        });
      }
    }
  } catch (e) {
    console.warn('Sincronizando zonas con plan preventivo:', e);
  }

  return planActualizado;
};

// ============================================================================
// 6. GENERACIÓN DE OTs PREVENTIVAS CON CORRELATIVO SECUENCIAL OT-00100
// ============================================================================
export const executePreventivePlanCycle = async ({
  plan,
  tecnicoAsignado = 'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Sede Principal'
}) => {
  const [todosEquipos, todasZonas] = await Promise.all([getEquipment(), getZones()]);

  const equiposObjetivo = todosEquipos.filter((e) =>
    (plan.equiposLigadosIds || []).includes(e.id)
  );
  const zonasObjetivo = todasZonas.filter((z) =>
    (plan.zonasLigadasIds || []).includes(z.id)
  );

  const objetivosParaOT = [];

  equiposObjetivo.forEach((eq) => {
    objetivosParaOT.push({
      equipoId: eq.id,
      equipoCodigo: eq.codigo,
      equipoNombre: eq.nombre,
      ubicacion: eq.ubicacion || sedeActivaNombre,
      sedeId: eq.sedeId || (sedeActivaId === 'TODAS' ? '' : sedeActivaId)
    });
  });

  // Si no hay equipos ligados pero sí áreas físicas ligadas, generar OT para el área
  if (objetivosParaOT.length === 0 && zonasObjetivo.length > 0) {
    zonasObjetivo.forEach((zn) => {
      objetivosParaOT.push({
        equipoId: zn.id,
        equipoCodigo: zn.codigo,
        equipoNombre: `Infraestructura / Ambiente: ${zn.nombre}`,
        ubicacion: zn.nombre,
        sedeId: zn.sedeId || (sedeActivaId === 'TODAS' ? '' : sedeActivaId)
      });
    });
  }

  // Si es un plan libre sin objetivos ligados aún, generar 1 OT general del plan
  if (objetivosParaOT.length === 0) {
    objetivosParaOT.push({
      equipoId: plan.id,
      equipoCodigo: plan.codigo,
      equipoNombre: plan.nombre,
      ubicacion: sedeActivaNombre,
      sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
    });
  }

  const hoyISO = new Date().toISOString().slice(0, 10);
  const otsGuardadas = JSON.parse(localStorage.getItem(STORAGE_KEYS.WORK_ORDERS) || '[]');
  const otsExistentes = Array.isArray(otsGuardadas) ? otsGuardadas : [];

  // Calcular el siguiente número correlativo limpio (OT-00100, OT-00101...) sin saltos por timestamps
  const numsExistentes = otsExistentes
    .map((o) => {
      const m = String(o?.folio || '').match(/^OT-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !isNaN(n) && n >= 100 && n < 1000);

  let siguienteNumeroOT = numsExistentes.length > 0 ? Math.max(...numsExistentes) + 1 : 100;
  const nuevasOTsCreadas = [];

  for (let i = 0; i < objetivosParaOT.length; i++) {
    const obj = objetivosParaOT[i];
    const folioSecuencial = `OT-${String(siguienteNumeroOT).padStart(5, '0')}`;
    siguienteNumeroOT++;

    const checklistFormateado = (plan.actividadesChecklist || []).map((desc, idx) => ({
      id: `prev-act-${Date.now()}-${i}-${idx}`,
      descripcion: typeof desc === 'string' ? desc : desc.descripcion || 'Actividad preventiva',
      completada: false
    }));

    const otId = `ot-${Date.now()}-${i}`;
    const nuevaOT = {
      id: otId,
      folio: folioSecuencial,
      planPreventivoId: plan.id,
      planPreventivoCodigo: plan.codigo,
      titulo: `[${plan.codigo}] ${plan.nombre} (${plan.frecuencia})`,
      title: `[${plan.codigo}] ${plan.nombre} (${plan.frecuencia})`,
      equipoId: obj.equipoId,
      equipoCodigo: obj.equipoCodigo,
      equipoNombre: obj.equipoNombre,
      equipmentName: obj.equipoNombre,
      ubicacion: obj.ubicacion,
      sedeId: obj.sedeId,
      sedeNombre: sedeActivaNombre,
      tipo: 'Preventivo Programado',
      prioridad: 'Alta',
      estado: 'Por Hacer',
      status: 'Por Hacer',
      tecnicoAsignado,
      fechaProgramada: hoyISO,
      avancePct: 0,
      diagnosticoIA: `■ PLAN PREVENTIVO MAESTRO: ${plan.codigo} — ${plan.nombre}\nEspecialidad: ${plan.especialidad}\nFrecuencia Configurada: ${plan.frecuencia} (${plan.origenCriterio || 'Norma NFPA 99'})\n\n■ PROTOCOLO DE EJECUCIÓN:\n${plan.protocoloTexto || 'Ejecutar lista de verificación adjunta.'}`,
      actividades: checklistFormateado,
      fotosEvidencia: [],
      costoTotalUSD: 0,
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', otId), nuevaOT, { merge: true });
    } catch {
      // Fallback local
    }

    nuevasOTsCreadas.push(nuevaOT);
    otsExistentes.unshift(nuevaOT);
  }

  localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(otsExistentes));

  // Reprogramar automáticamente el siguiente ciclo del Plan Preventivo
  const nuevaProximaFecha = calcularSiguienteFechaPreventiva(
    hoyISO,
    plan.frecuenciaCantidad,
    plan.frecuenciaUnidad
  );

  const esPorHoras = String(plan.frecuenciaUnidad || '').toLowerCase().includes('hora');
  const nuevoProximoHorometro = esPorHoras
    ? Number(plan.horometroActual || 0) + Number(plan.frecuenciaCantidad || 500)
    : Number(plan.proximoHorometro || 0);

  const planReprogramado = await updatePreventivePlan(plan.id, {
    ultimaEjecucion: hoyISO,
    proximaFecha: nuevaProximaFecha,
    proximoHorometro: nuevoProximoHorometro
  });

  return {
    otsGeneradas: nuevasOTsCreadas,
    planReprogramado
  };
};

// ============================================================================
// 7. HELPERS DE ÓRDENES DE TRABAJO Y ALIAS UNIVERSALES (ESPAÑOL / INGLÉS)
// ============================================================================
export const getWorkOrders = async () => {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.WORK_ORDERS) || '[]');
};

export const evaluarEstadoSemaforoPlan = evaluarSemaforoPreventivo;
export const obtenerPlanesPreventivos = getPreventivePlans;
export const fetchPreventivePlans = getPreventivePlans;
export const crearPlanPreventivo = createPreventivePlan;
export const addPreventivePlan = createPreventivePlan;
export const savePreventivePlan = createPreventivePlan;
export const actualizarPlanPreventivo = updatePreventivePlan;
export const eliminarPlanPreventivo = deletePreventivePlan;
export const ligarPlanAEquiposYZonas = linkPlanToTargets;
export const ejecutarCicloPreventivo = executePreventivePlanCycle;
export const obtenerEspecialidades = getSpecialties;
export const agregarEspecialidad = addSpecialty;
export const eliminarEspecialidad = deleteSpecialty;

export default {
  DEFAULT_SPECIALTIES,
  UNIDADES_FRECUENCIA,
  INITIAL_PREVENTIVE_PLANS_SEED,
  getSpecialties,
  obtenerEspecialidades,
  addSpecialty,
  agregarEspecialidad,
  deleteSpecialty,
  eliminarEspecialidad,
  getPreventivePlans,
  obtenerPlanesPreventivos,
  fetchPreventivePlans,
  createPreventivePlan,
  crearPlanPreventivo,
  addPreventivePlan,
  savePreventivePlan,
  updatePreventivePlan,
  actualizarPlanPreventivo,
  deletePreventivePlan,
  eliminarPlanPreventivo,
  clearAllPreventivePlansToZero,
  linkPlanToTargets,
  ligarPlanAEquiposYZonas,
  executePreventivePlanCycle,
  ejecutarCicloPreventivo,
  calcularSiguienteFechaPreventiva,
  evaluarSemaforoPreventivo,
  evaluarEstadoSemaforoPlan,
  getWorkOrders
};