import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  generateEntityId,
  hoyCaracasISO
} from '../../domain/finance/treasuryMath.js';
import {
  addEquipmentReading,
  createEquipment,
  deleteEquipment,
  getEquipment,
  getZones,
  updateEquipment
} from '../../services/assetsService';
import {
  DEFAULT_CATALOGS,
  getMasterCatalogs
} from '../../services/catalogsService';
import { getPreventivePlans } from '../../services/maintenanceService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import {
  EQUIPMENT_CRITICALITY_META,
  EQUIPMENT_STATUS_META,
  normalizeEquipmentCriticality,
  normalizeEquipmentStatus,
  type EnrichedEquipmentRecord,
  type EquipmentExtraSpec,
  type EquipmentTechnicalSpecs,
  type ReadingObservedState
} from './equipmentViewModel';

export interface EquipmentCatalogLists {
  clasificacion1Equipos: string[];
  clasificacion2Equipos: string[];
  estadosEquipo: string[];
  criticidadesEquipo: string[];
  unidadesLectura: string[];
}

export interface EquipmentWorkspaceBundle {
  equipment: Array<Record<string, unknown>>;
  zones: Array<Record<string, unknown>>;
  workOrders: Array<Record<string, unknown>>;
  preventivePlans: Array<Record<string, unknown>>;
  catalogs: EquipmentCatalogLists;
}

export interface EquipmentUpsertPayload {
  codigo: string;
  nombre: string;
  sedeId: string;
  areaId: string;
  areaNombre: string;
  plantaReferencia: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  modelo: string;
  serie: string;
  estadoText: string;
  criticidadText: string;
  proveedor: string;
  fechaInstalacion: string;
  garantiaEstado: string;
  garantiaVencimiento: string;
  especificaciones: EquipmentTechnicalSpecs;
  especificacionesExtra: EquipmentExtraSpec[];
  fotoUrl: string;
  manualUrl: string;
  notasTecnicas: string;
}

export interface ReadingCreatePayload {
  fecha: string;
  parametro: string;
  valor: number;
  unidad: string;
  estadoObservado: ReadingObservedState;
  observaciones: string;
}

function getDeletedWorkOrderIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const arr = JSON.parse(
      localStorage.getItem('igc_deleted_workorders_ids') || '[]'
    );
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

async function fetchWorkOrdersDefensive(): Promise<
  Array<Record<string, unknown>>
> {
  const deletedIds = getDeletedWorkOrderIds();
  const byId = new Map<string, Record<string, unknown>>();

  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    snap.forEach((docSnap) => {
      const data = (docSnap.data() ?? {}) as Record<string, unknown>;
      const docId = docSnap.id;
      const internalId =
        typeof data.id === 'string' && data.id.trim() ? data.id.trim() : docId;
      if (deletedIds.has(docId) || deletedIds.has(internalId)) return;
      byId.set(docId, { ...data, id: internalId, _firestoreId: docId });
    });
  } catch {
    // Fallback silencioso a caché local
  }

  if (byId.size === 0 && typeof localStorage !== 'undefined') {
    try {
      const cached = JSON.parse(
        localStorage.getItem('igc_workorders_cache') || '[]'
      );
      if (Array.isArray(cached)) {
        for (const item of cached) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const id = String(rec.id ?? rec._firestoreId ?? '').trim();
          if (!id || deletedIds.has(id) || byId.has(id)) continue;
          byId.set(id, rec);
        }
      }
    } catch {
      // Ignorar caché corrupto
    }
  }

  return Array.from(byId.values());
}

export function extractEquipmentCatalogLists(
  rawLists?: Record<string, unknown> | null
): EquipmentCatalogLists {
  const src = rawLists ?? {};
  const pick = (key: keyof typeof DEFAULT_CATALOGS): string[] => {
    const candidate = src[key];
    return Array.isArray(candidate) && candidate.length > 0
      ? candidate.map(String)
      : [...DEFAULT_CATALOGS[key]];
  };

  return {
    clasificacion1Equipos: pick('clasificacion1Equipos'),
    clasificacion2Equipos: pick('clasificacion2Equipos'),
    estadosEquipo: pick('estadosEquipo'),
    criticidadesEquipo: pick('criticidadesEquipo'),
    unidadesLectura: pick('unidadesLectura')
  };
}

/**
 * Carga paralela tolerante de `equipment`, `zones`, `workOrders`, `preventivePlans` y catálogos dinámicos.
 */
