import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import { getZones } from '../../services/assetsService';
import { DEFAULT_CATALOGS, getMasterCatalogs } from '../../services/catalogsService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import {
  calculateStockAdjustment,
  computeSingleItemValuationCents,
  DEFAULT_KARDEX_CATEGORIES,
  DEFAULT_SUPPLIER_RATINGS,
  DEFAULT_SUPPLIER_SPECIALTIES,
  generateNextKardexSku,
  generateNextSupplierCode,
  type EnrichedKardexItem,
  type EnrichedStaffRecord,
  type EnrichedSupplierRecord,
  type KardexMovementHistoryEntry,
  type KardexMovementType,
  type KardexResourceType,
  type ResourcesUserSessionLike
} from './resourcesViewModel';

const STORAGE_KEYS = {
  KARDEX_V1: 'igc_kardex_inventory',
  KARDEX_V2: 'igc_kardex_inventory_v2',
  KARDEX_SYNC_MOD1: 'igc_kardex_cache_v1',
  KARDEX_LOGS: 'igc_kardex_movements_v2',
  SUPPLIERS: 'igc_suppliers_directory_v2',
  PERSONNEL: 'igc_personnel_directory_v2',
  WORK_ORDERS: 'igc_workorders_cache',
  DELETED_KARDEX: 'igc_deleted_kardex_ids',
  DELETED_SUPPLIERS: 'igc_deleted_suppliers_ids',
  DELETED_PERSONNEL: 'igc_deleted_personnel_ids'
} as const;

const LEGACY_SEED_KARDEX_IDS = ['rep-001', 'rep-002', 'rep-003'];
const MAX_EMBEDDED_MOVEMENTS = 60;

export interface ResourcesWorkspaceBundle {
  kardexRaw: Array<Record<string, unknown>>;
  suppliersRaw: Array<Record<string, unknown>>;
  staffRaw: Array<Record<string, unknown>>;
  zonesRaw: Array<Record<string, unknown>>;
  workOrdersRaw: Array<Record<string, unknown>>;
  localMovementLogs: Array<Record<string, unknown>>;
  kardexCategories: string[];
  supplierSpecialties: string[];
}

export interface SaveKardexItemInput {
  id?: string;
  codigo?: string;
  tipoRecurso: KardexResourceType;
  nombre: string;
  categoria: string;
  ubicacionAlmacen: string;
  unidad: string;
  stockActual: number;
  stockMinimo: number;
  costoUnitarioUsd: number;
  proveedorId?: string;
  proveedorNombre?: string;
  proveedorRif?: string;
  notas?: string;
}

export interface ApplyKardexMovementInput {
  tipo: KardexMovementType;
  cantidad: number;
  motivo: string;
  referenciaOt?: string;
}

export interface SaveSupplierInput {
  id?: string;
  codigo?: string;
  razonSocial: string;
  rif: string;
  especialidad: string;
  atencionContacto?: string;
  telefono?: string;
  email?: string;
  direccionFiscal?: string;
  condicionPago?: string;
  datosBancarios?: string;
  calificacion?: string;
  isActive: boolean;
  notas?: string;
}

export interface SaveStaffInput {
  id?: string;
  nombre: string;
  cedula: string;
  cargo: string;
  especialidad: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  sedeId?: string;
  sedeNombre?: string;
  isActive: boolean;
  fechaIngreso?: string;
  certificaciones?: string;
  fechaVencimientoCertificacion?: string;
  costoHoraUsd?: number;
  tarifaVentaHoraUsd?: number;
  notas?: string;
}

function readLocalArray(key: string): Array<Record<string, unknown>> {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      : [];
  } catch {
    return [];
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignorar error de cuota
  }
}

function readDeletedIdSet(key: string, extraExcluded: string[] = []): Set<string> {
  const set = new Set<string>(extraExcluded);
  if (typeof window === 'undefined') return set;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return set;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const clean = String(item ?? '').trim();
        if (clean) set.add(clean);
      }
    }
  } catch {
    // Ignorar
  }
  return set;
}

function markIdDeleted(key: string, id: string): void {
  const current = readDeletedIdSet(key);
  current.add(id);
  writeLocalJson(key, Array.from(current));
}

