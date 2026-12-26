import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import { getEquipment, getZones } from '../../services/assetsService';
import {
  getKardexValuationSummary,
  updateBudget
} from '../../services/financeService';
import { getWorkOrders } from '../../services/maintenanceService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import {
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  canUserManageWorkOrders,
  generateNextWorkOrderFolio,
  type EnrichedWorkOrderRecord,
  type WorkOrderChecklistItem,
  type WorkOrderPriorityKey,
  type WorkOrderStatusKey,
  type WorkOrderTypeKey
} from './workOrdersViewModel';

const WORK_ORDERS_CACHE_KEY = 'igc_workorders_cache';
const DELETED_WORK_ORDERS_KEY = 'igc_deleted_workorders_ids';
const KARDEX_V1_KEY = 'igc_kardex_inventory';
const KARDEX_V2_KEY = 'igc_kardex_inventory_v2';

export interface AvailableKardexPart {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  stockActual: number;
  costoUnitarioUsd: number;
  rawDoc: Record<string, unknown>;
}

export interface WorkOrdersWorkspaceBundle {
  workOrders: Array<Record<string, unknown>>;
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
  kardexParts: AvailableKardexPart[];
  directoryStaff: Array<Record<string, unknown>>;
}

export interface WorkOrderUpsertPayload {
  folio?: string;
  sedeId: string;
  sedeNombre: string;
  areaNombre: string;
  equipoId: string;
  equipoCodigo: string;
  equipoNombre: string;
  typeKey: WorkOrderTypeKey;
  priorityKey: WorkOrderPriorityKey;
  statusKey: WorkOrderStatusKey;
  titulo: string;
  descripcion: string;
  assigneeUid: string;
  assigneeName: string;
  fechaProgramada: string;
  presupuestoReferencia: string;
  notas: string;
}

export interface WorkOrderExecutionPatch {
  statusKey?: WorkOrderStatusKey;
  diagnostico?: string;
  trabajoRealizado?: string;
  recomendaciones?: string;
  horasHombre?: number;
  actividades?: WorkOrderChecklistItem[];
}

export interface ConsumePartInput {
  kardexItemId?: string;
  customNombre?: string;
  cantidad: number;
}

function readDeletedIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const arr = JSON.parse(localStorage.getItem(DELETED_WORK_ORDERS_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function appendDeletedIds(ids: Array<string | null | undefined>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const current = readDeletedIds();
    for (const id of ids) {
      if (id && String(id).trim()) current.add(String(id).trim());
    }
    localStorage.setItem(
      DELETED_WORK_ORDERS_KEY,
      JSON.stringify(Array.from(current))
    );
  } catch {
    // Ignorar error de storage
  }
}

function readLocalWorkOrdersCache(): Array<Record<string, unknown>> {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(WORK_ORDERS_CACHE_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === 'object')
        )
      : [];
  } catch {
    return [];
  }
}

function writeLocalWorkOrdersCache(list: Array<Record<string, unknown>>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WORK_ORDERS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignorar error de storage
  }
}

async function fetchActiveWorkOrders(): Promise<Array<Record<string, unknown>>> {
  const deletedIds = readDeletedIds();
  const byId = new Map<string, Record<string, unknown>>();

  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    snap.forEach((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      const folio = typeof data.folio === 'string' ? data.folio.trim() : '';
      const internalId =
        typeof data.id === 'string' && data.id.trim() ? data.id.trim() : d.id;
      if (
        deletedIds.has(d.id) ||
        deletedIds.has(internalId) ||
        (folio && deletedIds.has(`FOLIO_${folio}`))
      ) {
        return;
      }
      byId.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
    });
  } catch {
    // Fallback a servicio local
  }

  const localFallback = await getWorkOrders().catch(() => readLocalWorkOrdersCache());
  if (Array.isArray(localFallback)) {
    for (const item of localFallback) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = String(rec.id ?? rec._firestoreId ?? '').trim();
      const folio = typeof rec.folio === 'string' ? rec.folio.trim() : '';
      if (
        !id ||
        byId.has(id) ||
        deletedIds.has(id) ||
        (folio && deletedIds.has(`FOLIO_${folio}`))
      ) {
        continue;
      }
      byId.set(id, { ...rec, id });
    }
  }

  // Deduplicación en memoria por folio conservando el más reciente (cero deleteDoc en lectura)
  const byFolio = new Map<string, Record<string, unknown>>();
  for (const item of byId.values()) {
    const folioKey =
      typeof item.folio === 'string' && item.folio.trim()
        ? item.folio.trim().toUpperCase()
        : String(item.id);
    const existing = byFolio.get(folioKey);
    if (!existing) {
      byFolio.set(folioKey, item);
    } else {
      const nextTs = String(item.updatedAt ?? item.createdAt ?? '');
      const prevTs = String(existing.updatedAt ?? existing.createdAt ?? '');
      if (nextTs > prevTs) {
        byFolio.set(folioKey, item);
      }
    }
  }

  const finalList = Array.from(byFolio.values());
  writeLocalWorkOrdersCache(finalList);
  return finalList;
}

