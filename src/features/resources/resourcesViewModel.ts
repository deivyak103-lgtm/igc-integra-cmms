import { normalizeSedeReference } from '../../domain/cmms/cmmsCore';
import {
  fromMinorUnits,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type ResourcesTabKey = 'kardex' | 'proveedores' | 'rrhh';
export type ResourceEntityKind = 'kardex' | 'supplier' | 'staff';

export type ResourcesBadgeVariant =
  | 'neutral'
  | 'indigo'
  | 'sky'
  | 'success'
  | 'warning'
  | 'danger';

export type KardexStockStatusKey = 'AGOTADO' | 'CRITICO' | 'SALUDABLE';
export type KardexMovementType = 'ENTRADA' | 'SALIDA' | 'AJUSTE';
export type KardexResourceType = 'REPUESTO' | 'MATERIAL' | 'HERRAMIENTA';

export type CertificationStatusKey = 'SIN_CERTIFICACION' | 'VIGENTE' | 'POR_VENCER' | 'VENCIDA';

export interface StockStatusMeta {
  key: KardexStockStatusKey;
  label: string;
  shortLabel: string;
  badgeVariant: ResourcesBadgeVariant;
  sortRank: number;
}

export const STOCK_STATUS_META: Record<KardexStockStatusKey, StockStatusMeta> = {
  AGOTADO: {
    key: 'AGOTADO',
    label: 'Agotado (0)',
    shortLabel: 'Agotado',
    badgeVariant: 'danger',
    sortRank: 0
  },
  CRITICO: {
    key: 'CRITICO',
    label: 'Stock bajo',
    shortLabel: 'Stock bajo',
    badgeVariant: 'warning',
    sortRank: 1
  },
  SALUDABLE: {
    key: 'SALUDABLE',
    label: 'Saludable',
    shortLabel: 'Saludable',
    badgeVariant: 'success',
    sortRank: 2
  }
};

export const KARDEX_RESOURCE_TYPES: ReadonlyArray<{
  key: KardexResourceType;
  label: string;
}> = [
  { key: 'REPUESTO', label: 'Repuesto Técnico / Componente' },
  { key: 'MATERIAL', label: 'Material / Insumo / Consumible' },
  { key: 'HERRAMIENTA', label: 'Herramienta / Instrumento' }
];

export const DEFAULT_KARDEX_CATEGORIES: readonly string[] = [
  'Repuestos HVAC y Agua Helada',
  'Kits Gases Medicinales y Vacío NFPA 99',
  'Componentes Electromédicos',
  'Potencia Eléctrica y Automatización',
  'Insumos Obras Civiles y Pintura Epóxica',
  'Herramientas e Instrumentos de Diagnóstico',
  'Sellos Mecánicos, Rodamientos y Correas',
  'Filtros Absolutos HEPA / Prefiltros'
] as const;

export const DEFAULT_SUPPLIER_SPECIALTIES: readonly string[] = [
  'Climatización, Chillers y Gases Refrigerantes (HVAC)',
  'Gases Medicinales, Bombas de Vacío y Tomas NFPA 99',
  'Electromedicina, Sensores y Repuestos Biomédicos',
  'Materiales Eléctricos, Plantas de Emergencia y Tableros',
  'Acero Inoxidable, Corte Láser y Señalética Hospitalaria',
  'Pinturas Epóxicas, Pisos Conductivos y Obras Civiles',
  'Ferretería Industrial, Bombas Hidroneumáticas y Valvulería',
  'Laboratorio de Metrología y Calibración Certificada'
] as const;

export const DEFAULT_SUPPLIER_RATINGS: readonly string[] = [
  'A+ (Homologado NFPA 99)',
  'A (Proveedor Confiable)',
  'B (En Observación)',
  'C (Condicionado)'
] as const;

export const DEFAULT_KARDEX_UNITS: readonly string[] = [
  'UND',
  'KIT',
  'MTS',
  'KG',
  'LTS',
  'CAJA',
  'ROLLO',
  'PAR'
] as const;

const CEO_SAFEGUARD_EMAILS = new Set([
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
]);

const INACTIVE_USER_STATES = new Set(['RECHAZADO', 'INACTIVO', 'SUSPENDIDO']);

const RESOURCES_MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

export interface ResourcesUserSessionLike {
  uid?: string | null;
  email?: string | null;
  nombre?: string | null;
  rol?: string | null;
  estado?: string | null;
  aprobado?: boolean | null;
}

export interface KardexMovementHistoryEntry {
  id: string;
  fecha: string;
  tipo: KardexMovementType;
  cantidad: number;
  stockAnterior: number | null;
  stockResultante: number | null;
  costoTotalUsd: number;
  motivo: string;
  referenciaOt: string;
  responsable: string;
  origen: 'KARDEX' | 'OT';
}

export interface EnrichedKardexItem {
  id: string;
  codigo: string;
  tipoRecurso: KardexResourceType;
  tipoRecursoLabel: string;
  nombre: string;
  categoria: string;
  ubicacionAlmacen: string;
  unidad: string;
  stockActual: number;
  stockMinimo: number;
  stockStatus: KardexStockStatusKey;
  stockStatusLabel: string;
  stockBadgeVariant: ResourcesBadgeVariant;
  stockSortRank: number;
  costoUnitarioUsd: number;
  costoUnitarioCents: number;
  valorizacionUsd: number;
  valorizacionCents: number;
  proveedorId: string;
  proveedorNombre: string;
  proveedorRif: string;
  notas: string;
  movimientos: KardexMovementHistoryEntry[];
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface EnrichedSupplierRecord {
  id: string;
  codigo: string;
  razonSocial: string;
  rif: string;
  especialidad: string;
  atencionContacto: string;
  telefono: string;
  email: string;
  direccionFiscal: string;
  condicionPago: string;
  datosBancarios: string;
  calificacion: string;
  isActive: boolean;
  notas: string;
  linkedSkusCount: number;
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface EnrichedStaffRecord {
  id: string;
  nombre: string;
  cedula: string;
  cargo: string;
  especialidad: string;
  telefono: string;
  email: string;
  direccion: string;
  sedeId: string;
  sedeNombre: string;
  isActive: boolean;
  estadoLabel: string;
  fechaIngreso: string;
  certificaciones: string;
  fechaVencimientoCertificacion: string;
  certStatus: CertificationStatusKey;
  certStatusLabel: string;
  certDaysRemaining: number | null;
  certBadgeVariant: ResourcesBadgeVariant;
  costoHoraUsd: number;
  tarifaVentaHoraUsd: number;
  notas: string;
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface StockAdjustmentResult {
  valid: boolean;
  nextStock: number;
  delta: number;
  error?: string;
}

export interface KardexValuationSummary {
  totalValuationCents: number;
  totalValuationUsd: number;
  byItemIdCents: Record<string, number>;
  byItemIdUsd: Record<string, number>;
}

export interface KardexFilterCriteria {
  search?: string;
  category?: string;
  stockStatus?: 'ALL' | KardexStockStatusKey;
  lowOrOutOnly?: boolean;
}

export interface SupplierFilterCriteria {
  search?: string;
  category?: string;
  onlyActive?: boolean;
}

export interface StaffFilterCriteria {
  search?: string;
  status?: 'ALL' | 'ACTIVO' | 'INACTIVO';
  specialty?: string;
}

export interface ResourcesKpisSummary {
  totalSkus: number;
  lowOrOutStockCount: number;
  outOfStockCount: number;
  criticalStockCount: number;
  inventoryValueUsd: number;
  inventoryValueCents: number;
  activeSuppliersCount: number;
  totalSuppliersCount: number;
  activeStaffCount: number;
  totalStaffCount: number;
  expiringCertsCount: number;
}

function cleanText(value: unknown): string {
  return String(value ?? '').trim();
}

function stripDiacriticsUpper(value: unknown): string {
  return cleanText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function isApprovedActiveSession(
  user: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): { approved: boolean; isCeo: boolean; role: string } {
  const email = cleanText(user?.email).toLowerCase();
  const isCeoEmail = Boolean(email && CEO_SAFEGUARD_EMAILS.has(email));
  const estado = cleanText(user?.estado).toUpperCase();

  if (estado && INACTIVE_USER_STATES.has(estado)) {
    return { approved: false, isCeo: false, role: '' };
  }

  const role = cleanText(user?.rol).toUpperCase();
  const isCeo = Boolean(esCEO || isCeoEmail || role === 'CEO');

  if (isCeoEmail || esCEO) {
    return { approved: true, isCeo: true, role: role || 'CEO' };
  }

  if (!user || user.aprobado !== true) {
    return { approved: false, isCeo: false, role };
  }

  return { approved: true, isCeo, role };
}

function hasManagementWriteAuthority(
  usuarioActivo: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  const session = isApprovedActiveSession(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeo) return true;
  if (session.role === 'AUDITOR_CLIENTE') return false;
  return RESOURCES_MANAGEMENT_ROLES.has(session.role);
}

/**
 * Permisos RBAC alineados 100% con `firestore.rules` (líneas 953–975):
 * `kardexItems`, `suppliers` y `personnel` exigen `isManagementRole()`
 * (`CEO`, `DIRECTOR_OPERACIONES`, `COORDINADOR_SEDE`) para `create`, `update` y `delete`.
 */
export function canUserManageKardex(
  usuarioActivo: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  return hasManagementWriteAuthority(usuarioActivo, esCEO);
}

export function canUserManageSuppliers(
  usuarioActivo: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  return hasManagementWriteAuthority(usuarioActivo, esCEO);
}

export function canUserManageHr(
  usuarioActivo: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  return hasManagementWriteAuthority(usuarioActivo, esCEO);
}

export function canUserDeleteResource(
  usuarioActivo: ResourcesUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  return hasManagementWriteAuthority(usuarioActivo, esCEO);
}

/**
 * Fusiona la colección canónica `kardexItems` con documentos históricos de respaldo
 * solo-lectura de `inventory`, priorizando siempre el documento presente en `kardexItems`
 * por `id` y excluyendo semillas legacy descartadas (`rep-001`, `rep-002`, `rep-003`).
 */
export function mergeCanonicalKardexAndLegacyInventory(
  kardexDocs: ReadonlyArray<Record<string, unknown>> = [],
  legacyInventoryDocs: ReadonlyArray<Record<string, unknown>> = [],
  excludedIds: ReadonlySet<string> = new Set(['rep-001', 'rep-002', 'rep-003'])
): Array<Record<string, unknown>> {
  const byId = new Map<string, Record<string, unknown>>();
  const seenInnerIds = new Set<string>();

  for (const raw of kardexDocs) {
    if (!raw || typeof raw !== 'object') continue;
    const docId = String(raw._firestoreId ?? raw.id ?? '').trim();
    const innerId = String(raw.id ?? docId).trim();
    if (!docId || excludedIds.has(docId) || (innerId && excludedIds.has(innerId))) {
      continue;
    }
    byId.set(docId, { ...raw, id: docId, _firestoreId: docId });
    if (innerId) seenInnerIds.add(innerId);
  }

  for (const raw of legacyInventoryDocs) {
    if (!raw || typeof raw !== 'object') continue;
    const docId = String(raw._firestoreId ?? raw.id ?? '').trim();
    const innerId = String(raw.id ?? docId).trim();
    if (
      !docId ||
      excludedIds.has(docId) ||
      (innerId && excludedIds.has(innerId)) ||
      byId.has(docId) ||
      (innerId && (byId.has(innerId) || seenInnerIds.has(innerId)))
    ) {
      continue;
    }
    byId.set(docId, { ...raw, id: docId, _firestoreId: docId });
    if (innerId) seenInnerIds.add(innerId);
  }

  return Array.from(byId.values());
}

/**
 * Escala una cantidad no negativa a diezmilésimas enteras (`quantity * 10_000`) mediante
 * parsing decimal exacto en base 10 para evitar errores IEEE-754 en multiplicaciones de stock.
 */
function toSafeQuantity4d(rawQty: unknown): bigint {
  const num = Number(rawQty);
  if (!Number.isFinite(num) || num <= 0) return 0n;
  const fixed = num.toFixed(4);
  const [intPart, fracPart = '0000'] = fixed.split('.');
  const digits = `${intPart}${fracPart.padEnd(4, '0').slice(0, 4)}`;
  return BigInt(digits);
}

function safeMoneyToCents(rawAmount: unknown): number {
  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  try {
    return Math.max(0, toMinorUnits(num));
  } catch {
    return 0;
  }
}

export function computeSingleItemValuationCents(
  stockActual: unknown,
  costoUnitarioUsd: unknown
): { unitCents: number; totalCents: number; unitUsd: number; totalUsd: number } {
  const unitCents = safeMoneyToCents(costoUnitarioUsd);
  const qty4d = toSafeQuantity4d(stockActual);
  if (unitCents === 0 || qty4d === 0n) {
    return {
      unitCents,
      totalCents: 0,
      unitUsd: fromMinorUnits(unitCents),
      totalUsd: 0
    };
  }
  const totalBig = (BigInt(unitCents) * qty4d + 5_000n) / 10_000n;
  const totalCents = Number(totalBig);
  return {
    unitCents,
    totalCents,
    unitUsd: fromMinorUnits(unitCents),
    totalUsd: fromMinorUnits(totalCents)
  };
}

export function classifyStockStatus(
  item: {
    stockActual?: number | string | null;
    cantidad?: number | string | null;
    stockMinimo?: number | string | null;
  } | null | undefined
): KardexStockStatusKey {
  const stockRaw = Number(item?.stockActual ?? item?.cantidad ?? 0);
  const minRaw = Number(item?.stockMinimo ?? 0);
  const stock = Number.isFinite(stockRaw) ? stockRaw : 0;
  const stockMin = Number.isFinite(minRaw) ? Math.max(0, minRaw) : 0;

  if (stock <= 0) return 'AGOTADO';
  if (stock <= stockMin) return 'CRITICO';
  return 'SALUDABLE';
}

export function computeKardexValuationUsd(
  items: Array<Record<string, unknown> | null | undefined> = []
): KardexValuationSummary {
  let totalValuationCents = 0;
  const byItemIdCents: Record<string, number> = {};
  const byItemIdUsd: Record<string, number> = {};

  items.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const id = cleanText(item.id || item._firestoreId) || `idx_${index}`;
    const stock = item.stockActual ?? item.cantidad ?? 0;
    const unitCost = item.costoUnitarioUsd ?? item.costoUnitarioUSD ?? item.precioUnitarioUSD ?? 0;
    const { totalCents, totalUsd } = computeSingleItemValuationCents(stock, unitCost);
    totalValuationCents += totalCents;
    byItemIdCents[id] = totalCents;
    byItemIdUsd[id] = totalUsd;
  });

  return {
    totalValuationCents,
    totalValuationUsd: fromMinorUnits(totalValuationCents),
    byItemIdCents,
    byItemIdUsd
  };
}

export function calculateStockAdjustment(
  currentStock: number | string,
  movementType: KardexMovementType,
  quantity: number | string
): StockAdjustmentResult {
  const curRaw = Number(currentStock);
  const current = Number.isFinite(curRaw) ? Math.max(0, curRaw) : 0;
  const qty = Number(quantity);

  if (!Number.isFinite(qty)) {
    return {
      valid: false,
      nextStock: current,
      delta: 0,
      error: 'Ingresa una cantidad numérica válida.'
    };
  }

  const cur4d = Math.round(current * 10_000);
  const qty4d = Math.round(qty * 10_000);

  if (movementType === 'ENTRADA') {
    if (qty4d <= 0) {
      return {
        valid: false,
        nextStock: current,
        delta: 0,
        error: 'La cantidad de entrada debe ser mayor a cero.'
      };
    }
    const next4d = cur4d + qty4d;
    return {
      valid: true,
      nextStock: next4d / 10_000,
      delta: qty4d / 10_000
    };
  }

  if (movementType === 'SALIDA') {
    if (qty4d <= 0) {
      return {
        valid: false,
        nextStock: current,
        delta: 0,
        error: 'La cantidad de salida debe ser mayor a cero.'
      };
    }
    if (qty4d > cur4d) {
      return {
        valid: false,
        nextStock: current,
        delta: 0,
        error: `Stock insuficiente: intentas retirar ${qty} y solo hay ${current} disponibles.`
      };
    }
    const next4d = cur4d - qty4d;
    return {
      valid: true,
      nextStock: next4d / 10_000,
      delta: -(qty4d / 10_000)
    };
  }

  // AJUSTE directo de existencia física
  if (qty4d < 0) {
    return {
      valid: false,
      nextStock: current,
      delta: 0,
      error: 'El nuevo stock ajustado no puede ser negativo.'
    };
  }

  const delta4d = qty4d - cur4d;
  return {
    valid: true,
    nextStock: qty4d / 10_000,
    delta: delta4d / 10_000
  };
}

function normalizeResourceType(raw: unknown): KardexResourceType {
  const token = stripDiacriticsUpper(raw);
  if (token.includes('MATERIAL') || token.includes('INSUMO')) return 'MATERIAL';
  if (token.includes('HERRAMIENTA') || token.includes('INSTRUMENTO')) return 'HERRAMIENTA';
  return 'REPUESTO';
}

function parseISODatePrefix(raw: unknown): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(cleanText(raw));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
}

function diffDaysISO(fromISO: string, toISO: string): number | null {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromISO);
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toISO);
  if (!f || !t) return null;
  const fMs = Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]));
  const tMs = Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
  return Math.round((tMs - fMs) / 86_400_000);
}

