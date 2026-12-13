import React, { useState, useEffect } from 'react';
import { db } from '../../config/firebase';
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';
import * as XLSX from 'xlsx';

import CorporateLogo from '../../components/CorporateLogo';
import { getZones } from '../../services/assetsService';
import { saveMasterCatalogItem } from '../../services/financeService';

import {
  Calculator,
  Wind,
  Thermometer,
  Users,
  Cpu,
  Layers,
  Printer,
  FileSpreadsheet,
  Save,
  Trash2,
  Plus,
  CheckCircle2,
  Activity,
  Building2,
  BookOpen
} from 'lucide-react';

const STORAGE_KEY_CALCULOS = 'igc_engineering_calculations_v1';

// 1. Presets de Ambientes según ASHRAE 170 / Confort Comercial
const TIPOS_AMBIENTE_DISENO = [
  {
    id: 'QUIROFANO_CAT1',
    nombre: '⚕️ Quirófano Hospitalario (ASHRAE 170 / NFPA 99 Cat. 1)',
    tempInteriorC: 20,
    achRenovaciones: 20,
    pctAireExterior: 30,
    wIluminacionM2: 25,
    calorPersonaBTU: 1000 // 450 sensible + 550 latente (equipo quirúrgico)
  },
  {
    id: 'UCI_CUIDADOS_INTENSIVOS',
    nombre: '🏥 Unidad de Cuidados Intensivos - UCI (ASHRAE 170)',
    tempInteriorC: 21,
    achRenovaciones: 6,
    pctAireExterior: 25,
    wIluminacionM2: 18,
    calorPersonaBTU: 600
  },
  {
    id: 'IMAGENOLOGIA_TOMOGRAFIA',
    nombre: '☢️ Sala de Tomografía / Resonancia / Rayos X',
    tempInteriorC: 19,
    achRenovaciones: 6,
    pctAireExterior: 20,
    wIluminacionM2: 15,
    calorPersonaBTU: 550
  },
  {
    id: 'HOSPITALIZACION_CONSULTORIO',
    nombre: '🩺 Habitación Hospitalización / Consultorio Médico',
    tempInteriorC: 22,
    achRenovaciones: 4,
    pctAireExterior: 15,
    wIluminacionM2: 12,
    calorPersonaBTU: 450
  },
  {
    id: 'OFICINA_COMERCIAL',
    nombre: '🏢 Oficina Corporativa / Sala de Juntas / Comercio',
    tempInteriorC: 23,
    achRenovaciones: 2,
    pctAireExterior: 10,
    wIluminacionM2: 12,
    calorPersonaBTU: 450
  },
  {
    id: 'SALA_SERVIDORES_TABLEROS',
    nombre: '⚡ Cuarto de Servidores / UPS / Tableros Eléctricos',
    tempInteriorC: 20,
    achRenovaciones: 2,
    pctAireExterior: 5,
    wIluminacionM2: 10,
    calorPersonaBTU: 450
  }
];

// 2. Características Térmicas de Paredes (Coeficiente Global U en W/m²·K)
const TIPOS_PAREDES = [
  {
    id: 'BLOQUE_ESTANDAR',
    nombre: 'Bloque de arcilla/concreto 15 cm frisado ambas caras (Estándar)',
    uValue: 2.15
  },
  {
    id: 'CONCRETO_ARMADO',
    nombre: 'Muro de concreto armado estructural sin aislamiento (Alta transmisión)',
    uValue: 2.85
  },
  {
    id: 'DRYWALL_AISLADO',
    nombre: 'Tabiquería Drywall / Yeso con lana mineral interna (Aislamiento medio)',
    uValue: 0.95
  },
  {
    id: 'PARED_DOBLE_CAMARA',
    nombre: 'Pared doble de mampostería con cámara de aire / anime',
    uValue: 0.85
  },
  {
    id: 'PANEL_PIR_QUIRURGICO',
    nombre: 'Panel Termoacústico Hospitalario PIR / Poliuretano (Alta eficiencia)',
    uValue: 0.45
  }
];

// 3. Características de Techo / Losa Superior (Coeficiente U en W/m²·K)
const TIPOS_TECHO = [
  {
    id: 'ENTREPISO_CLIMATIZADO',
    nombre: 'Entrepiso intermedio (Tiene otro piso climatizado arriba)',
    uValue: 0.55
  },
  {
    id: 'ENTREPISO_NO_CLIMATIZADO',
    nombre: 'Entrepiso bajo área no climatizada / Plafón con retorno',
    uValue: 1.35
  },
  {
    id: 'AZOTEA_AISLADA',
    nombre: 'Azotea / Placa superior impermeabilizada con aislamiento térmico',
    uValue: 1.15
  },
  {
    id: 'AZOTEA_EXPUESTA_SOL',
    nombre: 'Placa / Techo expuesto directamente al sol sin aislamiento (Crítico)',
    uValue: 2.75
  }
];

// 4. Exposición Solar y Ventanas
const ORIENTACIONES_SOLARES = [
  { id: 'SIN_SOL_INTERIOR', nombre: 'Recinto Interior (Sin paredes al sol ni ventanas)', factorSolarW: 0 },
  { id: 'NORTE_SUR', nombre: 'Exposición Norte / Sur (Incidencia solar moderada)', factorSolarW: 165 },
  { id: 'ESTE_MANANA', nombre: 'Exposición Este (Sol directo en la mañana)', factorSolarW: 260 },
  { id: 'OESTE_TARDE', nombre: 'Exposición Oeste / Suroeste (Sol crítico de tarde)', factorSolarW: 340 }
];

// Capacidades Comerciales Estándar de Equipos HVAC
const CAPACIDADES_COMERCIALES_BTU = [
  { btu: 12000, tr: 1.0, nombre: 'Unidad 12,000 BTU/h (1.0 TR)' },
  { btu: 18000, tr: 1.5, nombre: 'Unidad 18,000 BTU/h (1.5 TR)' },
  { btu: 24000, tr: 2.0, nombre: 'Unidad 24,000 BTU/h (2.0 TR)' },
  { btu: 36000, tr: 3.0, nombre: 'Unidad 36,000 BTU/h (3.0 TR)' },
  { btu: 48000, tr: 4.0, nombre: 'Unidad 48,000 BTU/h (4.0 TR)' },
  { btu: 60000, tr: 5.0, nombre: 'Unidad 60,000 BTU/h (5.0 TR)' },
  { btu: 90000, tr: 7.5, nombre: 'UMA / Compacto 90,000 BTU/h (7.5 TR)' },
  { btu: 120000, tr: 10.0, nombre: 'UMA / Compacto 120,000 BTU/h (10.0 TR)' },
  { btu: 180000, tr: 15.0, nombre: 'Sistema Agua Helada / UMA 180,000 BTU/h (15.0 TR)' },
  { btu: 240000, tr: 20.0, nombre: 'Sistema Agua Helada / UMA 240,000 BTU/h (20.0 TR)' }
];