function unmarkIdDeleted(key: string, id: string): void {
  const current = readDeletedIdSet(key);
  if (current.has(id)) {
    current.delete(id);
    writeLocalJson(key, Array.from(current));
  }
}

function syncAllKardexLocalCaches(list: Array<Record<string, unknown>>): void {
  writeLocalJson(STORAGE_KEYS.KARDEX_V1, list);
  writeLocalJson(STORAGE_KEYS.KARDEX_V2, list);
  writeLocalJson(STORAGE_KEYS.KARDEX_SYNC_MOD1, list);
}

async function fetchKardexItemsMerged(): Promise<Array<Record<string, unknown>>> {
  const deletedSet = readDeletedIdSet(STORAGE_KEYS.DELETED_KARDEX, LEGACY_SEED_KARDEX_IDS);
  const byId = new Map<string, Record<string, unknown>>();

  const [snapKdx, snapInv] = await Promise.all([
    getDocs(collection(db, 'kardexItems')).catch(() => null),
    getDocs(collection(db, 'inventory')).catch(() => null)
  ]);

  if (snapKdx) {
    snapKdx.forEach((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      const docId = d.id;
      const innerId = String(data.id ?? docId).trim();
      if (!deletedSet.has(docId) && !deletedSet.has(innerId)) {
        byId.set(docId, { ...data, id: docId, _firestoreId: docId });
      }
    });
  }

  if (snapInv) {
    snapInv.forEach((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      const docId = d.id;
      const innerId = String(data.id ?? docId).trim();
      if (!deletedSet.has(docId) && !deletedSet.has(innerId) && !byId.has(docId)) {
        byId.set(docId, { ...data, id: docId, _firestoreId: docId });
      }
    });
  }

  if (!snapKdx && !snapInv) {
    const fallback = [
      ...readLocalArray(STORAGE_KEYS.KARDEX_V2),
      ...readLocalArray(STORAGE_KEYS.KARDEX_V1)
    ];
    for (const item of fallback) {
      const id = String(item.id ?? '').trim();
      if (id && !deletedSet.has(id) && !byId.has(id)) {
        byId.set(id, item);
      }
    }
  }

  const list = Array.from(byId.values());
  syncAllKardexLocalCaches(list);
  return list;
}

async function fetchCollectionWithCache(
  collectionName: 'suppliers' | 'personnel',
  cacheKey: string,
  deletedKey: string
): Promise<Array<Record<string, unknown>>> {
  const deletedSet = readDeletedIdSet(deletedKey);
  const byId = new Map<string, Record<string, unknown>>();

  const snap = await getDocs(collection(db, collectionName)).catch(() => null);
  if (snap) {
    snap.forEach((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      const docId = d.id;
      const innerId = String(data.id ?? docId).trim();
      if (!deletedSet.has(docId) && !deletedSet.has(innerId)) {
        byId.set(docId, { ...data, id: docId, _firestoreId: docId });
      }
    });
  } else {
    for (const item of readLocalArray(cacheKey)) {
      const id = String(item.id ?? '').trim();
      if (id && !deletedSet.has(id) && !byId.has(id)) {
        byId.set(id, item);
      }
    }
  }

  const list = Array.from(byId.values());
  writeLocalJson(cacheKey, list);
  return list;
}

async function fetchWorkOrdersForKardexTrace(): Promise<Array<Record<string, unknown>>> {
  const snap = await getDocs(collection(db, 'workOrders')).catch(() => null);
  if (snap) {
    const out: Array<Record<string, unknown>> = [];
    snap.forEach((d) => {
      out.push({ id: d.id, ...d.data() });
    });
    return out;
  }
  return readLocalArray(STORAGE_KEYS.WORK_ORDERS);
}

/**
 * Carga paralela tolerante de Kardex (`kardexItems` + `inventory`), Proveedores (`suppliers`)
 * y Capital Humano (`personnel`), respetando estrictamente la segregación de PII.
 */