export function evaluateCertificationStatus(
  certificaciones: unknown,
  fechaVencimientoISO: unknown,
  referenceDateISO: string = hoyCaracasISO()
): {
  status: CertificationStatusKey;
  label: string;
  daysRemaining: number | null;
  badgeVariant: ResourcesBadgeVariant;
} {
  const certText = cleanText(certificaciones);
  const expISO = parseISODatePrefix(fechaVencimientoISO);

  if (!certText && !expISO) {
    return {
      status: 'SIN_CERTIFICACION',
      label: 'Sin vencimiento reg.',
      daysRemaining: null,
      badgeVariant: 'neutral'
    };
  }

  if (!expISO) {
    return {
      status: 'VIGENTE',
      label: 'Certificado registrado',
      daysRemaining: null,
      badgeVariant: 'sky'
    };
  }

  const refISO = parseISODatePrefix(referenceDateISO) || hoyCaracasISO();
  const days = diffDaysISO(refISO, expISO);
  if (days === null) {
    return {
      status: 'VIGENTE',
      label: 'Certificado registrado',
      daysRemaining: null,
      badgeVariant: 'sky'
    };
  }

  if (days < 0) {
    return {
      status: 'VENCIDA',
      label: `Cert. vencida (${Math.abs(days)}d)`,
      daysRemaining: days,
      badgeVariant: 'danger'
    };
  }

  if (days <= 30) {
    return {
      status: 'POR_VENCER',
      label: `Vence en ${days}d`,
      daysRemaining: days,
      badgeVariant: 'warning'
    };
  }

  return {
    status: 'VIGENTE',
    label: 'Cert. vigente',
    daysRemaining: days,
    badgeVariant: 'success'
  };
}

