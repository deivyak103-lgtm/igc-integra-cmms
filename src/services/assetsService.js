// src/services/assetsService.js
import { db } from '../config/firebase';
import {
  collection,
  getDocs,
  setDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';

const STORAGE_KEYS = {
  ZONES: 'igc_zones_cache',
  EQUIPMENT: 'igc_equipment_cache',
  DELETED_ZONES: 'igc_deleted_zones_ids',
  DELETED_EQUIPMENT: 'igc_deleted_equipment_ids'
};

export const syncCorporateCEOEmail = () => {
  try {
    const usuarios = JSON.parse(localStorage.getItem('igc_usuarios_registrados') || '[]');
    const correoRealCEO = 'deivy.melendez@igcintegra.com';

    const perfilRealCEO = {
      id: 'ceo-deivy-melendez-oficial',
      nombre: 'Ing. Deivy Meléndez',
      cedula: 'V-22603000',
      fechaNacimiento: '1993-09-21',
      sexo: 'Masculino',
      direccion: 'Caracas, Distrito Capital',
      telefono: '+58 412-0000000',
      email: correoRealCEO,
      password: '2026',
      cargo: 'Presidente / CEO',
      especialidad: 'Ingeniería Civil y Hospitalaria NFPA 99',
      rol: 'CEO',
      estado: 'ACTIVO',
      sedeAsignada: 'TODAS'
    };

    const existe =
      Array.isArray(usuarios) &&
      usuarios.some((u) => u.email && u.email.toLowerCase() === correoRealCEO);

    if (!existe && Array.isArray(usuarios)) {
      usuarios.unshift(perfilRealCEO);
      localStorage.setItem('igc_usuarios_registrados', JSON.stringify(usuarios));
    }

    const sesion = JSON.parse(localStorage.getItem('igc_session_user') || 'null');
    if (sesion && (sesion.rol === 'CEO' || sesion.email === 'presidencia@igcintegra.com')) {
      sesion.emailCorporativo = correoRealCEO;
      localStorage.setItem('igc_session_user', JSON.stringify(sesion));
    }
  } catch (e) {
    console.warn('Error sincronizando correo corporativo CEO:', e);
  }
};

syncCorporateCEOEmail();

// ============================================================================
// 1. CATÁLOGO DE REFERENCIA (EXPORTADO POR COMPATIBILIDAD, SIN RE-INYECCIÓN)
// ============================================================================
export const INITIAL_ZONES_SEED = [];

const KNOWN_SEED_ZONE_IDS = [
  'sede-hcc-caracas',
  'sede-cmc-caracas',
  'zona-cmc-edif-1',
  'zona-cmc-piso-2',
  'zona-cmc-quirofano-1',
  'zona-cmc-sala-maquinas'
];

const obtenerListaNegraIds = (storageKey) => {
  try {
    const arr = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const guardarEnListaNegraIds = (storageKey, idsNuevos = []) => {
  try {
    const actual = obtenerListaNegraIds(storageKey);
    idsNuevos.forEach((id) => {
      if (id) actual.add(String(id));
    });
    localStorage.setItem(storageKey, JSON.stringify(Array.from(actual)));
  } catch {
    // Ignorar error de storage
  }
};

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
// LECTURA DE ZONAS CON ID DE FIREBASE INTACTO Y FILTRO DE LISTA NEGRA
// ============================================================================
export const getZones = async () => {
  const idsEliminados = obtenerListaNegraIds(STORAGE_KEYS.DELETED_ZONES);
  const mapaUnico = new Map();

  try {
    const [snapZones, snapZonasEsp] = await Promise.all([
      getDocs(collection(db, 'zones')).catch(() => null),
      getDocs(collection(db, 'zonas')).catch(() => null)
    ]);

    if (snapZones) {
      snapZones.forEach((d) => {
        const data = d.data() || {};
        if (
          !idsEliminados.has(d.id) &&
          !(data.id && idsEliminados.has(data.id)) &&
          !(data.codigo && idsEliminados.has(`CODE_${data.codigo}`))
        ) {
          // CRÍTICO: Pasamos d.id como idForzado para que data.id="" nunca borre el ID real de Firebase
          mapaUnico.set(d.id, normalizarNodoZona({ ...data, id: d.id }, d.id));
        }
      });
    }

    if (snapZonasEsp) {
      snapZonasEsp.forEach((d) => {
        const data = d.data() || {};
        if (
          !idsEliminados.has(d.id) &&
          !(data.id && idsEliminados.has(data.id)) &&
          !(data.codigo && idsEliminados.has(`CODE_${data.codigo}`)) &&
          !mapaUnico.has(d.id)
        ) {
          mapaUnico.set(d.id, normalizarNodoZona({ ...data, id: d.id }, d.id));
        }
      });
    }
  } catch (err) {
    console.warn('Leyendo árbol de localizaciones desde caché local:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.ZONES) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (
          loc &&
          loc.id &&
          !idsEliminados.has(loc.id) &&
          !(loc.codigo && idsEliminados.has(`CODE_${loc.codigo}`)) &&
          !mapaUnico.has(loc.id)
        ) {
          mapaUnico.set(loc.id, normalizarNodoZona(loc, loc.id));
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const listaFinal = Array.from(mapaUnico.values());
  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(listaFinal));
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

  // Si este ID o Código estuvo antes en lista de eliminados, liberarlo
  const eliminados = obtenerListaNegraIds(STORAGE_KEYS.DELETED_ZONES);
  eliminados.delete(nuevoId);
  eliminados.delete(`CODE_${codigoLimpio}`);
  localStorage.setItem(
    STORAGE_KEYS.DELETED_ZONES,
    JSON.stringify(Array.from(eliminados))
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

// Eliminación real en cascada (Borra la sede/área y todas sus sub-áreas en Firebase y LocalStorage)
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
  const listaCodigosNegra = Array.from(codigosAEliminar).map((c) => `CODE_${c}`);
  guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [
    ...listaIdsBorrar,
    ...listaCodigosNegra
  ]);

  const filtradas = actuales.filter((z) => !idsAEliminar.has(z.id));
  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(filtradas));

  try {
    for (const idBorrar of listaIdsBorrar) {
      await Promise.all([
        deleteDoc(doc(db, 'zones', idBorrar)).catch(() => {}),
        deleteDoc(doc(db, 'zonas', idBorrar)).catch(() => {})
      ]);
    }

    // Barrer Firebase por si algún documento tenía id interno vacío pero coincide con el código o parentId
    const [snapZ, snapEsp] = await Promise.all([
      getDocs(collection(db, 'zones')).catch(() => null),
      getDocs(collection(db, 'zonas')).catch(() => null)
    ]);
    const promesas = [];
    if (snapZ) {
      snapZ.forEach((d) => {
        const data = d.data() || {};
        if (
          idsAEliminar.has(d.id) ||
          (data.id && idsAEliminar.has(data.id)) ||
          (data.parentId && idsAEliminar.has(data.parentId)) ||
          (data.sedeId && idsAEliminar.has(data.sedeId)) ||
          (data.codigo && codigosAEliminar.has(data.codigo))
        ) {
          guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [d.id]);
          promesas.push(deleteDoc(doc(db, 'zones', d.id)).catch(() => {}));
        }
      });
    }
    if (snapEsp) {
      snapEsp.forEach((d) => {
        const data = d.data() || {};
        if (
          idsAEliminar.has(d.id) ||
          (data.id && idsAEliminar.has(data.id)) ||
          (data.parentId && idsAEliminar.has(data.parentId)) ||
          (data.codigo && codigosAEliminar.has(data.codigo))
        ) {
          guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [d.id]);
          promesas.push(deleteDoc(doc(db, 'zonas', d.id)).catch(() => {}));
        }
      });
    }
    await Promise.all(promesas);
  } catch {
    // Continuar
  }

  return true;
};

// Vaciar todas las sedes y áreas a 0 absoluto barriendo toda la colección de Firebase
export const clearAllZonesToZero = async () => {
  const actuales = await getZones();
  const todosLosIds = actuales.map((z) => z.id);
  const todosLosCodigos = actuales
    .map((z) => (z.codigo ? `CODE_${z.codigo}` : null))
    .filter(Boolean);

  guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [
    ...todosLosIds,
    ...todosLosCodigos,
    ...KNOWN_SEED_ZONE_IDS,
    'CODE_CMC',
    'CODE_CMC-ED1',
    'CODE_CMC-ED1-P2',
    'CODE_CMC-QX-01',
    'CODE_CMC-SM-PB',
    'CODE_HCC'
  ]);

  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify([]));
  localStorage.setItem('igc_sede_activa_id', 'TODAS');

  try {
    const [snapZ, snapEsp] = await Promise.all([
      getDocs(collection(db, 'zones')).catch(() => null),
      getDocs(collection(db, 'zonas')).catch(() => null)
    ]);
    const promesas = [];
    if (snapZ) {
      snapZ.forEach((d) => {
        guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [d.id]);
        promesas.push(deleteDoc(doc(db, 'zones', d.id)).catch(() => {}));
      });
    }
    if (snapEsp) {
      snapEsp.forEach((d) => {
        guardarEnListaNegraIds(STORAGE_KEYS.DELETED_ZONES, [d.id]);
        promesas.push(deleteDoc(doc(db, 'zonas', d.id)).catch(() => {}));
      });
    }
    await Promise.all(promesas);
  } catch {
    // Ignorar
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
  const idsEliminados = obtenerListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT);
  const mapaEquipos = new Map();

  try {
    const [snapEquipment, snapEquiposEsp] = await Promise.all([
      getDocs(collection(db, 'equipment')).catch(() => null),
      getDocs(collection(db, 'equipos')).catch(() => null)
    ]);

    if (snapEquipment) {
      snapEquipment.forEach((d) => {
        const data = d.data() || {};
        if (!idsEliminados.has(d.id) && !(data.id && idsEliminados.has(data.id))) {
          // CRÍTICO: id: d.id va DESPUÉS de ...data para que jamás quede vacío
          mapaEquipos.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
        }
      });
    }

    if (snapEquiposEsp) {
      snapEquiposEsp.forEach((d) => {
        const data = d.data() || {};
        if (
          !idsEliminados.has(d.id) &&
          !(data.id && idsEliminados.has(data.id)) &&
          !mapaEquipos.has(d.id)
        ) {
          mapaEquipos.set(d.id, {
            codigo: data.codigo || data.tag || d.id,
            nombre: data.nombre || 'Equipo Clínico',
            marca: data.marca || '',
            modelo: data.modelo || '',
            serie: data.serie || data.serial || '',
            ubicacion: data.ubicacion || data.zonaNombre || '',
            sedeId: data.sedeId || data.sedeRaizId || 'TODAS',
            estado: data.estado || 'En Servicio',
            criticidad: data.criticidad || data.prioridad || 'Crítico NFPA 99 Cat 1',
            ...data,
            id: d.id,
            _firestoreId: d.id
          });
        }
      });
    }
  } catch (err) {
    console.warn('Leyendo equipos desde almacenamiento local:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.EQUIPMENT) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (loc && loc.id && !idsEliminados.has(loc.id) && !mapaEquipos.has(loc.id)) {
          mapaEquipos.set(loc.id, loc);
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const listaFinal = Array.from(mapaEquipos.values());
  localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(listaFinal));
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

  const eliminados = obtenerListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT);
  if (eliminados.has(idDoc)) {
    eliminados.delete(idDoc);
    localStorage.setItem(
      STORAGE_KEYS.DELETED_EQUIPMENT,
      JSON.stringify(Array.from(eliminados))
    );
  }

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
  guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [id]);

  const actuales = await getEquipment();
  const objetivo = actuales.find((e) => e.id === id);
  const filtrados = actuales.filter((e) => e.id !== id);
  localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify(filtrados));

  try {
    await Promise.all([
      deleteDoc(doc(db, 'equipment', id)).catch(() => {}),
      deleteDoc(doc(db, 'equipos', id)).catch(() => {})
    ]);

    const [snapEq, snapEsp] = await Promise.all([
      getDocs(collection(db, 'equipment')).catch(() => null),
      getDocs(collection(db, 'equipos')).catch(() => null)
    ]);
    const promesas = [];
    if (snapEq) {
      snapEq.forEach((d) => {
        const data = d.data() || {};
        if (
          d.id === id ||
          data.id === id ||
          (objetivo?.codigo && data.codigo === objetivo.codigo)
        ) {
          guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [d.id]);
          promesas.push(deleteDoc(doc(db, 'equipment', d.id)).catch(() => {}));
        }
      });
    }
    if (snapEsp) {
      snapEsp.forEach((d) => {
        const data = d.data() || {};
        if (
          d.id === id ||
          data.id === id ||
          (objetivo?.codigo && data.codigo === objetivo.codigo)
        ) {
          guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [d.id]);
          promesas.push(deleteDoc(doc(db, 'equipos', d.id)).catch(() => {}));
        }
      });
    }
    await Promise.all(promesas);
  } catch (err) {
    console.warn('Eliminando equipo en caché local:', err);
  }

  return true;
};