export async function fetchResourcesWorkspaceBundle(
  sedesGlobalesFallback: Array<Record<string, unknown>> = []
): Promise<ResourcesWorkspaceBundle> {
  const [kardexRaw, suppliersRaw, staffRaw, zonesRes, workOrdersRaw, catalogsRes] =
    await Promise.all([
      fetchKardexItemsMerged(),
      fetchCollectionWithCache(
        'suppliers',
        STORAGE_KEYS.SUPPLIERS,
        STORAGE_KEYS.DELETED_SUPPLIERS
      ),
      fetchCollectionWithCache(
        'personnel',
        STORAGE_KEYS.PERSONNEL,
        STORAGE_KEYS.DELETED_PERSONNEL
      ),
      getZones().catch(() => []),
      fetchWorkOrdersForKardexTrace(),
      getMasterCatalogs().catch(() => null)
    ]);

  const zonesRaw =
    Array.isArray(zonesRes) && zonesRes.length > 0
      ? (zonesRes as Array<Record<string, unknown>>)
      : sedesGlobalesFallback;

  const catalogLists = (catalogsRes as { listas?: Record<string, string[]> } | null)?.listas;
  const rawKardexCats =
    catalogLists?.categoriasKardex ||
    (DEFAULT_CATALOGS as { categoriasKardex?: string[] }).categoriasKardex ||
    [];
  const rawSupplierSpecs =
    catalogLists?.rubrosProveedores ||
    (DEFAULT_CATALOGS as { rubrosProveedores?: string[] }).rubrosProveedores ||
    [];

  const kardexCategories = Array.from(
    new Set([...DEFAULT_KARDEX_CATEGORIES, ...rawKardexCats].map((s) => String(s || '').trim()).filter(Boolean))
  );
  const supplierSpecialties = Array.from(
    new Set([...DEFAULT_SUPPLIER_SPECIALTIES, ...rawSupplierSpecs].map((s) => String(s || '').trim()).filter(Boolean))
  );

  return {
    kardexRaw,
    suppliersRaw,
    staffRaw,
    zonesRaw,
    workOrdersRaw,
    localMovementLogs: readLocalArray(STORAGE_KEYS.KARDEX_LOGS),
    kardexCategories,
    supplierSpecialties
  };
}

function safeRoundMoneyUsd(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  try {
    return fromMinorUnits(Math.max(0, toMinorUnits(num)));
  } catch {
    return 0;
  }
}

/**
 * Crea o actualiza un ítem del Kardex sincronizando `kardexItems` e `inventory`
 * para mantener 100% compatibilidad con el consumo de repuestos en `MOD_4_OTS`.
 */
export async function saveKardexItemRecord(
  input: SaveKardexItemInput,
  currentItems: Array<Record<string, unknown>> = [],
  existingRawDoc?: Record<string, unknown> | null
): Promise<Record<string, unknown>> {
  const nombre = String(input.nombre || '').trim();
  if (!nombre) {
    throw new Error('El nombre o descripción del repuesto es obligatorio.');
  }

  const isEditing = Boolean(existingRawDoc?.id || input.id);
  const id = String(existingRawDoc?.id || input.id || generateEntityId('kdx')).trim();
  const nowIso = new Date().toISOString();

  const codigo = (
    String(input.codigo || existingRawDoc?.codigo || '').trim() ||
    generateNextKardexSku(currentItems)
  ).toUpperCase();

  const stockActual = Math.max(0, Number(input.stockActual) || 0);
  const stockMinimo = Math.max(0, Number(input.stockMinimo) || 0);
  const costoUnitarioUSD = safeRoundMoneyUsd(input.costoUnitarioUsd);

  const mergedDoc: Record<string, unknown> = {
    ...(existingRawDoc || {}),
    id,
    codigo,
    tipoRecurso: input.tipoRecurso || 'REPUESTO',
    nombre,
    categoria: String(input.categoria || '').trim() || DEFAULT_KARDEX_CATEGORIES[0],
    ubicacionAlmacen: String(input.ubicacionAlmacen || '').trim() || 'Almacén Principal',
    unidad: String(input.unidad || '').trim().toUpperCase() || 'UND',
    stockActual,
    stockMinimo,
    costoUnitarioUSD,
    proveedorId: String(input.proveedorId || '').trim(),
    proveedorNombre: String(input.proveedorNombre || '').trim() || 'Proveedor General',
    proveedorRif: String(input.proveedorRif || '').trim(),
    notas: String(input.notas || '').trim(),
    movimientos: Array.isArray(existingRawDoc?.movimientos)
      ? existingRawDoc!.movimientos
      : [],
    createdAt: isEditing ? String(existingRawDoc?.createdAt || nowIso) : nowIso,
    updatedAt: nowIso
  };

  await Promise.all([
    setDoc(doc(db, 'kardexItems', id), mergedDoc, { merge: true }),
    setDoc(doc(db, 'inventory', id), mergedDoc, { merge: true })
  ]);

  unmarkIdDeleted(STORAGE_KEYS.DELETED_KARDEX, id);
  const updatedList = [
    mergedDoc,
    ...currentItems.filter((item) => String(item.id || '') !== id)
  ];
  syncAllKardexLocalCaches(updatedList);

  return mergedDoc;
}