export function enrichKardexItems(
  rawItems: Array<Record<string, unknown>> = [],
  rawSuppliers: Array<Record<string, unknown>> = [],
  localMovementLogs: Array<Record<string, unknown>> = [],
  workOrders: Array<Record<string, unknown>> = []
): EnrichedKardexItem[] {
  const supplierById = new Map<string, Record<string, unknown>>();
  for (const s of rawSuppliers) {
    if (!s || typeof s !== 'object') continue;
    const sid = cleanText(s.id || s._firestoreId);
    if (sid) supplierById.set(sid, s);
  }

  // Indexar consumos imputados desde Órdenes de Trabajo
  const otMovementsByItemId = new Map<string, KardexMovementHistoryEntry[]>();
  const otMovementsByCode = new Map<string, KardexMovementHistoryEntry[]>();

  for (const wo of workOrders) {
    if (!wo || typeof wo !== 'object') continue;
    const folio = cleanText(wo.folio || wo.codigo) || 'OT';
    const recursos = Array.isArray(wo.recursosCampo)
      ? (wo.recursosCampo as Array<Record<string, unknown>>)
      : [];
    recursos.forEach((rec, idx) => {
      if (!rec || typeof rec !== 'object') return;
      const itemId = cleanText(rec.kardexItemId);
      const code = cleanText(rec.codigoKardex).toUpperCase();
      if (!itemId && (!code || code === 'MANUAL')) return;

      const qty = Math.max(0, Number(rec.cantidad) || 0);
      if (qty <= 0) return;
      const totalCents = safeMoneyToCents(rec.costoTotalUSD);
      const entry: KardexMovementHistoryEntry = {
        id: cleanText(rec.id) || `ot_${folio}_${idx}`,
        fecha: parseISODatePrefix(rec.fecha || wo.updatedAt || wo.fechaCreacion) || '',
        tipo: 'SALIDA',
        cantidad: qty,
        stockAnterior: null,
        stockResultante: null,
        costoTotalUsd: fromMinorUnits(totalCents),
        motivo: `Consumo en Orden de Trabajo ${folio}`,
        referenciaOt: folio,
        responsable: cleanText(wo.tecnicoAsignado || wo.ejecutadoPor) || 'Operaciones OT',
        origen: 'OT'
      };

      if (itemId) {
        const list = otMovementsByItemId.get(itemId) || [];
        list.push(entry);
        otMovementsByItemId.set(itemId, list);
      }
      if (code && code !== 'MANUAL') {
        const list = otMovementsByCode.get(code) || [];
        list.push(entry);
        otMovementsByCode.set(code, list);
      }
    });
  }

  // Indexar bitácora local legacy si existe
  const localLogsByCode = new Map<string, KardexMovementHistoryEntry[]>();
  localMovementLogs.forEach((log, idx) => {
    if (!log || typeof log !== 'object') return;
    const code = cleanText(log.codigoRepuesto || log.codigo).toUpperCase();
    if (!code) return;
    const rawTipo = stripDiacriticsUpper(log.tipo);
    const tipo: KardexMovementType =
      rawTipo === 'ENTRADA' ? 'ENTRADA' : rawTipo === 'AJUSTE' ? 'AJUSTE' : 'SALIDA';
    const entry: KardexMovementHistoryEntry = {
      id: cleanText(log.id) || `klog_${idx}`,
      fecha: parseISODatePrefix(log.fecha) || '',
      tipo,
      cantidad: Math.max(0, Number(log.cantidad) || 0),
      stockAnterior:
        log.stockAnterior !== undefined && Number.isFinite(Number(log.stockAnterior))
          ? Number(log.stockAnterior)
          : null,
      stockResultante:
        log.stockResultante !== undefined && Number.isFinite(Number(log.stockResultante))
          ? Number(log.stockResultante)
          : null,
      costoTotalUsd: fromMinorUnits(safeMoneyToCents(log.costoTotalUSD)),
      motivo: cleanText(log.observacion || log.motivo) || `${tipo} de almacén`,
      referenciaOt: cleanText(log.referenciaOT),
      responsable: cleanText(log.responsable) || 'Almacén IGC',
      origen: 'KARDEX'
    };
    const arr = localLogsByCode.get(code) || [];
    arr.push(entry);
    localLogsByCode.set(code, arr);
  });

  const enriched: EnrichedKardexItem[] = [];

  rawItems.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const id = cleanText(raw.id || raw._firestoreId) || `kdx_${idx + 1}`;
    const codigo = (cleanText(raw.codigo || raw.sku || raw.code) || `KDX-${String(idx + 1).padStart(3, '0')}`).toUpperCase();
    const tipoRecurso = normalizeResourceType(raw.tipoRecurso);
    const tipoMeta = KARDEX_RESOURCE_TYPES.find((t) => t.key === tipoRecurso)!;
    const nombre = cleanText(raw.nombre || raw.descripcion) || 'Repuesto sin nombre';
    const categoria = cleanText(raw.categoria) || DEFAULT_KARDEX_CATEGORIES[0];
    const ubicacionAlmacen = cleanText(raw.ubicacionAlmacen || raw.ubicacion) || 'Almacén Principal';
    const unidad = cleanText(raw.unidad) || 'UND';

    const stockRaw = Number(raw.stockActual ?? raw.cantidad ?? 0);
    const stockActual = Number.isFinite(stockRaw) ? Math.max(0, stockRaw) : 0;
    const minRaw = Number(raw.stockMinimo ?? 0);
    const stockMinimo = Number.isFinite(minRaw) ? Math.max(0, minRaw) : 0;

    const stockStatus = classifyStockStatus({ stockActual, stockMinimo });
    const statusMeta = STOCK_STATUS_META[stockStatus];

    const valuation = computeSingleItemValuationCents(
      stockActual,
      raw.costoUnitarioUSD ?? raw.precioUnitarioUSD ?? 0
    );

    const proveedorId = cleanText(raw.proveedorId);
    const linkedSupplier = proveedorId ? supplierById.get(proveedorId) : undefined;
    const proveedorNombre =
      cleanText(linkedSupplier?.razonSocial || raw.proveedorNombre) || 'Sin proveedor asignado';
    const proveedorRif = cleanText(linkedSupplier?.rif || raw.proveedorRif);

    const docMovementsRaw = Array.isArray(raw.movimientos)
      ? (raw.movimientos as Array<Record<string, unknown>>)
      : [];

    const seenMovIds = new Set<string>();
    const movimientos: KardexMovementHistoryEntry[] = [];

    docMovementsRaw.forEach((m, mIdx) => {
      if (!m || typeof m !== 'object') return;
      const mid = cleanText(m.id) || `docm_${id}_${mIdx}`;
      if (seenMovIds.has(mid)) return;
      seenMovIds.add(mid);
      const rawTipo = stripDiacriticsUpper(m.tipo);
      const tipo: KardexMovementType =
        rawTipo === 'ENTRADA' ? 'ENTRADA' : rawTipo === 'AJUSTE' ? 'AJUSTE' : 'SALIDA';
      movimientos.push({
        id: mid,
        fecha: parseISODatePrefix(m.fecha) || cleanText(m.fecha),
        tipo,
        cantidad: Math.max(0, Number(m.cantidad) || 0),
        stockAnterior:
          m.stockAnterior !== undefined && m.stockAnterior !== null && Number.isFinite(Number(m.stockAnterior))
            ? Number(m.stockAnterior)
            : null,
        stockResultante:
          m.stockResultante !== undefined && m.stockResultante !== null && Number.isFinite(Number(m.stockResultante))
            ? Number(m.stockResultante)
            : null,
        costoTotalUsd: fromMinorUnits(safeMoneyToCents(m.costoTotalUsd ?? m.costoTotalUSD)),
        motivo: cleanText(m.motivo || m.observacion) || `${tipo} de almacén`,
        referenciaOt: cleanText(m.referenciaOt || m.referenciaOT),
        responsable: cleanText(m.responsable) || 'Almacén IGC',
        origen: 'KARDEX'
      });
    });

    for (const extra of [
      ...(localLogsByCode.get(codigo) || []),
      ...(otMovementsByItemId.get(id) || []),
      ...(otMovementsByCode.get(codigo) || [])
    ]) {
      if (seenMovIds.has(extra.id)) continue;
      seenMovIds.add(extra.id);
      movimientos.push(extra);
    }

    movimientos.sort((a, b) => b.fecha.localeCompare(a.fecha));

    enriched.push({
      id,
      codigo,
      tipoRecurso,
      tipoRecursoLabel: tipoMeta.label,
      nombre,
      categoria,
      ubicacionAlmacen,
      unidad,
      stockActual,
      stockMinimo,
      stockStatus,
      stockStatusLabel: statusMeta.label,
      stockBadgeVariant: statusMeta.badgeVariant,
      stockSortRank: statusMeta.sortRank,
      costoUnitarioUsd: valuation.unitUsd,
      costoUnitarioCents: valuation.unitCents,
      valorizacionUsd: valuation.totalUsd,
      valorizacionCents: valuation.totalCents,
      proveedorId,
      proveedorNombre,
      proveedorRif,
      notas: cleanText(raw.notas),
      movimientos,
      updatedAt: cleanText(raw.updatedAt || raw.createdAt),
      rawDoc: raw
    });
  });

  return enriched.sort((a, b) => {
    if (a.stockSortRank !== b.stockSortRank) return a.stockSortRank - b.stockSortRank;
    return a.codigo.localeCompare(b.codigo);
  });
}

