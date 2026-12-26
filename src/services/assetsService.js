// src/services/assetsService.js
import { db } from '../config/firebase';
import {
  collection,
  getDocs,
  setDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';
import { formatFirestoreDeleteError } from '../shared/lib/firestoreDeleteError';

const STORAGE_KEYS = {
  ZONES: 'igc_zones_cache',
  EQUIPMENT: 'igc_equipment_cache'
};

// Purga preventiva de claves legacy de usuarios/contraseñas en localStorage (Zero-Trust)
export const syncCorporateCEOEmail = () => {
  try {
    localStorage.removeItem('igc_session_user');
    localStorage.removeItem('igc_usuarios_registrados');
    localStorage.removeItem('igc_solicitudes_acceso');
    localStorage.removeItem('igc_ceo_custom_password');
  } catch {
    // Ignorar errores de entorno sin localStorage
  }
};

syncCorporateCEOEmail();

// ============================================================================
// 1. CATÁLOGO DE REFERENCIA (EXPORTADO POR COMPATIBILIDAD, SIN RE-INYECCIÓN)
// ============================================================================
export const INITIAL_ZONES_SEED = [];

// Normalizador seguro que preserva siempre el ID real de Firestore
const normalizarNodoZona = (z = {}, idForzado = null) => {
  const idSeguro = idForzado || z.id || z._firestoreId || 'zona-' + Date.now();
  const nombreSeguro = z.nombre || z.name || 'Localización';
  const codigoSeguro = z.codigo || z.code || 'S/C';
  return {
    ...z,
    id: idSeguro,
    _firestoreId: idForzado || z._firestoreId || idSeguro,
    nombre: nombreSeguro,
    name: nombreSeguro,
    codigo: codigoSeguro,
    code: codigoSeguro,
    parentId: z.parentId && z.parentId !== 'ROOT' ? z.parentId : null,
    sedeId: z.sedeId || z.rootSedeId || idSeguro,
    gasesMedicinales: Array.isArray(z.gasesMedicinales) ? z.gasesMedicinales : [],
    children: Array.isArray(z.children) ? z.children : [],
    breadcrumbIds: Array.isArray(z.breadcrumbIds) ? z.breadcrumbIds : [idSeguro],
    breadcrumbArray: Array.isArray(z.breadcrumbArray) ? z.breadcrumbArray : [nombreSeguro],
    breadcrumbText: z.breadcrumbText || `\\ ${nombreSeguro}`
  };
};

// ============================================================================
// LECTURA DE ZONAS CON ID DE FIREBASE INTACTO Y FALLBACK OFFLINE
// ============================================================================
export const getZones = async () => {
  const mapaUnico = new Map();
  let leyoNube = false;

  try {
    const snapZones = await getDocs(collection(db, 'zones'));
    leyoNube = true;
    snapZones.forEach((d) => {
      const data = d.data() || {};
      // CRÍTICO: Pasamos d.id como idForzado para que data.id="" nunca borre el ID real de Firebase
      mapaUnico.set(d.id, normalizarNodoZona({ ...data, id: d.id }, d.id));
    });
  } catch (err) {
    console.warn('Leyendo árbol de localizaciones desde caché local:', err);
  }

  if (!leyoNube) {
    try {
      const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.ZONES) || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((loc) => {
          if (loc && loc.id && !mapaUnico.has(loc.id)) {
            mapaUnico.set(loc.id, normalizarNodoZona(loc, loc.id));
          }
        });
      }
    } catch {
      // Fallback vacío
    }
  }

  const listaFinal = Array.from(mapaUnico.values());
  try {
    localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(listaFinal));
  } catch {
    // Ignorar error de cuota
  }
  return listaFinal;
};