export async function fetchEquipmentWorkspaceBundle(): Promise<EquipmentWorkspaceBundle> {
  const [equipmentRaw, zonesRaw, workOrdersRaw, preventivesRaw, masterCat] =
    await Promise.all([
      getEquipment().catch(() => []),
      getZones().catch(() => []),
      fetchWorkOrdersDefensive().catch(() => []),
      getPreventivePlans().catch(() => []),
      getMasterCatalogs().catch(() => ({ listas: DEFAULT_CATALOGS }))
    ]);

  return {
    equipment: Array.isArray(equipmentRaw)
      ? (equipmentRaw as Array<Record<string, unknown>>)
      : [],
    zones: Array.isArray(zonesRaw)
      ? (zonesRaw as Array<Record<string, unknown>>)
      : [],
    workOrders: Array.isArray(workOrdersRaw) ? workOrdersRaw : [],
    preventivePlans: Array.isArray(preventivesRaw)
      ? (preventivesRaw as Array<Record<string, unknown>>)
      : [],
    catalogs: extractEquipmentCatalogLists(
      (masterCat as { listas?: Record<string, unknown> } | null)?.listas
    )
  };
}

/**
 * Guarda o actualiza la ficha maestra de un equipo preservando el 100% de las claves
 * originales (`...existingRawDoc`) para compatibilidad total con documentos reales en Firestore.
 */
export async function saveEquipmentRecord(
  payload: EquipmentUpsertPayload,
  existingRawDoc?: Record<string, unknown> | null,
  usuarioActivo?: Record<string, unknown> | null
): Promise<Record<string, unknown>> {
  const cleanCode = payload.codigo.trim().toUpperCase();
  const cleanName = payload.nombre.trim();
  const cleanSedeId = payload.sedeId.trim();

  const statusKey = normalizeEquipmentStatus(payload.estadoText);
  const resolvedStatusText =
    payload.estadoText.trim() || EQUIPMENT_STATUS_META[statusKey].legacyLabel;

  const critKey = normalizeEquipmentCriticality(payload.criticidadText);
  const resolvedCritText =
    payload.criticidadText.trim() ||
    EQUIPMENT_CRITICALITY_META[critKey].legacyLabel;

  const cleanExtraSpecs = payload.especificacionesExtra
    .map((item) => ({
      clave: item.clave.trim(),
      valor: item.valor.trim()
    }))
    .filter((item) => Boolean(item.clave || item.valor));

  const mergedPayload: Record<string, unknown> = {
    ...(existingRawDoc ?? {}),
    codigo: cleanCode,
    code: cleanCode,
    nombre: cleanName,
    name: cleanName,
    sedeId: cleanSedeId,
    zoneId: cleanSedeId,
    areaId: payload.areaId.trim(),
    ubicacionId: payload.areaId.trim() || cleanSedeId,
    areaNombre: payload.areaNombre.trim() || 'Área general',
    ubicacion: payload.areaNombre.trim() || 'Área general',
    plantaReferencia: payload.plantaReferencia.trim(),
    clasificacion1: payload.categoria.trim() || 'Infraestructura General',
    categoria: payload.categoria.trim() || 'Infraestructura General',
    clasificacion2: payload.subcategoria.trim(),
    marca: payload.marca.trim(),
    modelo: payload.modelo.trim(),
    serie: payload.serie.trim(),
    estado: resolvedStatusText,
    status: resolvedStatusText,
    criticidad: resolvedCritText,
    proveedor: payload.proveedor.trim(),
    fechaInstalacion: payload.fechaInstalacion.trim(),
    garantiaEstado: payload.garantiaEstado.trim() || 'Vigente',
    garantiaVencimiento: payload.garantiaVencimiento.trim(),
    especificaciones: {
      potencia: payload.especificaciones.potencia.trim(),
      voltaje: payload.especificaciones.voltaje.trim(),
      presionTrabajo: payload.especificaciones.presionTrabajo.trim(),
      refrigerante: payload.especificaciones.refrigerante.trim(),
      caudal: payload.especificaciones.caudal.trim()
    },
    especificacionesExtra: cleanExtraSpecs,
    fotoUrl: payload.fotoUrl.trim(),
    manualUrl: payload.manualUrl.trim(),
    notasTecnicas: payload.notasTecnicas.trim(),
    ...(usuarioActivo?.nombre
      ? { actualizadoPor: String(usuarioActivo.nombre) }
      : {})
  };

  const existingId =
    typeof existingRawDoc?.id === 'string' && existingRawDoc.id.trim()
      ? existingRawDoc.id.trim()
      : '';

  if (existingId) {
    const updated = await updateEquipment(existingId, mergedPayload);
    return (updated ?? { ...mergedPayload, id: existingId }) as Record<
      string,
      unknown
    >;
  }

  const newId = generateEntityId('eq');
  const created = await createEquipment({
    ...mergedPayload,
    id: newId,
    lecturas: Array.isArray(existingRawDoc?.lecturas)
      ? existingRawDoc.lecturas
      : [],
    repuestosAsociados: Array.isArray(existingRawDoc?.repuestosAsociados)
      ? existingRawDoc.repuestosAsociados
      : []
  });
  return (created ?? { ...mergedPayload, id: newId }) as Record<
    string,
    unknown
  >;
}