/**
 * Registra un movimiento de `ENTRADA`, `SALIDA` o `AJUSTE` sobre un SKU del Kardex,
 * validando stock no negativo y dejando huella trazable en `movimientos`.
 */
export async function applyKardexMovementRecord(
  item: EnrichedKardexItem,
  input: ApplyKardexMovementInput,
  currentItems: Array<Record<string, unknown>> = [],
  usuarioActivo?: ResourcesUserSessionLike | null
): Promise<Record<string, unknown>> {
  const motivo = String(input.motivo || '').trim();
  if (!motivo) {
    throw new Error('Indica el motivo o referencia técnica del movimiento.');
  }

  const adjustment = calculateStockAdjustment(
    item.stockActual,
    input.tipo,
    input.cantidad
  );
  if (!adjustment.valid) {
    throw new Error(adjustment.error || 'Movimiento de inventario inválido.');
  }

  const todayIso = hoyCaracasISO();
  const nowIso = new Date().toISOString();
  const effectiveQty =
    input.tipo === 'AJUSTE' ? Math.abs(adjustment.delta) : Math.abs(Number(input.cantidad));

  const valuation = computeSingleItemValuationCents(effectiveQty, item.costoUnitarioUsd);
  const responsable =
    String(usuarioActivo?.nombre || usuarioActivo?.email || 'Almacén IGC').trim();

  const newEntry: KardexMovementHistoryEntry = {
    id: generateEntityId('kmov'),
    fecha: todayIso,
    tipo: input.tipo,
    cantidad: effectiveQty,
    stockAnterior: item.stockActual,
    stockResultante: adjustment.nextStock,
    costoTotalUsd: valuation.totalUsd,
    motivo,
    referenciaOt: String(input.referenciaOt || '').trim(),
    responsable,
    origen: 'KARDEX'
  };

  const prevMovements = Array.isArray(item.rawDoc.movimientos)
    ? (item.rawDoc.movimientos as Array<Record<string, unknown>>)
    : [];
  const boundedMovements = [
    newEntry as unknown as Record<string, unknown>,
    ...prevMovements
  ].slice(0, MAX_EMBEDDED_MOVEMENTS);

  const updatedDoc: Record<string, unknown> = {
    ...item.rawDoc,
    id: item.id,
    stockActual: adjustment.nextStock,
    movimientos: boundedMovements,
    updatedAt: nowIso
  };

  await Promise.all([
    setDoc(doc(db, 'kardexItems', item.id), updatedDoc, { merge: true }),
    setDoc(doc(db, 'inventory', item.id), updatedDoc, { merge: true })
  ]);

  const updatedList = currentItems.map((raw) =>
    String(raw.id || '') === item.id ? updatedDoc : raw
  );
  syncAllKardexLocalCaches(updatedList);

  const localLogs = readLocalArray(STORAGE_KEYS.KARDEX_LOGS);
  const legacyCompatibleLog = {
    id: newEntry.id,
    fecha: todayIso,
    codigoRepuesto: item.codigo,
    nombreRepuesto: item.nombre,
    tipo: input.tipo,
    cantidad: effectiveQty,
    costoTotalUSD: valuation.totalUsd,
    stockAnterior: item.stockActual,
    stockResultante: adjustment.nextStock,
    referenciaOT: newEntry.referenciaOt,
    observacion: motivo,
    responsable
  };
  writeLocalJson(
    STORAGE_KEYS.KARDEX_LOGS,
    [legacyCompatibleLog, ...localLogs].slice(0, 200)
  );

  return updatedDoc;
}