export function enrichSuppliers(
  rawSuppliers: Array<Record<string, unknown>> = [],
  kardexItems: EnrichedKardexItem[] = []
): EnrichedSupplierRecord[] {
  const skusCountBySupplierId = new Map<string, number>();
  for (const item of kardexItems) {
    if (!item.proveedorId) continue;
    skusCountBySupplierId.set(
      item.proveedorId,
      (skusCountBySupplierId.get(item.proveedorId) || 0) + 1
    );
  }

  const enriched: EnrichedSupplierRecord[] = [];
  rawSuppliers.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const id = cleanText(raw.id || raw._firestoreId) || `prov_${idx + 1}`;
    const codigo = (cleanText(raw.codigo) || `PROV-${String(idx + 1).padStart(3, '0')}`).toUpperCase();
    const razonSocial = cleanText(raw.razonSocial || raw.nombre) || 'Proveedor sin razón social';
    const rif = cleanText(raw.rif).toUpperCase() || 'S/RIF';
    const estadoToken = stripDiacriticsUpper(raw.estado);
    const isActive =
      raw.activo !== false &&
      estadoToken !== 'INACTIVO' &&
      estadoToken !== 'SUSPENDIDO';

    enriched.push({
      id,
      codigo,
      razonSocial,
      rif,
      especialidad: cleanText(raw.especialidad || raw.categoria) || DEFAULT_SUPPLIER_SPECIALTIES[0],
      atencionContacto: cleanText(raw.atencionContacto || raw.contacto) || 'Gerencia Comercial',
      telefono: cleanText(raw.telefono),
      email: cleanText(raw.email).toLowerCase(),
      direccionFiscal: cleanText(raw.direccionFiscal || raw.direccion),
      condicionPago: cleanText(raw.condicionPago) || 'Contado',
      datosBancarios: cleanText(raw.datosBancarios),
      calificacion: cleanText(raw.calificacion) || DEFAULT_SUPPLIER_RATINGS[0],
      isActive,
      notas: cleanText(raw.notas),
      linkedSkusCount: skusCountBySupplierId.get(id) || 0,
      updatedAt: cleanText(raw.updatedAt || raw.createdAt),
      rawDoc: raw
    });
  });

  return enriched.sort((a, b) => a.razonSocial.localeCompare(b.razonSocial, 'es'));
}