/**
 * Registra una lectura operativa acotando estrictamente los campos modificados en Firestore
 * a `['lecturas', 'updatedAt']` para cumplir la regla `hasOnly(['lecturas', 'updatedAt'])`
 * de `isInternalStaff()` en `firestore.rules` (evitando `permission-denied` en técnicos de campo).
 */
export async function recordOperationalReading(
  equipmentId: string,
  readingPayload: ReadingCreatePayload,
  usuarioActivo?: Record<string, unknown> | null
): Promise<void> {
  const cleanEqId = String(equipmentId || '').trim();
  if (!cleanEqId) {
    throw new Error('Identificador de equipo inválido.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const horaStr = now.toTimeString().slice(0, 8);
  const tecnicoNombre = String(
    usuarioActivo?.nombre ?? usuarioActivo?.email ?? 'Técnico Operativo'
  ).trim();

  const newReadingEntry = {
    id: generateEntityId('lec'),
    fecha: readingPayload.fecha.trim() || hoyCaracasISO(now),
    hora: horaStr,
    parametro: readingPayload.parametro.trim() || 'Medición Técnica',
    valor: Number(readingPayload.valor),
    unidad: readingPayload.unidad.trim() || 'Horas',
    estadoObservado: readingPayload.estadoObservado || 'NORMAL',
    observaciones: readingPayload.observaciones.trim(),
    tecnicoNombre,
    createdAt: nowIso
  };

  const docRef = doc(db, 'equipment', cleanEqId);
  let persistedInFirestore = false;

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const currentData = snap.data() ?? {};
      const existingReadings = Array.isArray(currentData.lecturas)
        ? currentData.lecturas
        : [];
      const nextReadings = [newReadingEntry, ...existingReadings];

      await updateDoc(docRef, {
        lecturas: nextReadings,
        updatedAt: nowIso
      });
      persistedInFirestore = true;

      // Sincronizar caché local de assetsService sin reescribir claves extra en Firestore
      if (typeof localStorage !== 'undefined') {
        try {
          const cached = JSON.parse(
            localStorage.getItem('igc_equipment_cache') || '[]'
          );
          if (Array.isArray(cached)) {
            const updatedCache = cached.map((item) =>
              item && item.id === cleanEqId
                ? { ...item, lecturas: nextReadings, updatedAt: nowIso }
                : item
            );
            localStorage.setItem(
              'igc_equipment_cache',
              JSON.stringify(updatedCache)
            );
          }
        } catch {
          // Ignorar error de caché local
        }
      }
    }
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === 'permission-denied') {
      throw new Error(
        'Tu perfil no tiene permisos para registrar lecturas operativas.'
      );
    }
  }

  if (!persistedInFirestore) {
    await addEquipmentReading(cleanEqId, newReadingEntry);
  }
}

/**
 * Elimina un activo vía `assetsService.deleteEquipment` y registra bitácora forense en `igc_audit_logs`.
 */
export async function deleteEquipmentRecord(
  equipment: EnrichedEquipmentRecord,
  usuarioActivo?: Record<string, unknown> | null,
  registrarAuditoriaFn?: ((payload: Record<string, unknown>) => Promise<unknown>) | null
): Promise<void> {
  await deleteEquipment(equipment.id);

  const auditFn: (payload: Record<string, unknown>) => Promise<unknown> =
    registrarAuditoriaFn ||
    (typeof window !== 'undefined'
      ? (
          window as unknown as {
            registrarAuditoriaIGC?: (
              p: Record<string, unknown>
            ) => Promise<unknown>;
          }
        ).registrarAuditoriaIGC
      : undefined) ||
    (registrarAuditoriaBorrado as unknown as (
      p: Record<string, unknown>
    ) => Promise<unknown>);

  await auditFn({
    modulo: 'Parque Tecnológico y QR (MOD_3)',
    tipoRegistro: 'Equipo / Activo Tecnológico',
    codigo: equipment.codigo || equipment.id,
    nombre: equipment.nombre,
    detalle: `Sede: ${equipment.sedeNombre} | Área: ${equipment.areaNombre} | Marca/Modelo: ${equipment.marcaModelo} | OTs abiertas al eliminar: ${equipment.openWorkOrdersCount}.`,
    usuario: usuarioActivo ?? null
  }).catch(() => null);
}