export const createZone = async (zoneData) => {
  const codigoLimpio = (
    zoneData.codigo ||
    zoneData.code ||
    'LOC-' + String(Date.now()).slice(-4)
  )
    .trim()
    .toUpperCase();

  const nuevoId = zoneData.id && String(zoneData.id).trim() !== ''
    ? String(zoneData.id).trim()
    : `zona-${Date.now()}`;

  const nuevaZona = normalizarNodoZona(
    {
      ...zoneData,
      id: nuevoId,
      nombre: (zoneData.nombre || zoneData.name || 'Nueva Localización').trim(),
      name: (zoneData.nombre || zoneData.name || 'Nueva Localización').trim(),
      codigo: codigoLimpio,
      code: codigoLimpio,
      parentId: zoneData.parentId || null,
      sedeId: zoneData.parentId ? zoneData.sedeId || zoneData.parentId : nuevoId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    nuevoId
  );

  try {
    await setDoc(doc(db, 'zones', nuevoId), nuevaZona);
  } catch (err) {
    console.warn('Zona guardada en caché local:', err);
  }

  const actuales = await getZones();
  const actualizadas = [...actuales.filter((z) => z.id !== nuevoId), nuevaZona];
  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(actualizadas));
  return nuevaZona;
};

export const updateZone = async (id, updates) => {
  const actuales = await getZones();
  const previo = actuales.find((z) => z.id === id) || {};

  const datosActualizados = normalizarNodoZona(
    {
      ...previo,
      ...updates,
      id,
      nombre: updates.nombre || updates.name || previo.nombre,
      name: updates.nombre || updates.name || previo.nombre,
      codigo: updates.codigo || updates.code || previo.codigo,
      code: updates.codigo || updates.code || previo.codigo,
      parentId:
        updates.parentId !== undefined ? updates.parentId || null : previo.parentId || null,
      updatedAt: new Date().toISOString()
    },
    id
  );

  try {
    await setDoc(doc(db, 'zones', id), datosActualizados);
  } catch (err) {
    console.warn('Actualizando zona en almacenamiento local:', err);
  }

  const actualizadas = actuales.map((z) =>
    z.id === id ? datosActualizados : z
  );
  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(actualizadas));
  return datosActualizados;
};

// Eliminación real en cascada (Borra la sede/área y todas sus sub-áreas en Cloud Firestore antes de actualizar caché local)
export const deleteZone = async (id) => {
  if (!id) return false;
  const actuales = await getZones();
  const idsAEliminar = new Set([id]);
  const codigosAEliminar = new Set();

  const nodoObjetivo = actuales.find((z) => z.id === id);
  if (nodoObjetivo?.codigo) codigosAEliminar.add(nodoObjetivo.codigo);

  let agregoNuevo = true;
  while (agregoNuevo) {
    agregoNuevo = false;
    actuales.forEach((z) => {
      if (z.parentId && idsAEliminar.has(z.parentId) && !idsAEliminar.has(z.id)) {
        idsAEliminar.add(z.id);
        if (z.codigo) codigosAEliminar.add(z.codigo);
        agregoNuevo = true;
      }
    });
  }

  const listaIdsBorrar = Array.from(idsAEliminar);

  try {
    for (const idBorrar of listaIdsBorrar) {
      await deleteDoc(doc(db, 'zones', idBorrar));
    }

    const snapZ = await getDocs(collection(db, 'zones')).catch(() => null);
    if (snapZ) {
      const promesas = [];
      snapZ.forEach((d) => {
        if (idsAEliminar.has(d.id)) return;
        const data = d.data() || {};
        if (
          (data.id && idsAEliminar.has(data.id)) ||
          (data.parentId && idsAEliminar.has(data.parentId)) ||
          (data.sedeId && idsAEliminar.has(data.sedeId)) ||
          (data.codigo && codigosAEliminar.has(data.codigo))
        ) {
          idsAEliminar.add(d.id);
          promesas.push(deleteDoc(doc(db, 'zones', d.id)));
        }
      });
      if (promesas.length > 0) {
        await Promise.all(promesas);
      }
    }
  } catch (err) {
    throw formatFirestoreDeleteError(err, 'la sede o localización');
  }

  const filtradas = actuales.filter((z) => !idsAEliminar.has(z.id));
  try {
    localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(filtradas));
  } catch {
    // Ignorar error de cuota
  }

  return true;
};