export function enrichStaffRecords(
  rawStaff: Array<Record<string, unknown>> = [],
  zones: Array<Record<string, unknown>> = [],
  referenceDateISO: string = hoyCaracasISO()
): EnrichedStaffRecord[] {
  const zonesMap = new Map<string, Record<string, unknown>>();
  for (const z of zones) {
    if (!z || typeof z !== 'object') continue;
    const zid = cleanText(z.id || z._firestoreId);
    if (!zid) continue;
    zonesMap.set(zid, {
      ...z,
      nombre: cleanText(z.nombre || z.sede || z.cliente || z.name) || zid
    });
  }

  const enriched: EnrichedStaffRecord[] = [];
  rawStaff.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const id = cleanText(raw.id || raw._firestoreId || raw.uid) || `per_${idx + 1}`;
    const nombre = cleanText(raw.nombre) || 'Colaborador sin nombre';
    const estadoRaw = stripDiacriticsUpper(raw.estado);
    const isActive =
      raw.activo !== false &&
      estadoRaw !== 'INACTIVO' &&
      estadoRaw !== 'SUSPENDIDO' &&
      estadoRaw !== 'RETIRADO';

    const rawSedeToken = cleanText(raw.sedeId || raw.sedeAsignada);
    let sedeId = '';
    let sedeNombre = 'Todas las sedes';
    if (rawSedeToken && rawSedeToken.toUpperCase() !== 'TODAS') {
      const ref = normalizeSedeReference({ sedeId: rawSedeToken, sedeNombre: raw.sedeNombre }, zonesMap);
      sedeId = ref.sedeId ?? rawSedeToken;
      sedeNombre = ref.sedeNombre || rawSedeToken;
    }

    const certString = Array.isArray(raw.certificaciones)
      ? raw.certificaciones.map((c) => cleanText(c)).filter(Boolean).join(', ')
      : cleanText(raw.certificaciones);
    const fechaVencCert = parseISODatePrefix(
      raw.fechaVencimientoCertificacion || raw.vencimientoCertificacion
    );
    const certEval = evaluateCertificationStatus(certString, fechaVencCert, referenceDateISO);

    const costoCents = safeMoneyToCents(raw.costoHoraUSD);
    const tarifaCents = safeMoneyToCents(raw.tarifaVentaHoraUSD);

    enriched.push({
      id,
      nombre,
      cedula: cleanText(raw.cedula).toUpperCase(),
      cargo: cleanText(raw.cargo) || 'Especialista Técnico',
      especialidad: cleanText(raw.especialidad) || DEFAULT_SUPPLIER_SPECIALTIES[0],
      telefono: cleanText(raw.telefono),
      email: cleanText(raw.email).toLowerCase(),
      direccion: cleanText(raw.direccion),
      sedeId,
      sedeNombre,
      isActive,
      estadoLabel: isActive ? 'Activo' : 'Inactivo',
      fechaIngreso: parseISODatePrefix(raw.fechaIngreso),
      certificaciones: certString,
      fechaVencimientoCertificacion: fechaVencCert,
      certStatus: certEval.status,
      certStatusLabel: certEval.label,
      certDaysRemaining: certEval.daysRemaining,
      certBadgeVariant: certEval.badgeVariant,
      costoHoraUsd: fromMinorUnits(costoCents),
      tarifaVentaHoraUsd: fromMinorUnits(tarifaCents),
      notas: cleanText(raw.notas),
      updatedAt: cleanText(raw.updatedAt || raw.createdAt),
      rawDoc: raw
    });
  });

  return enriched.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function filterKardexItems(
  items: EnrichedKardexItem[] = [],
  filters: KardexFilterCriteria = {}
): EnrichedKardexItem[] {
  const searchToken = stripDiacriticsUpper(filters.search);
  const category = cleanText(filters.category);
  const stockStatus = filters.stockStatus || 'ALL';
  const lowOrOutOnly = Boolean(filters.lowOrOutOnly);

  return items.filter((item) => {
    if (lowOrOutOnly && item.stockStatus === 'SALUDABLE') {
      return false;
    }
    if (stockStatus !== 'ALL' && item.stockStatus !== stockStatus) {
      return false;
    }
    if (category && category !== 'ALL' && item.categoria !== category) {
      return false;
    }
    if (searchToken) {
      const haystack = stripDiacriticsUpper(
        `${item.codigo} ${item.nombre} ${item.categoria} ${item.ubicacionAlmacen} ${item.proveedorNombre} ${item.tipoRecurso}`
      );
      if (!haystack.includes(searchToken)) return false;
    }
    return true;
  });
}