/**
 * Consulta exclusivamente el directorio operativo interno sin PII (`igc_directorio_interno`).
 */
async function fetchInternalDirectoryStaff(): Promise<
  Array<Record<string, unknown>>
> {
  try {
    const snap = await getDocs(collection(db, 'igc_directorio_interno'));
    const list: Array<Record<string, unknown>> = [];
    snap.forEach((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      list.push({ ...data, uid: String(data.uid ?? d.id) });
    });
    return list;
  } catch {
    return [];
  }
}

async function fetchAvailableKardexParts(): Promise<AvailableKardexPart[]> {
  try {
    const summary = await getKardexValuationSummary();
    const rawItems = Array.isArray(summary?.items) ? summary.items : [];
    return rawItems
      .filter((x): x is Record<string, unknown> =>
        Boolean(x && typeof x === 'object')
      )
      .map((item, idx) => {
        const id = String(item.id ?? `kdx-${idx + 1}`).trim();
        const stockRaw = Number(item.stockActual ?? item.cantidad ?? 0);
        const costRaw = Number(
          item.costoUnitarioUSD ?? item.precioUnitarioUSD ?? 0
        );
        let costoUnitarioUsd = 0;
        if (Number.isFinite(costRaw) && costRaw >= 0) {
          try {
            costoUnitarioUsd = fromMinorUnits(toMinorUnits(costRaw));
          } catch {
            costoUnitarioUsd = 0;
          }
        }
        return {
          id,
          codigo: String(item.codigo ?? item.code ?? id).trim().toUpperCase(),
          nombre: String(item.nombre ?? item.descripcion ?? 'Repuesto').trim(),
          categoria: String(item.categoria ?? item.tipoRecurso ?? 'General').trim(),
          unidad: String(item.unidad ?? 'UND').trim(),
          stockActual: Number.isFinite(stockRaw) ? Math.max(0, stockRaw) : 0,
          costoUnitarioUsd,
          rawDoc: item
        };
      });
  } catch {
    return [];
  }
}

export async function fetchWorkOrdersWorkspaceBundle(): Promise<WorkOrdersWorkspaceBundle> {
  const [workOrders, zonesRaw, equipmentRaw, kardexParts, directoryStaff] =
    await Promise.all([
      fetchActiveWorkOrders().catch(() => []),
      getZones().catch(() => []),
      getEquipment().catch(() => []),
      fetchAvailableKardexParts().catch(() => []),
      fetchInternalDirectoryStaff().catch(() => [])
    ]);

  return {
    workOrders,
    zones: Array.isArray(zonesRaw)
      ? (zonesRaw as Array<Record<string, unknown>>)
      : [],
    equipment: Array.isArray(equipmentRaw)
      ? (equipmentRaw as Array<Record<string, unknown>>)
      : [],
    kardexParts,
    directoryStaff
  };
}

function upsertInLocalCache(savedDoc: Record<string, unknown>): void {
  const current = readLocalWorkOrdersCache();
  const savedId = String(savedDoc.id ?? '');
  const savedFolio = String(savedDoc.folio ?? '').toUpperCase();
  const filtered = current.filter(
    (x) =>
      String(x.id ?? '') !== savedId &&
      (!savedFolio || String(x.folio ?? '').toUpperCase() !== savedFolio)
  );
  writeLocalWorkOrdersCache([savedDoc, ...filtered]);
}