const formatearFechaDDMMYYYY = (fechaISO) => {
  if (!fechaISO) return '10/11/2026';
  const partes = String(fechaISO).slice(0, 10).split('-');
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  return fechaISO;
};

export default function EngineeringCalculators({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo
}) {
  // Pestañas del Módulo 11: 'HVAC_BTU' | 'GASES_NFPA99' | 'HISTORIAL_MEMORIAS'
  const [pestanaActiva, setPestanaActiva] = useState('HVAC_BTU');

  const [sedes, setSedes] = useState([]);
  const [memoriasGuardadas, setMemoriasGuardadas] = useState([]);
  const [notificacion, setNotificacion] = useState('');

  // Datos del Proyecto y Sede / Cliente (Se autocompletan al elegir la Sede)
  const [datosProyecto, setDatosProyecto] = useState({
    codigoMemoria: 'MEM-HVAC-001',
    sedeId: 'sede-hcc-caracas',
    codigoCliente: 'HCC',
    clienteNombre: 'HOSPITAL DE CLINICAS CARACAS',
    clienteRif: 'J 00107494-5',
    direccionFiscal:
      'Av. Panteón con calle Alameda, Urbanización San Bernardino, Caracas 1010, Distrito Capital',
    atencionA: 'Ing. Eddy Perez',
    nombreEspacioEvaluado: 'Quirófano Inteligente N° 1 — Piso 2',
    fechaCalculo: new Date().toISOString().slice(0, 10)
  });

  // Parámetros Físicos de la Calculadora Térmica HVAC en BTU/h
  const [paramHVAC, setParamHVAC] = useState({
    tipoAmbienteId: 'QUIROFANO_CAT1',
    largoM: 7.0,
    anchoM: 6.5,
    alturaM: 3.0,
    tempExteriorC: 33,
    tempInteriorC: 20,
    tipoParedId: 'DRYWALL_AISLADO',
    paredesExpuestasSolCount: 1,
    tipoTechoId: 'ENTREPISO_CLIMATIZADO',
    orientacionSolarId: 'OESTE_TARDE',
    areaVentanasM2: 2.5,
    cantidadPersonas: 8,
    calorPorPersonaBTU: 1000,
    potenciaEquiposMedicosW: 2400,
    wIluminacionM2: 25,
    achRenovacionesHora: 20,
    pctAireExterior: 30,
    factorSeguridadPct: 10
  });

  // Parámetros de la Calculadora de Gases Medicinales NFPA 99 (Pestaña 2)
  const [paramGases, setParamGases] = useState({
    tipoGas: 'Oxígeno Medicinal (O2) — 55 PSI Nominal',
    cantidadTomasCriticas: 12,
    factorSimultaneidadPct: 85,
    longitudTuberiaM: 45,
    caidaPresionMaxPSI: 2.5
  });

  useEffect(() => {
    cargarSedesYMemorias();
  }, [sedeActivaId]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4200);
  };

  const cargarSedesYMemorias = async () => {
    try {
      const listaZonas = await getZones();
      const sedesRaiz = listaZonas.filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE'
      );
      setSedes(sedesRaiz);

      const sedePorDefecto =
        sedeActivaId !== 'TODAS'
          ? sedesRaiz.find((s) => s.id === sedeActivaId) || sedesRaiz[0]
          : sedesRaiz[0];

      if (sedePorDefecto) {
        aplicarDatosSedeSeleccionada(sedePorDefecto.id, sedesRaiz);
      }

      // Cargar Memorias de Cálculo guardadas
      const listaMem = [];
      try {
        const snap = await getDocs(collection(db, 'engineeringCalculations'));
        snap.forEach((d) => listaMem.push({ id: d.id, ...d.data() }));
      } catch {
        // Fallback local
      }

      const locales = JSON.parse(localStorage.getItem(STORAGE_KEY_CALCULOS) || '[]');
      locales.forEach((loc) => {
        if (!listaMem.some((x) => x.id === loc.id)) listaMem.push(loc);
      });
      setMemoriasGuardadas(listaMem);
    } catch (error) {
      console.error('Error cargando Módulo 11:', error);
    }
  };

  const aplicarDatosSedeSeleccionada = (idSede, listaSedesRef = sedes) => {
    const sObj = listaSedesRef.find((s) => s.id === idSede);
    if (!sObj) return;

    const codCli = (sObj.codigo || 'CLI').toUpperCase();
    const corr = String(memoriasGuardadas.length + 1).padStart(3, '0');

    setDatosProyecto((prev) => ({
      ...prev,
      sedeId: sObj.id,
      codigoCliente: codCli,
      codigoMemoria: `MEM-HVAC-${corr}-${codCli}`,
      clienteNombre: (sObj.nombre || '').toUpperCase(),
      clienteRif: sObj.rifCliente || 'J-00000000-0',
      direccionFiscal:
        sObj.direccionFiscal ||
        'Av. Panteón con calle Alameda, Urbanización San Bernardino, Caracas',
      atencionA: sObj.atencionContacto || 'Gerencia de Ingeniería y Mantenimiento'
    }));
  };

  // Cambiar preset de tipo de ambiente (Quirófano, UCI, Consultorio, Oficina...)
  const seleccionarTipoAmbientePreset = (idAmbiente) => {
    const preset = TIPOS_AMBIENTE_DISENO.find((a) => a.id === idAmbiente);
    if (!preset) return;

    setParamHVAC((prev) => ({
      ...prev,
      tipoAmbienteId: preset.id,
      tempInteriorC: preset.tempInteriorC,
      achRenovacionesHora: preset.achRenovaciones,
      pctAireExterior: preset.pctAireExterior,
      wIluminacionM2: preset.wIluminacionM2,
      calorPorPersonaBTU: preset.calorPersonaBTU
    }));
  };

  // ============================================================================
  // MOTOR MATEMÁTICO DE CÁLCULO TÉRMICO HVAC EN TIEMPO REAL (BTU/h, TR, CFM)
  // ============================================================================
  const calcularCargaTermicaHVAC = () => {
    const largo = Math.max(1, Number(paramHVAC.largoM) || 1);
    const ancho = Math.max(1, Number(paramHVAC.anchoM) || 1);
    const alto = Math.max(2, Number(paramHVAC.alturaM) || 2.5);

    const areaPisoM2 = largo * ancho;
    const volumenM3 = areaPisoM2 * alto;
    const volumenFt3 = volumenM3 * 35.3147;

    // 1. Diferencial de Temperatura de Diseño (ΔT)
    const tExt = Number(paramHVAC.tempExteriorC) || 32;
    const tInt = Number(paramHVAC.tempInteriorC) || 21;
    const deltaTC = Math.max(2, tExt - tInt);
    const deltaTF = deltaTC * 1.8;

    // 2. Ganancia por Conducción en Paredes (Q = U * A * ΔT * 3.41214)
    const perimetroM = 2 * (largo + ancho);
    const areaTotalParedesM2 = Math.max(0, perimetroM * alto - Number(paramHVAC.areaVentanasM2 || 0));
    const paredObj =
      TIPOS_PAREDES.find((p) => p.id === paramHVAC.tipoParedId) || TIPOS_PAREDES[0];

    // Las paredes exteriores expuestas al sol tienen mayor ΔT efectivo (+5°C equivalentes por radiación en muro)
    const numExpuestas = Math.min(4, Math.max(0, Number(paramHVAC.paredesExpuestasSolCount) || 0));
    const fraccionExpuesta = numExpuestas / 4;
    const areaParedExterior = areaTotalParedesM2 * fraccionExpuesta;
    const areaParedInterior = areaTotalParedesM2 * (1 - fraccionExpuesta);

    const qParedesExteriorBTU =
      paredObj.uValue * areaParedExterior * (deltaTC + 5) * 3.41214;
    const qParedesInteriorBTU =
      paredObj.uValue * areaParedInterior * (deltaTC * 0.45) * 3.41214;
    const qTotalParedesBTU = Math.round(qParedesExteriorBTU + qParedesInteriorBTU);

    // 3. Ganancia por Conducción en Techo / Losa Superior
    const techoObj =
      TIPOS_TECHO.find((t) => t.id === paramHVAC.tipoTechoId) || TIPOS_TECHO[0];
    const deltaTTecho =
      techoObj.id === 'AZOTEA_EXPUESTA_SOL'
        ? deltaTC + 12
        : techoObj.id === 'ENTREPISO_CLIMATIZADO'
        ? 3
        : deltaTC * 0.7;
    const qTechoBTU = Math.round(techoObj.uValue * areaPisoM2 * deltaTTecho * 3.41214);

    // 4. Ganancia por Radiación Solar y Conducción en Ventanas / Vidrios
    const orientObj =
      ORIENTACIONES_SOLARES.find((o) => o.id === paramHVAC.orientacionSolarId) ||
      ORIENTACIONES_SOLARES[0];
    const areaVidrio = Math.max(0, Number(paramHVAC.areaVentanasM2) || 0);
    const uVidrio = 3.2; // W/m²K vidrio estándar
    const qVentanasBTU = Math.round(
      areaVidrio * (uVidrio * deltaTC + orientObj.factorSolarW) * 3.41214
    );

    // 5. Carga Metabólica por Cantidad de Personas (Sensible + Latente)
    const personasCount = Math.max(0, Number(paramHVAC.cantidadPersonas) || 0);
    const btuPorPersona = Math.max(350, Number(paramHVAC.calorPorPersonaBTU) || 450);
    const qPersonasBTU = Math.round(personasCount * btuPorPersona);

    // 6. Carga Interna por Equipos Médicos / Electrónicos + Iluminación
    const wattsEquipos = Math.max(0, Number(paramHVAC.potenciaEquiposMedicosW) || 0);
    const wattsLuces = areaPisoM2 * (Number(paramHVAC.wIluminacionM2) || 15);
    const qEquiposBTU = Math.round(wattsEquipos * 3.41214);
    const qIluminacionBTU = Math.round(wattsLuces * 3.41214);

    // 7. Carga por Volumen, Renovaciones por Hora (ACH) y Aire Exterior
    const ach = Math.max(1, Number(paramHVAC.achRenovacionesHora) || 4);
    const pctOA = Math.min(100, Math.max(5, Number(paramHVAC.pctAireExterior) || 15)) / 100;

    // Caudal de aire de suministro por volumen y renovaciones
    const cfmPorRenovaciones = Math.round((volumenFt3 * ach) / 60);
    const cfmAireExterior = Math.round(cfmPorRenovaciones * pctOA);

    // Calor sensible y latente de deshumidificación del aire exterior
    const qVentilacionSensible = 1.08 * cfmAireExterior * deltaTF * 0.35;
    const qVentilacionLatente = cfmAireExterior * 18.5 * 0.35;
    const qVentilacionTotalBTU = Math.round(qVentilacionSensible + qVentilacionLatente);

    // 8. Subtotal, Factor de Seguridad y Capacidad Total en BTU/h y TR
    const subtotalBTU =
      qTotalParedesBTU +
      qTechoBTU +
      qVentanasBTU +
      qPersonasBTU +
      qEquiposBTU +
      qIluminacionBTU +
      qVentilacionTotalBTU;

    const factorSegPct = Math.max(0, Number(paramHVAC.factorSeguridadPct) || 10);
    const btuSeguridad = Math.round(subtotalBTU * (factorSegPct / 100));
    const totalBTU = subtotalBTU + btuSeguridad;
    const totalTR = Number((totalBTU / 12000).toFixed(2));
    const totalKW = Number((totalBTU / 3412.14).toFixed(2));

    // Caudal de suministro térmico requerido (400 CFM por cada Tonelada de Refrigeración)
    const cfmTermico = Math.round(totalTR * 400);
    const cfmDisenoFinal = Math.max(cfmTermico, cfmPorRenovaciones);

    // Selección del Equipo Comercial Inmediato Superior
    const equipoRecomendado =
      CAPACIDADES_COMERCIALES_BTU.find((c) => c.btu >= totalBTU) || {
        btu: Math.ceil(totalTR) * 12000,
        tr: Math.ceil(totalTR),
        nombre: `Sistema Chiller / UMA de ${Math.ceil(totalTR)} TR (${(
          Math.ceil(totalTR) * 12000
        ).toLocaleString()} BTU/h)`
      };

    return {
      areaPisoM2: Number(areaPisoM2.toFixed(2)),
      volumenM3: Number(volumenM3.toFixed(2)),
      volumenFt3: Math.round(volumenFt3),
      deltaTC,
      paredObj,
      techoObj,
      orientObj,
      qTotalParedesBTU,
      qTechoBTU,
      qVentanasBTU,
      qPersonasBTU,
      qEquiposBTU,
      qIluminacionBTU,
      qVentilacionTotalBTU,
      subtotalBTU,
      btuSeguridad,
      totalBTU,
      totalTR,
      totalKW,
      cfmDisenoFinal,
      cfmAireExterior,
      equipoRecomendado
    };
  };

  const resultadoHVAC = calcularCargaTermicaHVAC();

  // ============================================================================
  // MOTOR DE CÁLCULO DE GASES MEDICINALES NFPA 99 (ECUACIÓN DE HARRIS)
  // ============================================================================
  const calcularRedGasesNFPA99 = () => {
    const tomas = Math.max(1, Number(paramGases.cantidadTomasCriticas) || 1);
    const simult = Math.min(100, Math.max(20, Number(paramGases.factorSimultaneidadPct) || 80)) / 100;
    const longM = Math.max(5, Number(paramGases.longitudTuberiaM) || 20);
    const longFt = longM * 3.28084;

    // Caudal por toma crítica según NFPA 99 (1.5 SCFM para O2/Aire, 2.5 SCFM para Vacío Quirúrgico)
    const esVacio = paramGases.tipoGas.toLowerCase().includes('vacío');
    const scfmUnitario = esVacio ? 2.5 : 1.5;
    const caudalDisenoSCFM = Number((tomas * scfmUnitario * simult).toFixed(2));
    const caudalLPM = Number((caudalDisenoSCFM * 28.3168).toFixed(1));

    // Selección de diámetro nominal de tubería de cobre Tipo K/L según NFPA 99 Cap. 5
    let diametroNominal = '1/2" (Tipo K/L)';
    if (caudalDisenoSCFM > 8 && caudalDisenoSCFM <= 18) diametroNominal = '3/4" (Cobre Tipo K/L)';
    else if (caudalDisenoSCFM > 18 && caudalDisenoSCFM <= 40) diametroNominal = '1" (Cobre Tipo K/L)';
    else if (caudalDisenoSCFM > 40 && caudalDisenoSCFM <= 85)
      diametroNominal = '1-1/4" (Cobre Tipo K/L)';
    else if (caudalDisenoSCFM > 85) diametroNominal = '1-1/2" a 2" (Troncal Principal)';

    return {
      caudalDisenoSCFM,
      caudalLPM,
      longFt: Math.round(longFt),
      diametroNominal
    };
  };

  const resultadoGases = calcularRedGasesNFPA99();

  // Guardar Memoria de Cálculo en el Expediente de la Sede / Cliente
  const guardarMemoriaEnExpediente = async () => {
    const nuevaMemoria = {
      codigoMemoria: datosProyecto.codigoMemoria,
      fechaCalculo: datosProyecto.fechaCalculo,
      sedeId: datosProyecto.sedeId,
      codigoCliente: datosProyecto.codigoCliente,
      clienteNombre: datosProyecto.clienteNombre,
      clienteRif: datosProyecto.clienteRif,
      atencionA: datosProyecto.atencionA,
      nombreEspacioEvaluado: datosProyecto.nombreEspacioEvaluado,
      paramHVAC,
      resultadoHVAC,
      ingenieroAutor: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      createdAt: new Date().toISOString()
    };

    let docId = 'calc-' + Date.now();
    try {
      const ref = await addDoc(collection(db, 'engineeringCalculations'), nuevaMemoria);
      docId = ref.id;
    } catch {
      // Fallback local
    }

    const finalMem = { ...nuevaMemoria, id: docId };
    const actualizadas = [finalMem, ...memoriasGuardadas];
    setMemoriasGuardadas(actualizadas);
    localStorage.setItem(STORAGE_KEY_CALCULOS, JSON.stringify(actualizadas));
    mostrarAlerta(
      `✅ Memoria de Cálculo ${datosProyecto.codigoMemoria} (${resultadoHVAC.totalBTU.toLocaleString()} BTU/h | ${resultadoHVAC.totalTR} TR) respaldada en la sede ${datosProyecto.codigoCliente}.`
    );
  };

  // Enviar resultado del cálculo como Partida a la Base de Datos de Presupuestos APU (Módulo 6)
  const enviarCalculoABaseDatosPartidasAPU = async () => {
    const nuevaPartidaAPU = await saveMasterCatalogItem({
      codigo: `HVAC-${resultadoHVAC.equipoRecomendado.tr}TR`,
      capitulo: 'CAPITULO II: CLIMATIZACIÓN HOSPITALARIA Y AGUA HELADA',
      subCapitulo: `SUMINISTRO E INSTALACIÓN DE CLIMATIZACIÓN PARA ${datosProyecto.nombreEspacioEvaluado.toUpperCase()}`,
      tituloPartida: `SUMINISTRO E INSTALACIÓN DE ${resultadoHVAC.equipoRecomendado.nombre.toUpperCase()}`,
      descripcion: `EQUIPO DE CLIMATIZACIÓN DE CAPACIDAD TÉRMICA CALCULADA DE ${resultadoHVAC.totalBTU.toLocaleString()} BTU/H (${resultadoHVAC.totalTR} TR / ${resultadoHVAC.cfmDisenoFinal} CFM) PARA ÁREA DE ${resultadoHVAC.areaPisoM2} M2 (${resultadoHVAC.volumenM3} M3), DISEÑADO PARA T_EXT=${paramHVAC.tempExteriorC}°C Y T_INT=${paramHVAC.tempInteriorC}°C CON ${paramHVAC.cantidadPersonas} OCUPANTES`,
      incluye: 'MEMORIA DE CÁLCULO TÉRMICO ASHRAE 170, MONTAJE ELECTROMECÁNICO Y PUESTA EN MARCHA',
      unidad: 'UND',
      precioUnitarioUSD: Math.round(resultadoHVAC.totalTR * 980)
    });

    mostrarAlerta(
      `💼 Partida "${nuevaPartidaAPU.codigo}" creada en tu Base de Datos de Partidas (Módulo 6) lista para cotizar.`
    );
  };

  const firmaCEOImagen = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* CSS DE IMPRESIÓN PDF LIMPIA EN 1 SOLA PÁGINA */}
      <style>{`
        @media print {
          @page {
            size: portrait;
            margin: 10mm 12mm;
          }
          .no-print {
            display: none !important;
          }
          .only-print-calc {
            display: block !important;
            width: 100% !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-calc {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA OFICIAL PDF: MEMORIA DE CÁLCULO DE CARGA TÉRMICA HVAC (1 PÁGINA)
         ======================================================================== */}
      <div className="only-print-calc">
        {/* Encabezado Oficial estilo Propuesta */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '14px'
          }}
        >
          <div>
            <CorporateLogo height={62} />
            <div style={{ fontSize: '12px', fontWeight: '600', marginTop: '2px', paddingLeft: '4px' }}>
              Rif: J-507899632
            </div>
          </div>

          <div style={{ fontSize: '18px', fontWeight: '800', textAlign: 'center' }}>
            MEMORIA DE CÁLCULO HVAC (BTU/h)
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '14px',
              padding: '8px 14px',
              minWidth: '210px',
              fontSize: '12px',
              lineHeight: '1.45'
            }}
          >
            <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
              Fecha: {formatearFechaDDMMYYYY(datosProyecto.fechaCalculo)}
            </div>
            <div style={{ fontWeight: '800' }}>At´n: {datosProyecto.atencionA}</div>
            <div style={{ fontWeight: '800' }}>Doc N°: {datosProyecto.codigoMemoria}</div>
          </div>
        </div>

        {/* Recuadro Azul Redondeado de Datos del Cliente y Ambiente Evaluado */}
        <div
          style={{
            border: '1.5px solid #5b9bd5',
            borderRadius: '18px',
            padding: '10px 16px',
            marginBottom: '12px',
            fontSize: '12px',
            lineHeight: '1.4'
          }}
        >
          <div style={{ fontWeight: '800' }}>Señores:</div>
          <div style={{ fontWeight: '900', fontSize: '13.5px', textTransform: 'uppercase' }}>
            {datosProyecto.clienteNombre}
          </div>
          <div>
            <strong>Rif:</strong> {datosProyecto.clienteRif} • <strong>Dirección:</strong>{' '}
            {datosProyecto.direccionFiscal}
          </div>
          <div style={{ marginTop: '4px', color: '#0369a1', fontWeight: '900' }}>
            ESPACIO EVALUADO: {datosProyecto.nombreEspacioEvaluado.toUpperCase()}
          </div>
        </div>

        {/* Tabla 1: Parámetros Físicos y Constructivos de Diseño */}
        <table
          style={{
            width: '100%',
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
            fontSize: '11px',
            marginBottom: '12px'
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#dce6f1', border: '1.5px solid #8ea9db' }}>
              <th colSpan={4} style={{ padding: '6px 10px', textAlign: 'left', fontWeight: '900' }}>
                1. PARÁMETROS GEOMÉTRICOS, CONSTRUCTIVOS Y TEMPERATURAS DE DISEÑO (ASHRAE)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={tdLabelPrint}>Dimensiones (L × A × H)</td>
              <td style={tdValPrint}>
                {paramHVAC.largoM} m × {paramHVAC.anchoM} m × {paramHVAC.alturaM} m
              </td>
              <td style={tdLabelPrint}>Área y Volumen del Espacio</td>
              <td style={{ ...tdValPrint, fontWeight: '800' }}>
                {resultadoHVAC.areaPisoM2} m² | {resultadoHVAC.volumenM3} m³ ({resultadoHVAC.volumenFt3} ft³)
              </td>
            </tr>
            <tr>
              <td style={tdLabelPrint}>Temperaturas de Diseño</td>
              <td style={{ ...tdValPrint, fontWeight: '800' }}>
                T. Ext: {paramHVAC.tempExteriorC} °C | T. Int: {paramHVAC.tempInteriorC} °C (ΔT ={' '}
                {resultadoHVAC.deltaTC} °C)
              </td>
              <td style={tdLabelPrint}>Ocupación y Equipos</td>
              <td style={tdValPrint}>
                {paramHVAC.cantidadPersonas} Personas | {paramHVAC.potenciaEquiposMedicosW} W en Equipos
              </td>
            </tr>
            <tr>
              <td style={tdLabelPrint}>Característica de Paredes</td>
              <td style={tdValPrint}>
                {resultadoHVAC.paredObj.nombre} (U = {resultadoHVAC.paredObj.uValue} W/m²K)
              </td>
              <td style={tdLabelPrint}>Techo y Renovaciones</td>
              <td style={tdValPrint}>
                {resultadoHVAC.techoObj.nombre} | {paramHVAC.achRenovacionesHora} ACH
              </td>
            </tr>
          </tbody>
        </table>

        {/* Tabla 2: Desglose de Ganancia Térmica por Fuente en BTU/h */}
        <table
          style={{
            width: '100%',
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
            fontSize: '11.5px',
            marginBottom: '12px'
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#dce6f1', border: '1.5px solid #8ea9db' }}>
              <th style={{ ...thPrintStyle, width: '10%' }}>Ítem</th>
              <th style={{ ...thPrintStyle, width: '62%' }}>
                Fuente de Ganancia de Calor (Ecuación de Transferencia Térmica)
              </th>
              <th style={{ ...thPrintStyle, width: '28%', textAlign: 'right' }}>
                Carga Térmica (BTU/h)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>1</td>
              <td style={tdValPrint}>
                <strong>Conducción en Paredes:</strong> Q = U ({resultadoHVAC.paredObj.uValue} W/m²K) × Área × ΔT ({resultadoHVAC.deltaTC}°C)
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.qTotalParedesBTU.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>2</td>
              <td style={tdValPrint}>
                <strong>Conducción en Techo / Losa Superior:</strong> ({resultadoHVAC.techoObj.nombre})
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.qTechoBTU.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>3</td>
              <td style={tdValPrint}>
                <strong>Radiación Solar y Conducción en Vidrios/Ventanas:</strong> ({paramHVAC.areaVentanasM2} m² • {resultadoHVAC.orientObj.nombre})
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.qVentanasBTU.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>4</td>
              <td style={tdValPrint}>
                <strong>Carga Metabólica por Ocupantes (Sensible + Latente):</strong> {paramHVAC.cantidadPersonas} personas × {paramHVAC.calorPorPersonaBTU} BTU/h
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.qPersonasBTU.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>5</td>
              <td style={tdValPrint}>
                <strong>Disipación Térmica de Equipos Médicos / Electrónicos e Iluminación:</strong> ({paramHVAC.potenciaEquiposMedicosW} W + {paramHVAC.wIluminacionM2} W/m²) × 3.412
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {(resultadoHVAC.qEquiposBTU + resultadoHVAC.qIluminacionBTU).toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>6</td>
              <td style={tdValPrint}>
                <strong>Carga por Volumen, Ventilación y Renovaciones ASHRAE 170:</strong> ({paramHVAC.achRenovacionesHora} ACH • {resultadoHVAC.cfmAireExterior} CFM Aire Exterior)
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.qVentilacionTotalBTU.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr>
              <td style={{ ...tdValPrint, textAlign: 'center' }}>7</td>
              <td style={tdValPrint}>
                <strong>Factor de Seguridad y Mayoración de Diseño ({paramHVAC.factorSeguridadPct}%):</strong>
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '800' }}>
                {resultadoHVAC.btuSeguridad.toLocaleString()} BTU/h
              </td>
            </tr>
            <tr style={{ backgroundColor: '#dce6f1' }}>
              <td colSpan={2} style={{ ...tdValPrint, textAlign: 'right', fontWeight: '900', fontSize: '12.5px' }}>
                CAPACIDAD TÉRMICA TOTAL REQUERIDA:
              </td>
              <td style={{ ...tdValPrint, textAlign: 'right', fontWeight: '900', fontSize: '13px', color: '#0369a1' }}>
                {resultadoHVAC.totalBTU.toLocaleString()} BTU/h ({resultadoHVAC.totalTR} TR)
              </td>
            </tr>
          </tbody>
        </table>

        {/* Dictamen de Selección de Equipo Comercial */}
        <div
          style={{
            border: '2px solid #0f172a',
            borderRadius: '10px',
            padding: '10px 14px',
            backgroundColor: '#f8fafc',
            fontSize: '12px',
            marginBottom: '18px'
          }}
        >
          <strong>CONCLUSIÓN Y EQUIPO COMERCIAL RECOMENDADO POR IGC INTEGRA, C.A.:</strong>
          <div style={{ marginTop: '4px', fontWeight: '900', color: '#065f46', fontSize: '13px' }}>
            ✓ Instalar: {resultadoHVAC.equipoRecomendado.nombre} — Caudal de Suministro: {resultadoHVAC.cfmDisenoFinal.toLocaleString()} CFM ({resultadoHVAC.totalKW} kW térmicos).
          </div>
        </div>

        {/* Firma Pre-Estampada de Presidencia */}
        <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', width: '280px' }}>
            {firmaCEOImagen ? (
              <img
                src={firmaCEOImagen}
                alt="Firma CEO"
                style={{
                  maxHeight: '55px',
                  maxWidth: '210px',
                  objectFit: 'contain',
                  margin: '0 auto -4px auto',
                  display: 'block'
                }}
              />
            ) : (
              <svg
                width="180"
                height="46"
                viewBox="0 0 220 60"
                style={{ margin: '0 auto -6px auto', display: 'block' }}
              >
                <path
                  d="M18,45 C35,12 52,52 68,20 C78,5 85,48 102,26 C118,8 128,42 148,18 C165,4 175,38 205,22"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M32,49 L195,38"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <div style={{ borderTop: '1.5px solid #000000', paddingTop: '4px', fontWeight: '900', fontSize: '12px' }}>
              Ing. Deivy Meléndez
            </div>
            <div style={{ fontSize: '11px', fontWeight: '700' }}>
              Presidente / CEO — IGC INTEGRA, C.A.
            </div>
            <div style={{ fontSize: '10.5px', color: '#334155' }}>
              Rif: J-507899632 • deivy.melendez@igcintegra.com
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          CABECERA INTERACTIVA DEL MÓDULO 11 EN PANTALLA
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.3)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <span
              style={{
                backgroundColor: '#0284c7',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: '900'
              }}
            >
              MÓDULO 11 • CALCULADORA DE INGENIERÍA TÉRMICA HVAC (BTU/h) Y GASES NFPA 99
            </span>
            <span style={{ fontSize: '12px', color: '#93c5fd', fontWeight: '600' }}>
              deivy.melendez@igcintegra.com
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Determinación Científica de Capacidad HVAC en BTU/h, TR, CFM y Memorias de Cálculo
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(255,255,255,0.12)',
              padding: '4px',
              borderRadius: '10px',
              gap: '4px'
            }}
          >
            <button
              onClick={() => setPestanaActiva('HVAC_BTU')}
              style={btnTabStyle(pestanaActiva === 'HVAC_BTU')}
            >
              <Wind size={14} /> 1. Carga Térmica HVAC (BTU/h)
            </button>

            <button
              onClick={() => setPestanaActiva('GASES_NFPA99')}
              style={btnTabStyle(pestanaActiva === 'GASES_NFPA99')}
            >
              <Activity size={14} /> 2. Gases Medicinales NFPA 99
            </button>

            <button
              onClick={() => setPestanaActiva('HISTORIAL_MEMORIAS')}
              style={btnTabStyle(pestanaActiva === 'HISTORIAL_MEMORIAS')}
            >
              <BookOpen size={14} /> 3. Memorias Guardadas ({memoriasGuardadas.length})
            </button>
          </div>

          <button
            onClick={guardarMemoriaEnExpediente}
            style={{
              padding: '10px 14px',
              backgroundColor: '#10b981',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Save size={15} /> Guardar Memoria en Sede
          </button>

          <button
            onClick={() => window.print()}
            style={{
              padding: '10px 14px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Printer size={15} color="#0284c7" /> Imprimir Memoria PDF (1 Pág.)
          </button>
        </div>
      </div>

      {notificacion && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #10b981',
            color: '#065f46',
            padding: '11px 16px',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle2 size={18} />
          {notificacion}
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 1: CALCULADORA DE CAPACIDAD TÉRMICA HVAC EN BTU/h Y TR
         ======================================================================== */}
      {pestanaActiva === 'HVAC_BTU' && (
        <div
          className="no-print"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(500px, 1.35fr) minmax(380px, 1fr)',
            gap: '18px',
            alignItems: 'start'
          }}
        >
          {/* COLUMNA IZQUIERDA: FORMULARIO DE INGENIERÍA DE VARIABLES TÉRMICAS */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #cbd5e1',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            {/* Bloque A: Cliente / Sede y Nombre del Espacio */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '14px'
              }}
            >
              <div style={sectionHeaderStyle('#0369a1')}>
                1. Cliente / Sede Principal y Ambiente a Climatizar
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '10px'
                }}
              >
                <div>
                  <label style={labelStyle}>Seleccionar Sede / Cliente</label>
                  <select
                    value={datosProyecto.sedeId}
                    onChange={(e) => aplicarDatosSedeSeleccionada(e.target.value)}
                    style={{ ...inputStyle, fontWeight: '800', backgroundColor: '#eff6ff' }}
                  >
                    {sedes.map((s) => (
                      <option key={s.id} value={s.id}>
                        🏥 {s.codigo} — {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Código Memoria de Cálculo</label>
                  <input
                    type="text"
                    value={datosProyecto.codigoMemoria}
                    onChange={(e) =>
                      setDatosProyecto({ ...datosProyecto, codigoMemoria: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '900', color: '#0369a1' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>Nombre del Espacio / Sala Evaluada *</label>
                  <input
                    type="text"
                    value={datosProyecto.nombreEspacioEvaluado}
                    onChange={(e) =>
                      setDatosProyecto({
                        ...datosProyecto,
                        nombreEspacioEvaluado: e.target.value
                      })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>
                    Preset de Tipo de Recinto (Autocompleta Temperatura y Renovaciones ASHRAE 170)
                  </label>
                  <select
                    value={paramHVAC.tipoAmbienteId}
                    onChange={(e) => seleccionarTipoAmbientePreset(e.target.value)}
                    style={{ ...inputStyle, fontWeight: '800', backgroundColor: '#f0fdf4' }}
                  >
                    {TIPOS_AMBIENTE_DISENO.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Bloque B: Dimensiones Geométricas (Volumen) y Temperaturas de Diseño */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '14px'
              }}
            >
              <div style={sectionHeaderStyle('#0f766e')}>
                2. Volumen del Espacio y Temperaturas de Diseño (ΔT)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                  gap: '10px'
                }}
              >
                <div>
                  <label style={labelStyle}>Largo (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={paramHVAC.largoM}
                    onChange={(e) => setParamHVAC({ ...paramHVAC, largoM: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Ancho (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={paramHVAC.anchoM}
                    onChange={(e) => setParamHVAC({ ...paramHVAC, anchoM: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Altura Libre (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={paramHVAC.alturaM}
                    onChange={(e) => setParamHVAC({ ...paramHVAC, alturaM: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>T. Exterior (°C)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={paramHVAC.tempExteriorC}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, tempExteriorC: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '800', color: '#dc2626' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>T. Interior (°C)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={paramHVAC.tempInteriorC}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, tempInteriorC: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '800', color: '#0284c7' }}
                  />
                </div>
              </div>
              <div style={{ marginTop: '8px', fontSize: '11.5px', fontWeight: '800', color: '#334155' }}>
                📐 Área calculada: <span style={{ color: '#0369a1' }}>{resultadoHVAC.areaPisoM2} m²</span> |
                Volumen del Espacio: <span style={{ color: '#0369a1' }}>{resultadoHVAC.volumenM3} m³</span> (
                {resultadoHVAC.volumenFt3} ft³) | Diferencial ΔT:{' '}
                <span style={{ color: '#dc2626' }}>{resultadoHVAC.deltaTC} °C</span>
              </div>
            </div>

            {/* Bloque C: Características de Paredes, Techo y Ventanas */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '14px'
              }}
            >
              <div style={sectionHeaderStyle('#b45309')}>
                3. Características de Paredes, Techo y Orientación Solar (Coeficiente U)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px'
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>Material y Aislamiento de Paredes</label>
                  <select
                    value={paramHVAC.tipoParedId}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, tipoParedId: e.target.value })
                    }
                    style={inputStyle}
                  >
                    {TIPOS_PAREDES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} — [U = {p.uValue} W/m²K]
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>N° Paredes Expuestas al Exterior (0 a 4)</label>
                  <input
                    type="number"
                    min="0"
                    max="4"
                    value={paramHVAC.paredesExpuestasSolCount}
                    onChange={(e) =>
                      setParamHVAC({
                        ...paramHVAC,
                        paredesExpuestasSolCount: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Área de Ventanas / Vidrios (m²)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={paramHVAC.areaVentanasM2}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, areaVentanasM2: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>Tipo de Techo / Losa Superior</label>
                  <select
                    value={paramHVAC.tipoTechoId}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, tipoTechoId: e.target.value })
                    }
                    style={inputStyle}
                  >
                    {TIPOS_TECHO.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre} — [U = {t.uValue} W/m²K]
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>Orientación Solar Crítica</label>
                  <select
                    value={paramHVAC.orientacionSolarId}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, orientacionSolarId: e.target.value })
                    }
                    style={inputStyle}
                  >
                    {ORIENTACIONES_SOLARES.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Bloque D: Cantidad de Personas, Equipos y Renovaciones de Aire */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '14px'
              }}
            >
              <div style={sectionHeaderStyle('#6d28d9')}>
                4. Cantidad de Personas, Equipos Médicos y Renovaciones por Hora (ACH)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: '10px'
                }}
              >
                <div>
                  <label style={labelStyle}>Cantidad de Personas</label>
                  <input
                    type="number"
                    min="0"
                    value={paramHVAC.cantidadPersonas}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, cantidadPersonas: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Calor/Persona (BTU/h)</label>
                  <input
                    type="number"
                    value={paramHVAC.calorPorPersonaBTU}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, calorPorPersonaBTU: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Potencia Equipos (Watts)</label>
                  <input
                    type="number"
                    step="50"
                    value={paramHVAC.potenciaEquiposMedicosW}
                    onChange={(e) =>
                      setParamHVAC({
                        ...paramHVAC,
                        potenciaEquiposMedicosW: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Renovaciones/Hora (ACH)</label>
                  <input
                    type="number"
                    value={paramHVAC.achRenovacionesHora}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, achRenovacionesHora: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>% Aire Exterior Nuevo</label>
                  <input
                    type="number"
                    value={paramHVAC.pctAireExterior}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, pctAireExterior: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>% Factor Seguridad</label>
                  <input
                    type="number"
                    value={paramHVAC.factorSeguridadPct}
                    onChange={(e) =>
                      setParamHVAC({ ...paramHVAC, factorSeguridadPct: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* COLUMNA DERECHA: RESULTADOS TÉRMICOS EN VIVO Y DESGLOSE BTU/h */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                borderRadius: '16px',
                padding: '22px',
                color: '#ffffff',
                boxShadow: '0 12px 25px rgba(15, 23, 42, 0.25)'
              }}
            >
              <span style={{ fontSize: '11px', color: '#38bdf8', fontWeight: '900' }}>
                RESULTADO DE CARGA TÉRMICA TOTAL DE DISEÑO
              </span>

              <div
                style={{
                  fontSize: '34px',
                  fontWeight: '900',
                  color: '#ffffff',
                  marginTop: '4px'
                }}
              >
                {resultadoHVAC.totalBTU.toLocaleString()} BTU/h
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  marginTop: '8px',
                  flexWrap: 'wrap'
                }}
              >
                <span
                  style={{
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    padding: '5px 12px',
                    borderRadius: '8px',
                    fontWeight: '900',
                    fontSize: '14px'
                  }}
                >
                  ❄️ {resultadoHVAC.totalTR} Toneladas (TR)
                </span>
                <span
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.15)',
                    padding: '5px 12px',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '13px'
                  }}
                >
                  💨 {resultadoHVAC.cfmDisenoFinal.toLocaleString()} CFM
                </span>
                <span
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.15)',
                    padding: '5px 12px',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '13px'
                  }}
                >
                  ⚡ {resultadoHVAC.totalKW} kW Térmicos
                </span>
              </div>

              <div
                style={{
                  marginTop: '14px',
                  padding: '12px',
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.2)',
                  fontSize: '12.5px'
                }}
              >
                <div style={{ color: '#93c5fd', fontWeight: '800', fontSize: '11px' }}>
                  SELECCIÓN COMERCIAL RECOMENDADA:
                </div>
                <div style={{ fontWeight: '900', fontSize: '14.5px', marginTop: '2px' }}>
                  ✓ {resultadoHVAC.equipoRecomendado.nombre}
                </div>
              </div>
            </div>

            {/* Tabla de Desglose de Fuentes de Calor */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #cbd5e1',
                padding: '18px'
              }}
            >
              <h3 style={{ margin: '0 0 12px 0', fontSize: '14.5px', fontWeight: '900' }}>
                📊 Desglose Físico de Ganancia de Calor por Fuente (BTU/h)
              </h3>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <tbody>
                  {[
                    {
                      label: '1. Conducción en Paredes (U × A × ΔT)',
                      val: resultadoHVAC.qTotalParedesBTU
                    },
                    {
                      label: '2. Conducción en Techo / Losa Superior',
                      val: resultadoHVAC.qTechoBTU
                    },
                    {
                      label: '3. Radiación Solar en Ventanas / Vidrios',
                      val: resultadoHVAC.qVentanasBTU
                    },
                    {
                      label: `4. Carga de Ocupantes (${paramHVAC.cantidadPersonas} personas)`,
                      val: resultadoHVAC.qPersonasBTU
                    },
                    {
                      label: `5. Equipos Médicos (${paramHVAC.potenciaEquiposMedicosW} W) + Luces`,
                      val: resultadoHVAC.qEquiposBTU + resultadoHVAC.qIluminacionBTU
                    },
                    {
                      label: `6. Volumen y Renovaciones (${paramHVAC.achRenovacionesHora} ACH)`,
                      val: resultadoHVAC.qVentilacionTotalBTU
                    },
                    {
                      label: `7. Factor de Seguridad (${paramHVAC.factorSeguridadPct}%)`,
                      val: resultadoHVAC.btuSeguridad
                    }
                  ].map((f, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '8px 4px', color: '#334155', fontWeight: '700' }}>
                        {f.label}
                      </td>
                      <td
                        style={{
                          padding: '8px 4px',
                          textAlign: 'right',
                          fontWeight: '900',
                          color: '#0f172a'
                        }}
                      >
                        {f.val.toLocaleString()} BTU/h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'grid', gap: '8px', marginTop: '16px' }}>
                <button
                  type="button"
                  onClick={enviarCalculoABaseDatosPartidasAPU}
                  style={{
                    width: '100%',
                    padding: '11px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '900',
                    fontSize: '12.5px',
                    cursor: 'pointer'
                  }}
                >
                  + Enviar Equipo Calculado a mi Base de Datos de Partidas (Módulo 6)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 2: CALCULADORA DE RED DE GASES MEDICINALES Y VACÍO (NFPA 99)
         ======================================================================== */}
      {pestanaActiva === 'GASES_NFPA99' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #cbd5e1',
            padding: '22px'
          }}
        >
          <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '900' }}>
            Dimensionamiento Rápido de Tuberías de Gases Medicinales y Vacío Clínico (NFPA 99 Cap. 5)
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '14px',
              marginBottom: '18px'
            }}
          >
            <div>
              <label style={labelStyle}>Servicio de Gas Medicinal</label>
              <select
                value={paramGases.tipoGas}
                onChange={(e) => setParamGases({ ...paramGases, tipoGas: e.target.value })}
                style={inputStyle}
              >
                <option value="Oxígeno Medicinal (O2) — 55 PSI Nominal">
                  Oxígeno Medicinal (O2) — 55 PSI Nominal
                </option>
                <option value="Vacío Médico Quirúrgico (VAC) — 19 a 25 inHg">
                  Vacío Médico Quirúrgico (VAC) — 19 a 25 inHg
                </option>
                <option value="Aire Medicinal Grado Clínico — 55 PSI">
                  Aire Medicinal Grado Clínico — 55 PSI
                </option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Cantidad de Tomas Murales</label>
              <input
                type="number"
                min="1"
                value={paramGases.cantidadTomasCriticas}
                onChange={(e) =>
                  setParamGases({ ...paramGases, cantidadTomasCriticas: e.target.value })
                }
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>% Simultaneidad NFPA 99</label>
              <input
                type="number"
                value={paramGases.factorSimultaneidadPct}
                onChange={(e) =>
                  setParamGases({ ...paramGases, factorSimultaneidadPct: e.target.value })
                }
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Longitud Equivalente (m)</label>
              <input
                type="number"
                value={paramGases.longitudTuberiaM}
                onChange={(e) =>
                  setParamGases({ ...paramGases, longitudTuberiaM: e.target.value })
                }
                style={inputStyle}
              />
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1.5px solid #86efac',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              justifyContent: 'space-around',
              flexWrap: 'wrap',
              gap: '14px'
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534' }}>
                CAUDAL DE DISEÑO SIMULTÁNEO
              </div>
              <div style={{ fontSize: '22px', fontWeight: '900', color: '#065f46' }}>
                {resultadoGases.caudalDisenoSCFM} SCFM ({resultadoGases.caudalLPM} L/min)
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534' }}>
                DIÁMETRO RECOMENDADO NFPA 99
              </div>
              <div style={{ fontSize: '22px', fontWeight: '900', color: '#0369a1' }}>
                Tubería Ø {resultadoGases.diametroNominal}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 3: HISTORIAL DE MEMORIAS DE CÁLCULO GUARDADAS POR SEDE
         ======================================================================== */}
      {pestanaActiva === 'HISTORIAL_MEMORIAS' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            padding: '18px'
          }}
        >
          {memoriasGuardadas.length === 0 ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
              Aún no has guardado memorias de cálculo. Configura un espacio en la Pestaña 1 y presiona "Guardar Memoria en Sede".
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {memoriasGuardadas.map((m) => (
                <div
                  key={m.id}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '900', color: '#0369a1' }}>
                      {m.codigoMemoria} — {m.nombreEspacioEvaluado}
                    </div>
                    <div style={{ fontSize: '12px', color: '#334155' }}>
                      🏥 {m.clienteNombre} • Capacidad:{' '}
                      <strong>
                        {m.resultadoHVAC?.totalBTU?.toLocaleString()} BTU/h (
                        {m.resultadoHVAC?.totalTR} TR)
                      </strong>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setDatosProyecto({
                        codigoMemoria: m.codigoMemoria,
                        sedeId: m.sedeId,
                        codigoCliente: m.codigoCliente,
                        clienteNombre: m.clienteNombre,
                        clienteRif: m.clienteRif,
                        direccionFiscal: m.direccionFiscal || 'Caracas',
                        atencionA: m.atencionA || 'Ingeniería',
                        nombreEspacioEvaluado: m.nombreEspacioEvaluado,
                        fechaCalculo: m.fechaCalculo
                      });
                      if (m.paramHVAC) setParamHVAC(m.paramHVAC);
                      setPestanaActiva('HVAC_BTU');
                    }}
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#0f172a',
                      color: '#38bdf8',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    Cargar Memoria en Pantalla
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const sectionHeaderStyle = (color) => ({
  fontSize: '11.5px',
  fontWeight: '900',
  color: color,
  textTransform: 'uppercase',
  marginBottom: '10px',
  borderBottom: '1px solid #e2e8f0',
  paddingBottom: '4px'
});

const btnTabStyle = (activo) => ({
  padding: '8px 12px',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: activo ? '#38bdf8' : 'transparent',
  color: activo ? '#0f172a' : '#ffffff',
  fontSize: '12px',
  fontWeight: '900',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '6px'
});

const labelStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff'
};

const thPrintStyle = {
  padding: '6px 8px',
  border: '1px solid #8ea9db',
  fontSize: '11px',
  fontWeight: '800',
  textAlign: 'left'
};

const tdLabelPrint = {
  padding: '6px 8px',
  border: '1.5px solid #000000',
  backgroundColor: '#f8fafc',
  fontWeight: '800',
  width: '22%'
};

const tdValPrint = {
  padding: '6px 8px',
  border: '1.5px solid #000000',
  width: '28%'
};