export function filterSuppliers(
  suppliers: EnrichedSupplierRecord[] = [],
  filters: SupplierFilterCriteria = {}
): EnrichedSupplierRecord[] {
  const searchToken = stripDiacriticsUpper(filters.search);
  const category = cleanText(filters.category);
  const onlyActive = Boolean(filters.onlyActive);

  return suppliers.filter((sup) => {
    if (onlyActive && !sup.isActive) return false;
    if (category && category !== 'ALL' && sup.especialidad !== category) return false;
    if (searchToken) {
      const haystack = stripDiacriticsUpper(
        `${sup.codigo} ${sup.razonSocial} ${sup.rif} ${sup.atencionContacto} ${sup.email} ${sup.especialidad}`
      );
      if (!haystack.includes(searchToken)) return false;
    }
    return true;
  });
}

export function filterStaffRecords(
  staff: EnrichedStaffRecord[] = [],
  filters: StaffFilterCriteria = {}
): EnrichedStaffRecord[] {
  const searchToken = stripDiacriticsUpper(filters.search);
  const status = filters.status || 'ALL';
  const specialty = cleanText(filters.specialty);

  return staff.filter((member) => {
    if (status === 'ACTIVO' && !member.isActive) return false;
    if (status === 'INACTIVO' && member.isActive) return false;
    if (specialty && specialty !== 'ALL' && member.especialidad !== specialty) return false;
    if (searchToken) {
      const haystack = stripDiacriticsUpper(
        `${member.nombre} ${member.cargo} ${member.especialidad} ${member.cedula} ${member.telefono} ${member.sedeNombre}`
      );
      if (!haystack.includes(searchToken)) return false;
    }
    return true;
  });
}