async function trySyncLinkedBudgetState(
  savedDoc: Record<string, unknown>,
  canManage: boolean
): Promise<void> {
  if (!canManage) return;
  const origenId = String(savedDoc.presupuestoOrigenId ?? '').trim();
  if (!origenId) return;

  const estadoFirestore = String(savedDoc.estado ?? '');
  const estadoOT =
    estadoFirestore === 'Terminada'
      ? 'Ejecutado (Con Acta)'
      : estadoFirestore === 'En espera de material'
      ? 'Paralizado'
      : 'En Ejecución';

  try {
    await updateBudget(origenId, { estadoOT });
  } catch {
    // Ignorar si el presupuesto legacy no existe
  }
}

/**
 * Crea o actualiza una Orden de Trabajo preservando todas las claves existentes (`...existingRawDoc`).
 */
export async function saveWorkOrderRecord(
  payload: WorkOrderUpsertPayload,
  existingRawDoc?: Record<string, unknown> | null,
  currentWorkOrders: Array<Record<string, unknown>> = [],
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): Promise<Record<string, unknown>> {
  const nowIso = new Date().toISOString();
  const todayIso = hoyCaracasISO();

  const existingId =
    typeof existingRawDoc?.id === 'string' && existingRawDoc.id.trim()
      ? existingRawDoc.id.trim()
      : '';
  const finalId = existingId || generateEntityId('ot');
  const finalFolio =
    (typeof existingRawDoc?.folio === 'string' && existingRawDoc.folio.trim()
      ? existingRawDoc.folio.trim().toUpperCase()
      : '') ||
    (payload.folio?.trim().toUpperCase() ?? '') ||
    generateNextWorkOrderFolio(currentWorkOrders);

  const statusMeta = WORK_ORDER_STATUS_META[payload.statusKey];
  const priorityMeta = WORK_ORDER_PRIORITY_META[payload.priorityKey];
  const typeMeta = WORK_ORDER_TYPE_META[payload.typeKey];

  const cleanAssignee = payload.assigneeName.trim() || 'Sin asignar';

  const mergedDoc: Record<string, unknown> = {
    ...(existingRawDoc ?? {}),
    id: finalId,
    _firestoreId: finalId,
    folio: finalFolio,
    titulo: payload.titulo.trim(),
    title: payload.titulo.trim(),
    descripcion: payload.descripcion.trim(),
    sedeId: payload.sedeId.trim(),
    zoneId: payload.sedeId.trim(),
    sedeNombre: payload.sedeNombre.trim(),
    areaNombre: payload.areaNombre.trim() || 'Área general',
    ubicacion: payload.areaNombre.trim() || 'Área general',
    equipoId: payload.equipoId.trim(),
    equipoCodigo: payload.equipoCodigo.trim().toUpperCase(),
    equipoNombre: payload.equipoNombre.trim() || 'Infraestructura general',
    equipmentName: payload.equipoNombre.trim() || 'Infraestructura general',
    tipo: typeMeta.firestoreValue,
    prioridad: priorityMeta.firestoreValue,
    priority: priorityMeta.firestoreValue,
    estado: statusMeta.firestoreValue,
    status: statusMeta.firestoreValue,
    tecnicoAsignadoUid: payload.assigneeUid.trim(),
    tecnicoAsignado: cleanAssignee,
    assignedTo: cleanAssignee,
    responsable: cleanAssignee,
    fechaProgramada: payload.fechaProgramada.trim() || todayIso,
    presupuestoCodigo: payload.presupuestoReferencia.trim(),
    notas: payload.notas.trim(),
    ...(payload.statusKey === 'TERMINADA' && !existingRawDoc?.fechaCierre
      ? { fechaCierre: todayIso, avancePct: 100 }
      : {}),
    actividades: Array.isArray(existingRawDoc?.actividades)
      ? existingRawDoc.actividades
      : [],
    recursosCampo: Array.isArray(existingRawDoc?.recursosCampo)
      ? existingRawDoc.recursosCampo
      : [],
    fotosEvidencia: Array.isArray(existingRawDoc?.fotosEvidencia)
      ? existingRawDoc.fotosEvidencia
      : [],
    createdAt:
      typeof existingRawDoc?.createdAt === 'string' && existingRawDoc.createdAt
        ? existingRawDoc.createdAt
        : nowIso,
    fechaCreacion:
      typeof existingRawDoc?.fechaCreacion === 'string' &&
      existingRawDoc.fechaCreacion
        ? existingRawDoc.fechaCreacion
        : todayIso,
    updatedAt: nowIso,
    ...(usuarioActivo?.nombre
      ? { actualizadoPor: String(usuarioActivo.nombre) }
      : {})
  };

  await setDoc(doc(db, 'workOrders', finalId), mergedDoc, { merge: true });
  upsertInLocalCache(mergedDoc);
  await trySyncLinkedBudgetState(
    mergedDoc,
    canUserManageWorkOrders(usuarioActivo, esCEO)
  );
  return mergedDoc;
}