// ============================================================================
// CONSTRUCTOR DE ÁRBOL JERÁRQUICO MP (100% BLINDADO CONTRA ERRORES .MAP)
// ============================================================================
export const buildZoneHierarchyTree = (zones = [], filtroSedeId = 'TODAS') => {
  const listaSegura = Array.isArray(zones) ? zones : [];
  const mapaNodos = {};
  const raices = [];

  listaSegura.forEach((z) => {
    if (!z || !z.id) return;
    mapaNodos[z.id] = {
      ...normalizarNodoZona(z, z.id),
      children: []
    };
  });

  Object.values(mapaNodos).forEach((nodo) => {
    if (
      nodo.parentId &&
      nodo.parentId !== 'ROOT' &&
      nodo.parentId !== nodo.id &&
      mapaNodos[nodo.parentId]
    ) {
      mapaNodos[nodo.parentId].children.push(nodo);
    } else {
      raices.push(nodo);
    }
  });

  const listaAplanadaDFS = [];
  const visitados = new Set();

  const recorrerDFS = (nodo, nivel, rutaNombres, rutaIds, rootSedeId) => {
    if (!nodo || visitados.has(nodo.id)) return;
    visitados.add(nodo.id);

    const idRaiz = rootSedeId || nodo.id;
    const nuevaRutaNombres = [...rutaNombres, nodo.nombre];
    const nuevaRutaIds = [...rutaIds, nodo.id];

    nodo.level = nivel;
    nodo.rootSedeId = idRaiz;
    nodo.sedeId = nodo.sedeId || idRaiz;
    nodo.breadcrumbArray = nuevaRutaNombres;
    nodo.breadcrumbIds = nuevaRutaIds;
    nodo.breadcrumbText = `\\ ${nuevaRutaNombres.join(' ▸ ')}`;
    nodo.children = Array.isArray(nodo.children) ? nodo.children : [];

    listaAplanadaDFS.push(nodo);

    nodo.children.forEach((hijo) => {
      recorrerDFS(hijo, nivel + 1, nuevaRutaNombres, nuevaRutaIds, idRaiz);
    });
  };

  raices.forEach((r) => {
    if (filtroSedeId && filtroSedeId !== 'TODAS' && r.id !== filtroSedeId) {
      return;
    }
    recorrerDFS(r, 0, [], [], r.id);
  });

  const arbolFiltrado =
    filtroSedeId && filtroSedeId !== 'TODAS'
      ? raices.filter((r) => r.id === filtroSedeId)
      : raices;

  return {
    tree: arbolFiltrado,
    flatList: listaAplanadaDFS,
    nodeMap: mapaNodos
  };
};

// ============================================================================
// 2. CRUD COMPLETO DE EQUIPOS / PARQUE TECNOLÓGICO (CORREGIDO: { ...d.data(), id: d.id })
// ============================================================================
export const INITIAL_EQUIPMENT_SEED = [];

export const getEquipment = async () => {
  const mapaEquipos = new Map();
  let leyoNube = false;

  try {
    const snapEquipment = await getDocs(collection(db, 'equipment'));
    leyoNube = true;
    snapEquipment.forEach((d) => {
      const data = d.data() || {};
      // CRÍTICO: id: d.id va DESPUÉS de ...data para que jamás quede vacío
      mapaEquipos.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
    });
  } catch (err) {
    console.warn('Leyendo activos desde almacenamiento local:', err);
  }

  if (!leyoNube) {
    try {
      const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.EQUIPMENT) || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((loc) => {
          if (loc && loc.id && !mapaEquipos.has(loc.id)) {
            mapaEquipos.set(loc.id, loc);
          }
        });
      }
    } catch {
      // Fallback vacío
    }
  }

  const listaFinal = Array.from(mapaEquipos.values());
  try {
    localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(listaFinal));
  } catch {
    // Ignorar error de cuota
  }
  return listaFinal;
};

export const createEquipment = async (eqData) => {
  const idDoc =
    eqData.id && String(eqData.id).trim() !== ''
      ? String(eqData.id).trim()
      : `eq-${Date.now()}`;
  const codigoLimpio = (
    eqData.codigo ||
    eqData.code ||
    'EQ-' + String(Date.now()).slice(-4)
  )
    .trim()
    .toUpperCase();

  const nuevo = {
    ...eqData,
    id: idDoc,
    nombre: eqData.nombre || eqData.name || 'Nuevo Activo',
    name: eqData.nombre || eqData.name || 'Nuevo Activo',
    codigo: codigoLimpio,
    code: codigoLimpio,
    estado: eqData.estado || eqData.status || 'En Servicio',
    status: eqData.estado || eqData.status || 'En Servicio',
    lecturas: Array.isArray(eqData.lecturas) ? eqData.lecturas : [],
    repuestosAsociados: Array.isArray(eqData.repuestosAsociados)
      ? eqData.repuestosAsociados
      : [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'equipment', idDoc), nuevo);
  } catch (err) {
    console.warn('Equipo guardado en caché local:', err);
  }

  const actuales = await getEquipment();
  const actualizados = [nuevo, ...actuales.filter((e) => e.id !== idDoc)];
  localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(actualizados));
  return nuevo;
};

