import { db } from '../config/firebase';
import { doc, getDoc, runTransaction, setDoc } from 'firebase/firestore';

const DOC_REF = () => doc(db, 'igc_catalogos', 'maestro_igc');

export const CATALOG_METADATA = {
  clasificacion1Equipos: {
    titulo: 'Equipos — Clasificación 1 (Familias)',
    modulo: 'Módulo 3'
  },
  clasificacion2Equipos: {
    titulo: 'Equipos — Clasificación 2 (Subfamilias)',
    modulo: 'Módulo 3'
  },
  estadosEquipo: {
    titulo: 'Equipos — Estados Operativos',
    modulo: 'Módulo 3'
  },
  criticidadesEquipo: {
    titulo: 'Equipos — Niveles de Criticidad',
    modulo: 'Módulo 3'
  },
  unidadesLectura: {
    titulo: 'Equipos — Unidades de Medición',
    modulo: 'Módulo 3'
  },
  tiposClienteSede: {
    titulo: 'Clientes / Sedes — Sector o Perfil',
    modulo: 'Módulo 2'
  },
  tiposLocalizacion: {
    titulo: 'Sedes — Tipos de Espacio / Sub-área',
    modulo: 'Módulo 2'
  },
  categoriasKardex: {
    titulo: 'Almacén Kardex — Categorías de Inventario',
    modulo: 'Módulo 8'
  },
  rubrosProveedores: {
    titulo: 'Proveedores — Especialidades / Rubros',
    modulo: 'Módulo 8'
  },
  categoriasIngreso: {
    titulo: 'Finanzas — Categorías de Ingresos',
    modulo: 'Módulo 1 / 7'
  },
  categoriasEgreso: {
    titulo: 'Finanzas — Categorías de Egresos',
    modulo: 'Módulo 1 / 7'
  },
  categoriasVentaEquipos: {
    titulo: 'Comercial — Categorías de Catálogo de Ventas',
    modulo: 'Módulo 12'
  }
};

export const DEFAULT_CATALOGS = {
  clasificacion1Equipos: [
    'Climatización y Agua Helada (HVAC)',
    'Gases Medicinales y Vacío Clínico (NFPA 99)',
    'Electromedicina y Soporte de Vida',
    'Potencia Eléctrica y Plantas de Emergencia',
    'Sistemas Hidroneumáticos y Bombeo',
    'Infraestructura Civil y Puertas Automáticas',
    'Esterilización y Vapor Clínico'
  ],
  clasificacion2Equipos: [
    'Enfriadores de Líquido (Chillers)',
    'Unidades Manejadoras de Aire Quirúrgicas (UMA)',
    'Plantas Centrales de Vacío Quirúrgico',
    'Compresores de Aire Medicinal Libre de Aceite',
    'Secadores Frigoríficos / Desecantes de Aire',
    'Manifolds Automáticos y Alarmas Maestras NFPA 99',
    'Monitores Multiparámetros / Máquinas de Anestesia',
    'Grupos Electrógenos / Transferencias ATS / UPS',
    'Tableros de Aislamiento Quirúrgico'
  ],
  estadosEquipo: [
    'En Servicio',
    'En Falla',
    'En Mantenimiento',
    'Fuera de Servicio'
  ],
  criticidadesEquipo: [
    'Crítico NFPA 99 Cat 1',
    'Prioritario',
    'Estándar Cat 2',
    'Apoyo General Cat 3/4'
  ],
  unidadesLectura: [
    'Horas',
    'PSI',
    'inHg',
    '°C',
    'Pa',
    'Amp',
    'Volts',
    'RPM',
    'L/min'
  ],
  tiposClienteSede: [
    'Clínico / Hospitalario (NFPA 99)',
    'Industrial / Planta',
    'Comercial / Oficinas',
    'Residencial / Condominio',
    'Institucional / Educativo'
  ],
  tiposLocalizacion: [
    'Sede Principal / Cliente',
    'Edificio / Torre / Bloque',
    'Nivel / Planta / Piso',
    'Área Clínica / Quirófano / UCI',
    'Sala Técnica / Cuarto de Máquinas',
    'Consultorio / Habitación / Oficina',
    'Área Común / Azotea / Estacionamiento'
  ],
  categoriasKardex: [
    'Repuestos Técnicos (NFPA 99 / HVAC / Electromedicina)',
    'Materiales e Insumos Consumibles',
    'Herramientas e Instrumentos de Medición'
  ],
  rubrosProveedores: [
    'Gases Medicinales y Vacío',
    'Climatización y Refrigeración (HVAC)',
    'Electromedicina y Biomédica',
    'Materiales Eléctricos y Potencia',
    'Obras Civiles y Ferretería',
    'Logística, Fletes e Importación'
  ],
  categoriasIngreso: [
    'Cobro de Presupuesto / Servicio',
    'Anticipo de Cliente',
    'Venta de Equipos / Repuestos',
    'Contrato de Mantenimiento Mensual',
    'Aporte de Accionistas',
    'Saldo Inicial / Apertura',
    'Otros Ingresos'
  ],
  categoriasEgreso: [
    'Compra de Repuestos y Materiales',
    'Mano de Obra / Técnicos',
    'Viáticos y Transporte',
    'Honorarios Profesionales',
    'Fletes e Importación',
    'Impuestos y Tributos SENIAT',
    'Gastos Administrativos / Oficina',
    'Retiro / Distribución de Socios',
    'Otros Egresos'
  ],
  categoriasVentaEquipos: [
    'Gases Medicinales y Vacío Clínico (NFPA 99)',
    'Equipos de Climatización, Chillers y UMAs (HVAC)',
    'Electromedicina, Monitores y Soporte de Vida',
    'Esterilización, Autoclaves y Vapor',
    'Mobiliario y Accesorios Clínicos'
  ]
};