/**
 * Actualiza ejecución técnica (estado Kanban, diagnóstico, trabajo ejecutado, horas y checklist).
 */
export async function updateWorkOrderExecution(
  ot: EnrichedWorkOrderRecord,
  patch: WorkOrderExecutionPatch,
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): Promise<Record<string, unknown>> {
  const nowIso = new Date().toISOString();
  const todayIso = hoyCaracasISO();

  const nextStatusKey = patch.statusKey ?? ot.statusKey;
  const statusMeta = WORK_ORDER_STATUS_META[nextStatusKey];
  const nextActividades = patch.actividades ?? ot.actividades;

  const avancePct =
    nextStatusKey === 'TERMINADA'
      ? 100
      : nextActividades.length > 0
      ? Math.round(
          (nextActividades.filter((a) => a.completada).length /
            nextActividades.length) *
            100
        )
      : nextStatusKey === 'EN_PROCESO'
      ? 60
      : nextStatusKey === 'ESPERA_REPUESTO'
      ? 35
      : 0;

  const updatedDoc: Record<string, unknown> = {
    ...ot.rawDoc,
    id: ot.id,
    estado: statusMeta.firestoreValue,
    status: statusMeta.firestoreValue,
    avancePct,
    actividades: nextActividades,
    ...(patch.diagnostico !== undefined
      ? {
          diagnostico: patch.diagnostico.trim(),
          diagnosticoIA: patch.diagnostico.trim()
        }
      : {}),
    ...(patch.trabajoRealizado !== undefined
      ? { trabajoRealizado: patch.trabajoRealizado.trim() }
      : {}),
    ...(patch.recomendaciones !== undefined
      ? { recomendaciones: patch.recomendaciones.trim() }
      : {}),
    ...(patch.horasHombre !== undefined && Number.isFinite(patch.horasHombre)
      ? { horasHombre: Math.max(0, Number(patch.horasHombre)) }
      : {}),
    fechaCierre:
      nextStatusKey === 'TERMINADA'
        ? ot.fechaCierre || todayIso
        : nextStatusKey !== 'CANCELADA'
        ? ''
        : ot.fechaCierre,
    updatedAt: nowIso,
    ...(usuarioActivo?.nombre
      ? { ejecutadoPor: String(usuarioActivo.nombre) }
      : {})
  };

  await setDoc(doc(db, 'workOrders', ot.id), updatedDoc, { merge: true });
  upsertInLocalCache(updatedDoc);
  await trySyncLinkedBudgetState(
    updatedDoc,
    canUserManageWorkOrders(usuarioActivo, esCEO)
  );
  return updatedDoc;
}

/**
 * Imputa un repuesto a la OT y descuenta stock en Kardex (`kardexItems` / `inventory`)
 * sin doble descuento (`kardexDeducted`) y respetando permisos RBAC de `firestore.rules`.
 */