export const updateEquipment = async (id, updates) => {
  const actuales = await getEquipment();
  const previo = actuales.find((e) => e.id === id) || {};
  const equipoActualizado = {
    ...previo,
    ...updates,
    id,
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'equipment', id), equipoActualizado);
  } catch (err) {
    console.warn('Actualizando equipo en caché local:', err);
  }

  const actualizados = actuales.map((e) => (e.id === id ? equipoActualizado : e));
  localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(actualizados));
  return equipoActualizado;
};

export const deleteEquipment = async (id) => {
  if (!id) return false;

  const actuales = await getEquipment();
  const objetivo = actuales.find((e) => e.id === id);

  try {
    await deleteDoc(doc(db, 'equipment', id));

    const snapEq = await getDocs(collection(db, 'equipment')).catch(() => null);
    if (snapEq) {
      const promesas = [];
      snapEq.forEach((d) => {
        if (d.id === id) return;
        const data = d.data() || {};
        if (
          data.id === id ||
          (objetivo?.codigo && data.codigo === objetivo.codigo)
        ) {
          promesas.push(deleteDoc(doc(db, 'equipment', d.id)));
        }
      });
      if (promesas.length > 0) {
        await Promise.all(promesas);
      }
    }
  } catch (err) {
    throw formatFirestoreDeleteError(err, 'el activo tecnológico');
  }

  const filtrados = actuales.filter((e) => e.id !== id);
  try {
    localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(filtrados));
  } catch {
    // Ignorar error de cuota
  }

  return true;
};

export const addEquipmentReading = async (equipmentId, nuevaLectura) => {
  const actuales = await getEquipment();
  const equipo = actuales.find((e) => e.id === equipmentId);
  if (!equipo) return null;

  const lecturasActualizadas = [
    {
      fecha: nuevaLectura.fecha || new Date().toISOString().slice(0, 10),
      parametro: nuevaLectura.parametro || 'Medición Técnica',
      valor: Number(nuevaLectura.valor) || 0,
      unidad: nuevaLectura.unidad || 'Horas'
    },
    ...(equipo.lecturas || [])
  ];

  return await updateEquipment(equipmentId, { lecturas: lecturasActualizadas });
};

// ============================================================================
// 3. ALIAS DE EXPORTACIÓN PARA COMPATIBILIDAD TOTAL CON TODOS LOS MÓDULOS
// ============================================================================
export const obtenerZonas = getZones;
export const fetchZones = getZones;
export const crearZona = createZone;
export const addZone = createZone;
export const saveZone = createZone;
export const guardarZona = createZone;
export const actualizarZona = updateZone;
export const eliminarZona = deleteZone;
export const construirArbolZonas = buildZoneHierarchyTree;

export const obtenerEquipos = getEquipment;
export const fetchEquipment = getEquipment;
export const getAssets = getEquipment;
export const obtenerActivos = getEquipment;
export const crearEquipo = createEquipment;
export const addEquipment = createEquipment;
export const saveEquipment = createEquipment;
export const guardarEquipo = createEquipment;
export const actualizarEquipo = updateEquipment;
export const eliminarEquipo = deleteEquipment;
export const registrarLecturaEquipo = addEquipmentReading;

export default {
  syncCorporateCEOEmail,
  INITIAL_ZONES_SEED,
  INITIAL_EQUIPMENT_SEED,
  getZones,
  obtenerZonas,
  fetchZones,
  createZone,
  crearZona,
  addZone,
  saveZone,
  guardarZona,
  updateZone,
  actualizarZona,
  deleteZone,
  eliminarZona,
  buildZoneHierarchyTree,
  construirArbolZonas,
  getEquipment,
  obtenerEquipos,
  fetchEquipment,
  getAssets,
  obtenerActivos,
  createEquipment,
  crearEquipo,
  addEquipment,
  saveEquipment,
  guardarEquipo,
  updateEquipment,
  actualizarEquipo,
  deleteEquipment,
  eliminarEquipo,
  addEquipmentReading,
  registrarLecturaEquipo
};