let memoriaCatalogos = null;

const normalizarEstructura = (raw = {}) => {
  const listas = {};
  const archivados = {};
  const srcListas = raw.listas || raw || {};
  const srcArch = raw.archivados || {};

  for (const key of Object.keys(DEFAULT_CATALOGS)) {
    const arr =
      Array.isArray(srcListas[key]) && srcListas[key].length > 0
        ? srcListas[key]
        : [...DEFAULT_CATALOGS[key]];
    listas[key] = Array.from(new Set(arr.map((x) => String(x || '').trim()).filter(Boolean)));
    archivados[key] = Array.isArray(srcArch[key])
      ? Array.from(new Set(srcArch[key].map((x) => String(x || '').trim()).filter(Boolean)))
      : [];
  }

  return {
    listas,
    archivados,
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
};

const notificarCambio = (data) => {
  memoriaCatalogos = data;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('igc-catalogs-updated', { detail: data }));
  }
};

export const getMasterCatalogs = async (forceRefresh = false) => {
  if (memoriaCatalogos && !forceRefresh) return memoriaCatalogos;
  try {
    const snap = await getDoc(DOC_REF());
    if (snap.exists()) {
      const normalizado = normalizarEstructura(snap.data());
      notificarCambio(normalizado);
      return normalizado;
    }
    const inicial = normalizarEstructura({});
    notificarCambio(inicial);
    return inicial;
  } catch (err) {
    console.warn('Usando catálogos base (sin conexión o sin permisos):', err?.message || err);
    const fallback = normalizarEstructura(memoriaCatalogos || {});
    memoriaCatalogos = fallback;
    return fallback;
  }
};

export const saveMasterCatalogs = async (nuevoEstado) => {
  const limpio = normalizarEstructura({
    ...nuevoEstado,
    updatedAt: new Date().toISOString()
  });
  await setDoc(DOC_REF(), limpio, { merge: true });
  notificarCambio(limpio);
  return limpio;
};

export const addCatalogItem = async (catalogKey, rawValue) => {
  const valor = String(rawValue || '').trim();
  if (!valor) throw new Error('El nombre de la nueva opción no puede estar vacío.');
  if (!DEFAULT_CATALOGS[catalogKey]) throw new Error(`Catálogo desconocido: ${catalogKey}`);

  const docRef = DOC_REF();
  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(docRef);
    const actual = normalizarEstructura(snap.exists() ? snap.data() : {});
    const activos = actual.listas[catalogKey] || [];
    const ocultos = actual.archivados[catalogKey] || [];

    const existeActivo = activos.find((x) => x.toLowerCase() === valor.toLowerCase());
    if (existeActivo) {
      return { valor: existeActivo, catalogs: actual };
    }

    const nuevosActivos = [...activos, valor];
    const nuevosOcultos = ocultos.filter((x) => x.toLowerCase() !== valor.toLowerCase());
    const limpio = normalizarEstructura({
      listas: { ...actual.listas, [catalogKey]: nuevosActivos },
      archivados: { ...actual.archivados, [catalogKey]: nuevosOcultos },
      updatedAt: new Date().toISOString()
    });

    tx.set(docRef, limpio, { merge: true });
    return { valor, catalogs: limpio };
  });

  notificarCambio(resultado.catalogs);
  return resultado;
};

export const renameCatalogItem = async (catalogKey, oldValue, newValue) => {
  const nuevo = String(newValue || '').trim();
  if (!nuevo) throw new Error('El nuevo nombre no puede estar vacío.');
  if (!DEFAULT_CATALOGS[catalogKey]) throw new Error(`Catálogo desconocido: ${catalogKey}`);

  const docRef = DOC_REF();
  const actualizado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(docRef);
    const actual = normalizarEstructura(snap.exists() ? snap.data() : {});
    const activos = (actual.listas[catalogKey] || []).map((x) => (x === oldValue ? nuevo : x));
    const ocultos = (actual.archivados[catalogKey] || []).map((x) => (x === oldValue ? nuevo : x));

    const limpio = normalizarEstructura({
      listas: { ...actual.listas, [catalogKey]: activos },
      archivados: { ...actual.archivados, [catalogKey]: ocultos },
      updatedAt: new Date().toISOString()
    });

    tx.set(docRef, limpio, { merge: true });
    return limpio;
  });

  notificarCambio(actualizado);
  return actualizado;
};

export const toggleArchiveCatalogItem = async (catalogKey, value, archivar = true) => {
  if (!DEFAULT_CATALOGS[catalogKey]) throw new Error(`Catálogo desconocido: ${catalogKey}`);

  const docRef = DOC_REF();
  const actualizado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(docRef);
    const actual = normalizarEstructura(snap.exists() ? snap.data() : {});
    const activos = actual.listas[catalogKey] || [];
    const ocultos = actual.archivados[catalogKey] || [];

    let nuevosActivos;
    let nuevosOcultos;

    if (archivar) {
      if (activos.length <= 1) {
        throw new Error('Debe permanecer al menos una opción activa en el catálogo.');
      }
      nuevosActivos = activos.filter((x) => x !== value);
      nuevosOcultos = Array.from(new Set([...ocultos, value]));
    } else {
      nuevosOcultos = ocultos.filter((x) => x !== value);
      nuevosActivos = Array.from(new Set([...activos, value]));
    }

    const limpio = normalizarEstructura({
      listas: { ...actual.listas, [catalogKey]: nuevosActivos },
      archivados: { ...actual.archivados, [catalogKey]: nuevosOcultos },
      updatedAt: new Date().toISOString()
    });

    tx.set(docRef, limpio, { merge: true });
    return limpio;
  });

  notificarCambio(actualizado);
  return actualizado;
};