export async function consumePartOnWorkOrder(
  ot: EnrichedWorkOrderRecord,
  input: ConsumePartInput,
  availableParts: AvailableKardexPart[],
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): Promise<Record<string, unknown>> {
  const qty = Number(input.cantidad);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Ingresa una cantidad válida mayor a cero.');
  }

  const matchedKardex = input.kardexItemId
    ? availableParts.find((p) => p.id === input.kardexItemId) ?? null
    : null;

  if (!matchedKardex && !input.customNombre?.trim()) {
    throw new Error('Selecciona un repuesto del Kardex o indica su descripción.');
  }

  if (matchedKardex && qty > matchedKardex.stockActual) {
    throw new Error(
      `Stock insuficiente en Kardex (${matchedKardex.stockActual} ${matchedKardex.unidad} disponibles).`
    );
  }

  const unitCents = matchedKardex
    ? toMinorUnits(matchedKardex.costoUnitarioUsd)
    : 0;
  const lineTotalCents = Math.round(unitCents * qty);
  const costoUnitarioUSD = fromMinorUnits(unitCents);
  const costoTotalUSD = fromMinorUnits(lineTotalCents);
  const todayIso = hoyCaracasISO();
  const nowIso = new Date().toISOString();

  const canDeductKardexInCloud =
    Boolean(matchedKardex) && canUserManageWorkOrders(usuarioActivo, esCEO);

  let kardexDeducted = false;
  if (matchedKardex && canDeductKardexInCloud) {
    const nextStock = Math.max(0, Number((matchedKardex.stockActual - qty).toFixed(4)));
    const updatedKardexDoc: Record<string, unknown> = {
      ...matchedKardex.rawDoc,
      id: matchedKardex.id,
      stockActual: nextStock,
      updatedAt: nowIso
    };

    await Promise.all([
      setDoc(doc(db, 'kardexItems', matchedKardex.id), updatedKardexDoc, {
        merge: true
      }),
      setDoc(doc(db, 'inventory', matchedKardex.id), updatedKardexDoc, {
        merge: true
      })
    ]);
    kardexDeducted = true;

    if (typeof localStorage !== 'undefined') {
      try {
        const nextLocalParts = availableParts.map((p) =>
          p.id === matchedKardex.id ? updatedKardexDoc : p.rawDoc
        );
        localStorage.setItem(KARDEX_V1_KEY, JSON.stringify(nextLocalParts));
        localStorage.setItem(KARDEX_V2_KEY, JSON.stringify(nextLocalParts));
      } catch {
        // Ignorar error de caché
      }
    }
  }

  const newPartEntry = {
    id: generateEntityId('part'),
    kardexItemId: matchedKardex?.id ?? '',
    codigoKardex: matchedKardex?.codigo ?? 'MANUAL',
    nombre: matchedKardex
      ? matchedKardex.nombre
      : String(input.customNombre ?? '').trim(),
    unidad: matchedKardex?.unidad ?? 'UND',
    cantidad: qty,
    costoUnitarioUSD,
    costoTotalUSD,
    fecha: todayIso,
    kardexDeducted
  };

  const existingRecursos = Array.isArray(ot.rawDoc.recursosCampo)
    ? (ot.rawDoc.recursosCampo as Array<Record<string, unknown>>)
    : [];
  const nextRecursos = [newPartEntry, ...existingRecursos];

  const prevTotalCents = toMinorUnits(
    Number.isFinite(Number(ot.rawDoc.costoTotalUSD))
      ? Math.max(0, Number(ot.rawDoc.costoTotalUSD))
      : ot.partsTotalCostUsd
  );
  const nextCostoTotalUSD = fromMinorUnits(prevTotalCents + lineTotalCents);

  const updatedOt: Record<string, unknown> = {
    ...ot.rawDoc,
    id: ot.id,
    recursosCampo: nextRecursos,
    costoTotalUSD: nextCostoTotalUSD,
    updatedAt: nowIso
  };

  await setDoc(doc(db, 'workOrders', ot.id), updatedOt, { merge: true });
  upsertInLocalCache(updatedOt);
  return updatedOt;
}

/**
 * Elimina una OT (exclusivo `isManagementRole()`) y registra bitácora forense en `igc_audit_logs`.
 */
export async function deleteWorkOrderRecord(
  ot: EnrichedWorkOrderRecord,
  usuarioActivo?: Record<string, unknown> | null,
  registrarAuditoriaFn?: ((payload: Record<string, unknown>) => Promise<unknown>) | null
): Promise<void> {
  appendDeletedIds([ot.id, ot.folio ? `FOLIO_${ot.folio}` : null]);

  const cached = readLocalWorkOrdersCache().filter(
    (x) =>
      String(x.id ?? '') !== ot.id &&
      String(x.folio ?? '').toUpperCase() !== ot.folio.toUpperCase()
  );
  writeLocalWorkOrdersCache(cached);

  await deleteDoc(doc(db, 'workOrders', ot.id));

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
    modulo: 'Órdenes de Trabajo (MOD_4)',
    tipoRegistro: 'Orden de Trabajo',
    codigo: ot.folio || ot.id,
    nombre: ot.titulo,
    detalle: `Sede: ${ot.sedeNombre} | Equipo: ${ot.equipoCodigo} ${ot.equipoNombre} | Estado al eliminar: ${ot.rawStatusText} | Repuestos imputados: ${ot.partsCount}.`,
    usuario: usuarioActivo ?? null
  }).catch(() => null);
}