export async function deleteKardexItemRecord(
  item: EnrichedKardexItem,
  motivo: string,
  currentItems: Array<Record<string, unknown>> = [],
  usuarioActivo?: ResourcesUserSessionLike | null
): Promise<void> {
  await Promise.all([
    deleteDoc(doc(db, 'kardexItems', item.id)),
    deleteDoc(doc(db, 'inventory', item.id))
  ]);

  markIdDeleted(STORAGE_KEYS.DELETED_KARDEX, item.id);
  const nextList = currentItems.filter((raw) => String(raw.id || '') !== item.id);
  syncAllKardexLocalCaches(nextList);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_8_RECURSOS · Almacén Kardex',
    tipoRegistro: 'Repuesto / Ítem Kardex',
    codigo: item.codigo,
    nombre: item.nombre,
    detalle: `Stock al eliminar: ${item.stockActual} ${item.unidad} · Valorización USD: ${item.valorizacionUsd.toFixed(
      2
    )} · Motivo: ${String(motivo || 'Depuración autorizada').trim()}`,
    usuario: usuarioActivo || null
  });
}

export async function saveSupplierRecord(
  input: SaveSupplierInput,
  currentSuppliers: Array<Record<string, unknown>> = [],
  existingRawDoc?: Record<string, unknown> | null
): Promise<Record<string, unknown>> {
  const razonSocial = String(input.razonSocial || '').trim().toUpperCase();
  const rif = String(input.rif || '').trim().toUpperCase();
  if (!razonSocial || !rif) {
    throw new Error('La Razón Social y el RIF Fiscal del proveedor son obligatorios.');
  }

  const isEditing = Boolean(existingRawDoc?.id || input.id);
  const id = String(existingRawDoc?.id || input.id || generateEntityId('prov')).trim();
  const nowIso = new Date().toISOString();

  const codigo = (
    String(input.codigo || existingRawDoc?.codigo || '').trim() ||
    generateNextSupplierCode(currentSuppliers)
  ).toUpperCase();

  const mergedDoc: Record<string, unknown> = {
    ...(existingRawDoc || {}),
    id,
    codigo,
    razonSocial,
    rif,
    especialidad: String(input.especialidad || '').trim() || DEFAULT_SUPPLIER_SPECIALTIES[0],
    atencionContacto: String(input.atencionContacto || '').trim(),
    telefono: String(input.telefono || '').trim(),
    email: String(input.email || '').trim().toLowerCase(),
    direccionFiscal: String(input.direccionFiscal || '').trim(),
    condicionPago: String(input.condicionPago || '').trim() || 'Contado',
    datosBancarios: String(input.datosBancarios || '').trim(),
    calificacion: String(input.calificacion || '').trim() || DEFAULT_SUPPLIER_RATINGS[0],
    activo: Boolean(input.isActive),
    estado: input.isActive ? 'ACTIVO' : 'INACTIVO',
    notas: String(input.notas || '').trim(),
    createdAt: isEditing ? String(existingRawDoc?.createdAt || nowIso) : nowIso,
    updatedAt: nowIso
  };

  await setDoc(doc(db, 'suppliers', id), mergedDoc, { merge: true });
  unmarkIdDeleted(STORAGE_KEYS.DELETED_SUPPLIERS, id);

  const nextList = [
    mergedDoc,
    ...currentSuppliers.filter((s) => String(s.id || '') !== id)
  ];
  writeLocalJson(STORAGE_KEYS.SUPPLIERS, nextList);

  return mergedDoc;
}