export function computeResourcesKpis(
  kardexItems: EnrichedKardexItem[] = [],
  suppliers: EnrichedSupplierRecord[] = [],
  staff: EnrichedStaffRecord[] = []
): ResourcesKpisSummary {
  let outOfStockCount = 0;
  let criticalStockCount = 0;
  let inventoryValueCents = 0;

  for (const item of kardexItems) {
    inventoryValueCents += item.valorizacionCents;
    if (item.stockStatus === 'AGOTADO') outOfStockCount += 1;
    if (item.stockStatus === 'CRITICO') criticalStockCount += 1;
  }

  const activeSuppliersCount = suppliers.filter((s) => s.isActive).length;
  const activeStaffCount = staff.filter((m) => m.isActive).length;
  const expiringCertsCount = staff.filter(
    (m) => m.isActive && (m.certStatus === 'VENCIDA' || m.certStatus === 'POR_VENCER')
  ).length;

  return {
    totalSkus: kardexItems.length,
    lowOrOutStockCount: outOfStockCount + criticalStockCount,
    outOfStockCount,
    criticalStockCount,
    inventoryValueUsd: fromMinorUnits(inventoryValueCents),
    inventoryValueCents,
    activeSuppliersCount,
    totalSuppliersCount: suppliers.length,
    activeStaffCount,
    totalStaffCount: staff.length,
    expiringCertsCount
  };
}