export const clearAllEquipmentToZero = async () => {
  const actuales = await getEquipment();
  const ids = actuales.map((e) => e.id);
  guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [
    ...ids,
    'eq-cmc-001',
    'eq-cmc-002',
    'eq-cmc-003',
    'eq-cmc-004'
  ]);

  localStorage.setItem(STORAGE_KEYS.EQUIPMENT, JSON.stringify([]));

  try {
    const [snapEq, snapEsp] = await Promise.all([
      getDocs(collection(db, 'equipment')).catch(() => null),
      getDocs(collection(db, 'equipos')).catch(() => null)
    ]);
    const promesas = [];
    if (snapEq) {
      snapEq.forEach((d) => {
        guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [d.id]);
        promesas.push(deleteDoc(doc(db, 'equipment', d.id)).catch(() => {}));
      });
    }
    if (snapEsp) {
      snapEsp.forEach((d) => {
        guardarEnListaNegraIds(STORAGE_KEYS.DELETED_EQUIPMENT, [d.id]);
        promesas.push(deleteDoc(doc(db, 'equipos', d.id)).catch(() => {}));
      });
    }
    await Promise.all(promesas);
  } catch {
    // Ignorar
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
  clearAllZonesToZero,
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
  clearAllEquipmentToZero,
  addEquipmentReading,
  registrarLecturaEquipo
};