export async function deleteSupplierRecord(
  supplier: EnrichedSupplierRecord,
  motivo: string,
  currentSuppliers: Array<Record<string, unknown>> = [],
  usuarioActivo?: ResourcesUserSessionLike | null
): Promise<void> {
  await deleteDoc(doc(db, 'suppliers', supplier.id));

  markIdDeleted(STORAGE_KEYS.DELETED_SUPPLIERS, supplier.id);
  const nextList = currentSuppliers.filter((s) => String(s.id || '') !== supplier.id);
  writeLocalJson(STORAGE_KEYS.SUPPLIERS, nextList);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_8_RECURSOS · Directorio de Proveedores',
    tipoRegistro: 'Proveedor Homologado',
    codigo: supplier.codigo,
    nombre: supplier.razonSocial,
    detalle: `RIF: ${supplier.rif} · Especialidad: ${supplier.especialidad} · Motivo: ${String(
      motivo || 'Depuración autorizada'
    ).trim()}`,
    usuario: usuarioActivo || null
  });
}

export async function saveStaffRecord(
  input: SaveStaffInput,
  currentStaff: Array<Record<string, unknown>> = [],
  existingRawDoc?: Record<string, unknown> | null
): Promise<Record<string, unknown>> {
  const nombre = String(input.nombre || '').trim();
  const cedula = String(input.cedula || '').trim().toUpperCase();
  if (!nombre || !cedula) {
    throw new Error('El nombre completo y la cédula de identidad son obligatorios.');
  }

  const isEditing = Boolean(existingRawDoc?.id || input.id);
  const id = String(existingRawDoc?.id || input.id || generateEntityId('per')).trim();
  const nowIso = new Date().toISOString();

  const cleanSedeId = String(input.sedeId || '').trim();

  const mergedDoc: Record<string, unknown> = {
    ...(existingRawDoc || {}),
    id,
    nombre,
    cedula,
    cargo: String(input.cargo || '').trim() || 'Especialista Técnico',
    especialidad: String(input.especialidad || '').trim() || DEFAULT_SUPPLIER_SPECIALTIES[0],
    telefono: String(input.telefono || '').trim(),
    email: String(input.email || '').trim().toLowerCase(),
    direccion: String(input.direccion || '').trim(),
    sedeId: cleanSedeId,
    sedeAsignada: cleanSedeId || 'TODAS',
    sedeNombre: String(input.sedeNombre || '').trim() || 'Todas las sedes',
    activo: Boolean(input.isActive),
    estado: input.isActive ? 'Activo' : 'Inactivo',
    fechaIngreso: String(input.fechaIngreso || '').trim(),
    certificaciones: String(input.certificaciones || '').trim(),
    fechaVencimientoCertificacion: String(input.fechaVencimientoCertificacion || '').trim(),
    costoHoraUSD: safeRoundMoneyUsd(input.costoHoraUsd),
    tarifaVentaHoraUSD: safeRoundMoneyUsd(input.tarifaVentaHoraUsd),
    notas: String(input.notas || '').trim(),
    createdAt: isEditing ? String(existingRawDoc?.createdAt || nowIso) : nowIso,
    updatedAt: nowIso
  };

  await setDoc(doc(db, 'personnel', id), mergedDoc, { merge: true });
  unmarkIdDeleted(STORAGE_KEYS.DELETED_PERSONNEL, id);

  const nextList = [
    mergedDoc,
    ...currentStaff.filter((p) => String(p.id || '') !== id)
  ];
  writeLocalJson(STORAGE_KEYS.PERSONNEL, nextList);

  return mergedDoc;
}

export async function deleteStaffRecord(
  staffMember: EnrichedStaffRecord,
  motivo: string,
  currentStaff: Array<Record<string, unknown>> = [],
  usuarioActivo?: ResourcesUserSessionLike | null
): Promise<void> {
  await deleteDoc(doc(db, 'personnel', staffMember.id));

  markIdDeleted(STORAGE_KEYS.DELETED_PERSONNEL, staffMember.id);
  const nextList = currentStaff.filter((p) => String(p.id || '') !== staffMember.id);
  writeLocalJson(STORAGE_KEYS.PERSONNEL, nextList);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_8_RECURSOS · Capital Humano y RRHH',
    tipoRegistro: 'Ficha de Colaborador',
    codigo: staffMember.cedula || staffMember.id,
    nombre: staffMember.nombre,
    detalle: `Cargo: ${staffMember.cargo} · Especialidad: ${staffMember.especialidad} · Motivo: ${String(
      motivo || 'Depuración autorizada'
    ).trim()}`,
    usuario: usuarioActivo || null
  });
}