export function generateNextKardexSku(
  items: Array<Record<string, unknown> | EnrichedKardexItem> = []
): string {
  let maxNum = 0;
  for (const it of items) {
    const code = cleanText((it as Record<string, unknown>)?.codigo);
    const match = /^KDX-(\d+)$/i.exec(code);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `KDX-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextSupplierCode(
  suppliers: Array<Record<string, unknown> | EnrichedSupplierRecord> = []
): string {
  let maxNum = 0;
  for (const sup of suppliers) {
    const code = cleanText((sup as Record<string, unknown>)?.codigo);
    const match = /^PROV-(\d+)$/i.exec(code);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `PROV-${String(maxNum + 1).padStart(3, '0')}`;
}

export function buildResourcesExportSheets(
  kardexItems: EnrichedKardexItem[] = [],
  suppliers: EnrichedSupplierRecord[] = [],
  staff: EnrichedStaffRecord[] = [],
  options: { includeSensitiveHr?: boolean } = {}
): ExcelSheetDefinition[] {
  const includeSensitiveHr = Boolean(options.includeSensitiveHr);

  const kardexRows = kardexItems.map((item) => ({
    codigo: item.codigo,
    tipo: item.tipoRecurso,
    nombre: item.nombre,
    categoria: item.categoria,
    ubicacion: item.ubicacionAlmacen,
    unidad: item.unidad,
    stockActual: item.stockActual,
    stockMinimo: item.stockMinimo,
    estadoStock: item.stockStatusLabel,
    costoUnitarioUsd: item.costoUnitarioUsd,
    valorizacionUsd: item.valorizacionUsd,
    proveedor: item.proveedorNombre
  }));

  const supplierRows = suppliers.map((sup) => ({
    codigo: sup.codigo,
    razonSocial: sup.razonSocial,
    rif: sup.rif,
    especialidad: sup.especialidad,
    contacto: sup.atencionContacto,
    telefono: sup.telefono,
    email: sup.email,
    condicionPago: sup.condicionPago,
    calificacion: sup.calificacion,
    estado: sup.isActive ? 'Activo' : 'Inactivo',
    skusAsociados: sup.linkedSkusCount
  }));

  const staffColumns = [
    { header: 'Colaborador', key: 'nombre', width: 28 },
    ...(includeSensitiveHr ? [{ header: 'Cédula / ID', key: 'cedula', width: 16 }] : []),
    { header: 'Cargo', key: 'cargo', width: 24 },
    { header: 'Especialidad', key: 'especialidad', width: 32 },
    { header: 'Teléfono', key: 'telefono', width: 18 },
    { header: 'Correo', key: 'email', width: 26 },
    { header: 'Sede Asignada', key: 'sede', width: 24 },
    { header: 'Certificaciones', key: 'certificaciones', width: 26 },
    { header: 'Estado Cert.', key: 'estadoCert', width: 18 },
    ...(includeSensitiveHr
      ? [
          { header: 'Costo HH USD', key: 'costoHoraUsd', width: 15, numFmt: '$#,##0.00' },
          { header: 'Tarifa HH USD', key: 'tarifaVentaHoraUsd', width: 15, numFmt: '$#,##0.00' }
        ]
      : []),
    { header: 'Estado', key: 'estado', width: 12 }
  ];

  const staffRows = staff.map((member) => {
    const base: Record<string, unknown> = {
      nombre: member.nombre,
      cargo: member.cargo,
      especialidad: member.especialidad,
      telefono: member.telefono,
      email: member.email,
      sede: member.sedeNombre,
      certificaciones: member.certificaciones || 'N/R',
      estadoCert: member.certStatusLabel,
      estado: member.estadoLabel
    };
    if (includeSensitiveHr) {
      base.cedula = member.cedula;
      base.costoHoraUsd = member.costoHoraUsd;
      base.tarifaVentaHoraUsd = member.tarifaVentaHoraUsd;
    }
    return base;
  });

  return [
    {
      name: 'Kardex e Inventario',
      columns: [
        { header: 'SKU / Código', key: 'codigo', width: 15 },
        { header: 'Tipo', key: 'tipo', width: 14 },
        { header: 'Repuesto / Material', key: 'nombre', width: 34 },
        { header: 'Categoría', key: 'categoria', width: 30 },
        { header: 'Ubicación', key: 'ubicacion', width: 18 },
        { header: 'Unidad', key: 'unidad', width: 10 },
        { header: 'Existencia', key: 'stockActual', width: 12, numFmt: '#,##0.##' },
        { header: 'Mínimo', key: 'stockMinimo', width: 12, numFmt: '#,##0.##' },
        { header: 'Semáforo', key: 'estadoStock', width: 16 },
        { header: 'Costo Unit. USD', key: 'costoUnitarioUsd', width: 16, numFmt: '$#,##0.00' },
        { header: 'Valorización USD', key: 'valorizacionUsd', width: 18, numFmt: '$#,##0.00' },
        { header: 'Proveedor', key: 'proveedor', width: 28 }
      ],
      rows: kardexRows
    },
    {
      name: 'Proveedores',
      columns: [
        { header: 'Código', key: 'codigo', width: 14 },
        { header: 'Razón Social', key: 'razonSocial', width: 34 },
        { header: 'RIF Fiscal', key: 'rif', width: 16 },
        { header: 'Especialidad', key: 'especialidad', width: 34 },
        { header: 'Contacto', key: 'contacto', width: 22 },
        { header: 'Teléfono', key: 'telefono', width: 18 },
        { header: 'Correo', key: 'email', width: 26 },
        { header: 'Condición Pago', key: 'condicionPago', width: 24 },
        { header: 'Calificación', key: 'calificacion', width: 24 },
        { header: 'Estado', key: 'estado', width: 12 },
        { header: 'SKUs Kardex', key: 'skusAsociados', width: 14, numFmt: '#,##0' }
      ],
      rows: supplierRows
    },
    {
      name: 'Personal y RRHH',
      columns: staffColumns,
      rows: staffRows
    }
  ];
}
