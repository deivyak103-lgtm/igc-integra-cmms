import {
  calcPctOfCents,
  fromMinorUnits,
  normalizeTimestampSortKey,
  parseOptionalMoney,
  toMinorUnits,
  toRate4d,
  toVesCents
} from '../../domain/finance/treasuryMath.js';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';
import type { BadgeVariant } from '../../shared/ui';

export type BudgetWorkspaceMode = 'COMERCIAL' | 'FISCAL';

export type BudgetOriginKey = 'SERVICIOS_APU' | 'VENTA_EQUIPOS' | 'HISTORICO';

export type CanonicalBudgetState =
  | 'EMITIDO'
  | 'APROBADO'
  | 'EN_EJECUCION'
  | 'EJECUTADO'
  | 'FACTURADO'
  | 'COBRADO_TOTAL'
  | 'RECHAZADO'
  | 'ANULADO';

export type ExtendedBudgetState =
  | CanonicalBudgetState
  | 'BORRADOR'
  | 'ENVIADO'
  | 'COBRADO_PARCIAL';

export type SeniatDocType = 'FACTURA' | 'NOTA_CREDITO' | 'NOTA_DEBITO';

export type BudgetCostSource = 'REAL' | 'ESTIMADO' | 'HISTORICO' | 'SIN_COSTOS';

export interface SeniatInvoiceRecord {
  id: string;
  tipoDocumento?: SeniatDocType | string;
  presupuestoId?: string;
  presupuestoCodigo?: string;
  clienteNombre?: string;
  clienteRif?: string;
  fechaEmision: string;
  numeroFactura: string;
  numeroControl: string;
  facturaAfectada?: string;
  tasaBcv: number;
  montoExentoUsd?: number;
  baseImponibleUsd: number;
  ivaUsd: number;
  retencionIvaPct?: number;
  retencionIvaUsd?: number;
  comprobanteRetIva?: string;
  fechaRetIva?: string;
  retencionIslrPct?: number;
  sustraendoIslrUsd?: number;
  retencionIslrUsd?: number;
  comprobanteRetIslr?: string;
  fechaRetIslr?: string;
  baseIgtfUsd?: number;
  igtfUsd?: number;
  totalFacturadoUsd: number;
  netoACobrarUsd: number;
  totalFacturadoBs: number;
  observaciones?: string;
  anulada?: boolean;
  registradoPor?: string;
  createdAt?: string;
}

export interface LinkedTreasuryMovement {
  id: string;
  tipo: 'INGRESO' | 'EGRESO' | 'SALDO_INICIAL' | 'TRANSFERENCIA' | string;
  fecha: string;
  cuentaId: string;
  moneda: 'USD' | 'BS' | string;
  montoOriginal: number;
  tasaBcvAplicada?: number;
  equivalenteUsd: number;
  categoria?: string;
  concepto: string;
  referencia?: string;
  presupuestoId?: string;
  presupuestoCodigo?: string;
  tipoPago?: string;
  anulado?: boolean;
  motivoAnulacion?: string;
  createdAt?: string;
  createdAtServer?: unknown;
}

export interface EnrichedMasterBudget {
  id: string;
  legacySourceId?: string;
  legacySourceCollection?: string;
  origen?: string;
  codigo: string;
  fechaEmision: string;
  clienteNombre: string;
  clienteRif?: string;
  titulo: string;
  descripcion?: string;
  observaciones?: string;
  subtotalUsd: number;
  aplicaIva?: boolean;
  ivaUsd: number;
  totalUsd: number;
  estado: string;
  esHistorico?: boolean;
  sinDesgloseHistorico?: boolean;
  cobradoPrevioUsd?: number;
  costoHistoricoEstimadoUsd?: number;
  facturasSeniat?: SeniatInvoiceRecord[];
  soloLecturaLegacy?: boolean;
  abonosVinculados?: LinkedTreasuryMovement[];
  egresosVinculados?: LinkedTreasuryMovement[];
  cobradoTesoreriaUsd: number;
  cobradoTotalUsd: number;
  totalNotasCreditoUsd?: number;
  totalRetencionesIvaUsd: number;
  totalRetencionesIslrUsd: number;
  totalRetencionesUsd: number;
  saldoPendienteUsd: number;
  sobrepagoUsd: number;
  egresosTesoreriaUsd: number;
  costoEstimadoBaseUsd: number;
  costoTotalImputadoUsd: number;
  origenCosto: BudgetCostSource | string;
  baseIngresoSinIvaUsd: number;
  utilidadNetaUsd: number | null;
  margenRealPct: number | null;
  flujoCajaProyectoUsd: number;
  totalFacturadoSeniatUsd: number;
  avanceCobroPct: number;
  usuarioEmail?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BudgetFilterCriteria {
  origin?: 'ALL' | BudgetOriginKey;
  state?: 'ALL' | string;
  onlyWithBalance?: boolean;
  onlyWithInvoices?: boolean;
  search?: string;
}

export interface BudgetsPortfolioKpis {
  activeCount: number;
  totalPortfolioUsd: number;
  totalBaseSinIvaUsd: number;
  totalCollectedPlusRetUsd: number;
  globalCollectionPct: number;
  totalPendingUsd: number;
  pendingCount: number;
  totalUtilityUsd: number;
  measuredUtilityCount: number;
  weightedMarginPct: number | null;
  totalFacturadoSeniatUsd: number;
  totalInvoicesCount: number;
  totalRetencionesIvaUsd: number;
  totalRetencionesIslrUsd: number;
  totalRetencionesUsd: number;
  approvedPendingInvoiceCount: number;
}

export interface SeniatInvoicePreviewInput {
  tipoDocumento?: SeniatDocType | string;
  baseImponibleUsd?: string | number | null;
  montoExentoUsd?: string | number | null;
  ivaUsd?: string | number | null;
  retencionIvaPct?: string | number | null;
  retencionIslrPct?: string | number | null;
  sustraendoIslrUsd?: string | number | null;
  baseIgtfUsd?: string | number | null;
  igtfUsd?: string | number | null;
  tasaBcv?: string | number | null;
}

export interface SeniatInvoicePreviewResult {
  validBaseOrExempt: boolean;
  validRate: boolean;
  baseUsd: number;
  exentoUsd: number;
  defaultIva16Usd: number;
  ivaUsd: number;
  retencionIvaUsd: number;
  retencionIslrUsd: number;
  totalRetencionesUsd: number;
  defaultIgtf3Usd: number;
  igtfUsd: number;
  totalFacturadoUsd: number;
  totalFacturadoBs: number | null;
  netoACobrarUsd: number;
}

export const CANONICAL_BUDGET_STATES: readonly CanonicalBudgetState[] = [
  'EMITIDO',
  'APROBADO',
  'EN_EJECUCION',
  'EJECUTADO',
  'FACTURADO',
  'COBRADO_TOTAL',
  'RECHAZADO',
  'ANULADO'
] as const;

export const BUDGET_STATE_META: Record<
  ExtendedBudgetState,
  { label: string; variant: BadgeVariant }
> = {
  BORRADOR: { label: 'Borrador', variant: 'neutral' },
  EMITIDO: { label: 'Emitido', variant: 'neutral' },
  ENVIADO: { label: 'Enviado', variant: 'neutral' },
  APROBADO: { label: 'Aprobado', variant: 'sky' },
  EN_EJECUCION: { label: 'En ejecución', variant: 'warning' },
  EJECUTADO: { label: 'Ejecutado', variant: 'indigo' },
  FACTURADO: { label: 'Facturado', variant: 'indigo' },
  COBRADO_PARCIAL: { label: 'Cobrado parcial', variant: 'sky' },
  COBRADO_TOTAL: { label: 'Cobrado total', variant: 'success' },
  RECHAZADO: { label: 'Rechazado', variant: 'danger' },
  ANULADO: { label: 'Anulado', variant: 'neutral' }
};

export const BUDGET_ORIGIN_META: Record<
  BudgetOriginKey,
  { label: string; shortLabel: string; variant: BadgeVariant }
> = {
  SERVICIOS_APU: {
    label: 'Servicios / APU',
    shortLabel: 'Servicios APU',
    variant: 'indigo'
  },
  VENTA_EQUIPOS: {
    label: 'Venta de Equipos',
    shortLabel: 'Venta Equipos',
    variant: 'success'
  },
  HISTORICO: {
    label: 'Registro Histórico',
    shortLabel: 'Histórico',
    variant: 'warning'
  }
};

export const COST_SOURCE_META: Record<
  BudgetCostSource,
  { label: string; variant: BadgeVariant }
> = {
  REAL: { label: 'Egresos reales', variant: 'success' },
  ESTIMADO: { label: 'Base estimada', variant: 'sky' },
  HISTORICO: { label: 'Histórico', variant: 'warning' },
  SIN_COSTOS: { label: 'Sin costos', variant: 'neutral' }
};

const BUDGET_WRITE_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT'
]);

const FISCAL_WRITE_ROLES = new Set([
  'CEO',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT'
]);

/**
 * Permiso de escritura en `presupuestos_maestro` alineado con `isCommercialAuthorized() || isFiscalRole()`.
 */
export function canUserWriteBudget(rol?: string | null, esCEO = false): boolean {
  if (esCEO) return true;
  return BUDGET_WRITE_ROLES.has(String(rol || '').trim());
}

/**
 * Permiso de emisión fiscal en `facturas_seniat` alineado estrictamente con `isFiscalRole()`.
 */
export function canUserWriteFiscal(rol?: string | null, esCEO = false): boolean {
  if (esCEO) return true;
  return FISCAL_WRITE_ROLES.has(String(rol || '').trim());
}

function safeCents(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  try {
    return toMinorUnits(val as number | string);
  } catch {
    return 0;
  }
}

function safeNonNegativeMoney(raw: unknown, fallback = 0): number {
  try {
    const parsed = parseOptionalMoney(raw as string | number | null | undefined, fallback);
    return parsed < 0 ? 0 : parsed;
  } catch {
    return fallback;
  }
}

/**
 * Normaliza un estado comercial al conjunto canónico del motor contable.
 */
export function normalizeBudgetState(rawState = ''): CanonicalBudgetState {
  const s = String(rawState || '').toUpperCase().trim();
  if (s.includes('ANUL')) return 'ANULADO';
  if (s.includes('RECHAZ')) return 'RECHAZADO';
  if (s.includes('COBRADO') && s.includes('TOTAL')) return 'COBRADO_TOTAL';
  if (s.includes('FACTUR')) return 'FACTURADO';
  if (s.includes('EJECUTAD') || s.includes('TERMINAD') || s.includes('FINALIZ')) {
    return 'EJECUTADO';
  }
  if (s.includes('EJECUCI') || s.includes('CURSO') || s.includes('PROCESO')) {
    return 'EN_EJECUCION';
  }
  if (s.includes('APROB')) return 'APROBADO';
  return 'EMITIDO';
}

export function getBudgetStateBadgeMeta(rawState = ''): {
  label: string;
  variant: BadgeVariant;
} {
  const upper = String(rawState || '').toUpperCase().trim() as ExtendedBudgetState;
  if (upper in BUDGET_STATE_META) {
    return BUDGET_STATE_META[upper];
  }
  const canonical = normalizeBudgetState(rawState);
  return BUDGET_STATE_META[canonical];
}

/**
 * Clasifica el origen del presupuesto normalizando `origen`, `esHistorico`,
 * `legacySourceCollection` y prefijos `m12-` / `m6-`.
 */
export function classifyBudgetOrigin(budget: {
  id?: string;
  origen?: string;
  esHistorico?: boolean;
  legacySourceCollection?: string;
}): BudgetOriginKey {
  const rawOrigin = String(budget?.origen || '').trim().toUpperCase();
  const legacyCol = String(budget?.legacySourceCollection || '').trim();
  const idStr = String(budget?.id || '').trim();

  if (
    rawOrigin === 'VENTA_EQUIPOS' ||
    rawOrigin.includes('M12') ||
    rawOrigin.includes('EQUIPO') ||
    legacyCol === 'salesQuotes' ||
    idStr.startsWith('m12-')
  ) {
    return 'VENTA_EQUIPOS';
  }

  if (
    Boolean(budget?.esHistorico) ||
    rawOrigin === 'HISTORICO' ||
    rawOrigin.includes('HIST')
  ) {
    return 'HISTORICO';
  }

  return 'SERVICIOS_APU';
}

/**
 * Filtra la cartera enriquecida por origen, estado, saldo pendiente CxC,
 * presencia de facturas SENIAT y búsqueda libre (incluyendo N° Factura / N° Control).
 */
export function filterBudgets(
  budgets: EnrichedMasterBudget[] = [],
  filters: BudgetFilterCriteria = {}
): EnrichedMasterBudget[] {
  const originFilter = filters.origin ?? 'ALL';
  const stateFilter = filters.state ?? 'ALL';
  const onlyWithBalance = Boolean(filters.onlyWithBalance);
  const onlyWithInvoices = Boolean(filters.onlyWithInvoices);
  const searchClean = String(filters.search || '').trim().toLowerCase();

  return (budgets || []).filter((b) => {
    if (!b) return false;

    const classifiedOrigin = classifyBudgetOrigin(b);
    if (originFilter !== 'ALL' && classifiedOrigin !== originFilter) {
      return false;
    }

    const normalizedState = normalizeBudgetState(b.estado);
    if (
      stateFilter !== 'ALL' &&
      normalizedState !== normalizeBudgetState(stateFilter)
    ) {
      return false;
    }

    if (onlyWithBalance) {
      if (
        normalizedState === 'ANULADO' ||
        normalizedState === 'RECHAZADO' ||
        safeCents(b.saldoPendienteUsd) <= 0
      ) {
        return false;
      }
    }

    if (onlyWithInvoices) {
      const invoiceCount = Array.isArray(b.facturasSeniat)
        ? b.facturasSeniat.length
        : 0;
      if (invoiceCount === 0) {
        return false;
      }
    }

    if (searchClean) {
      const invoiceTokens = Array.isArray(b.facturasSeniat)
        ? b.facturasSeniat
            .flatMap((inv) => [inv?.numeroFactura, inv?.numeroControl])
            .filter(Boolean)
        : [];

      const haystack = [
        b.codigo,
        b.clienteNombre,
        b.clienteRif,
        b.titulo,
        b.descripcion,
        b.observaciones,
        ...invoiceTokens
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(searchClean)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Calcula los indicadores ejecutivos y fiscales en centavos enteros sobre presupuestos activos
 * (excluyendo `ANULADO` y `RECHAZADO`, y excluyendo históricos sin desglose del margen ponderado).
 */
export function computeBudgetsKpis(
  budgets: EnrichedMasterBudget[] = []
): BudgetsPortfolioKpis {
  let activeCount = 0;
  let totalPortfolioCents = 0;
  let totalExigibleCents = 0;
  let totalBaseSinIvaCents = 0;
  let totalCollectedPlusRetCents = 0;
  let totalPendingCents = 0;
  let pendingCount = 0;

  let totalUtilityCents = 0;
  let measuredUtilityCount = 0;
  let measuredBaseSinIvaCents = 0;

  let totalFacturadoSeniatCents = 0;
  let totalInvoicesCount = 0;
  let totalRetencionesIvaCents = 0;
  let totalRetencionesIslrCents = 0;
  let totalRetencionesCents = 0;
  let approvedPendingInvoiceCount = 0;

  for (const b of budgets || []) {
    if (!b) continue;
    const state = normalizeBudgetState(b.estado);
    if (state === 'ANULADO' || state === 'RECHAZADO') continue;

    activeCount += 1;

    const totalCents = safeCents(b.totalUsd);
    const notasCreditoCents = safeCents(b.totalNotasCreditoUsd);
    const exigibleCents = Math.max(0, totalCents - notasCreditoCents);
    const baseSinIvaCents =
      b.baseIngresoSinIvaUsd !== undefined
        ? safeCents(b.baseIngresoSinIvaUsd)
        : safeCents(b.subtotalUsd);

    const cobradoCents = safeCents(b.cobradoTotalUsd);
    const retIvaCents = safeCents(b.totalRetencionesIvaUsd);
    const retIslrCents = safeCents(b.totalRetencionesIslrUsd);
    const retTotalCents =
      b.totalRetencionesUsd !== undefined
        ? safeCents(b.totalRetencionesUsd)
        : retIvaCents + retIslrCents;

    const appliedCents = cobradoCents + Math.max(0, retTotalCents);
    const pendingCents = safeCents(b.saldoPendienteUsd);

    totalPortfolioCents += totalCents;
    totalExigibleCents += exigibleCents;
    totalBaseSinIvaCents += baseSinIvaCents;
    totalCollectedPlusRetCents += appliedCents;

    if (pendingCents > 0) {
      totalPendingCents += pendingCents;
      pendingCount += 1;
    }

    if (
      b.utilidadNetaUsd !== null &&
      b.utilidadNetaUsd !== undefined &&
      !b.sinDesgloseHistorico
    ) {
      totalUtilityCents += safeCents(b.utilidadNetaUsd);
      measuredBaseSinIvaCents += baseSinIvaCents;
      measuredUtilityCount += 1;
    }

    const activeInvoices = Array.isArray(b.facturasSeniat)
      ? b.facturasSeniat.filter((inv) => inv && !inv.anulada)
      : [];

    totalInvoicesCount += activeInvoices.length;
    totalFacturadoSeniatCents += safeCents(b.totalFacturadoSeniatUsd);
    totalRetencionesIvaCents += retIvaCents;
    totalRetencionesIslrCents += retIslrCents;
    totalRetencionesCents += retTotalCents;

    if (
      (state === 'APROBADO' || state === 'EN_EJECUCION') &&
      activeInvoices.length === 0
    ) {
      approvedPendingInvoiceCount += 1;
    }
  }

  let globalCollectionPct = 0;
  if (totalExigibleCents > 0 && totalCollectedPlusRetCents > 0) {
    const pctScaled =
      (BigInt(totalCollectedPlusRetCents) * 10_000n +
        BigInt(totalExigibleCents) / 2n) /
      BigInt(totalExigibleCents);
    globalCollectionPct = Math.min(100, fromMinorUnits(Number(pctScaled)));
  }

  let weightedMarginPct: number | null = null;
  if (measuredUtilityCount > 0 && measuredBaseSinIvaCents > 0) {
    const negative = totalUtilityCents < 0;
    const absUtil = BigInt(Math.abs(totalUtilityCents));
    const denom = BigInt(measuredBaseSinIvaCents);
    const scaled = (absUtil * 10_000n + denom / 2n) / denom;
    const signedScaled = negative ? -Number(scaled) : Number(scaled);
    weightedMarginPct = fromMinorUnits(signedScaled);
  }

  return {
    activeCount,
    totalPortfolioUsd: fromMinorUnits(totalPortfolioCents),
    totalBaseSinIvaUsd: fromMinorUnits(totalBaseSinIvaCents),
    totalCollectedPlusRetUsd: fromMinorUnits(totalCollectedPlusRetCents),
    globalCollectionPct,
    totalPendingUsd: fromMinorUnits(totalPendingCents),
    pendingCount,
    totalUtilityUsd: fromMinorUnits(totalUtilityCents),
    measuredUtilityCount,
    weightedMarginPct,
    totalFacturadoSeniatUsd: fromMinorUnits(totalFacturadoSeniatCents),
    totalInvoicesCount,
    totalRetencionesIvaUsd: fromMinorUnits(totalRetencionesIvaCents),
    totalRetencionesIslrUsd: fromMinorUnits(totalRetencionesIslrCents),
    totalRetencionesUsd: fromMinorUnits(totalRetencionesCents),
    approvedPendingInvoiceCount
  };
}

/**
 * Obtiene todos los movimientos de Tesorería asociados a un presupuesto preservando
 * la trazabilidad tras promoción legacy (`m6-abc`, `m12-xyz` -> `pres-nuevo`).
 */
export function getBudgetLinkedMovements(
  movimientos: LinkedTreasuryMovement[] = [],
  budget: Pick<EnrichedMasterBudget, 'id' | 'legacySourceId'> | null | undefined
): LinkedTreasuryMovement[] {
  if (!budget) return [];

  const candidateIds = new Set<string>();
  if (budget.id) {
    const idStr = String(budget.id);
    candidateIds.add(idStr);
    if (idStr.startsWith('m6-')) candidateIds.add(idStr.slice(3));
    if (idStr.startsWith('m12-')) candidateIds.add(idStr.slice(4));
  }
  if (budget.legacySourceId) {
    const leg = String(budget.legacySourceId);
    candidateIds.add(leg);
    candidateIds.add(`m6-${leg}`);
    candidateIds.add(`m12-${leg}`);
  }

  return (movimientos || [])
    .filter(
      (m) => m && m.presupuestoId && candidateIds.has(String(m.presupuestoId))
    )
    .sort((a, b) => {
      const fa = String(a.fecha || '');
      const fb = String(b.fecha || '');
      if (fa !== fb) return fb.localeCompare(fa);
      const ta = normalizeTimestampSortKey(a.createdAtServer || a.createdAt);
      const tb = normalizeTimestampSortKey(b.createdAtServer || b.createdAt);
      return tb.localeCompare(ta);
    });
}

/**
 * Calcula en centavos exactos la vista previa de un documento fiscal SENIAT
 * (IVA 16% auto si vacío, Ret. IVA, Ret. ISLR con sustraendo, IGTF 3% y equivalente Bs).
 */
export function computeSeniatInvoicePreview(
  input: SeniatInvoicePreviewInput = {}
): SeniatInvoicePreviewResult {
  const baseUsd = safeNonNegativeMoney(input.baseImponibleUsd, 0);
  const exentoUsd = safeNonNegativeMoney(input.montoExentoUsd, 0);
  const baseCents = toMinorUnits(baseUsd);
  const exentoCents = toMinorUnits(exentoUsd);

  const defaultIvaCents = calcPctOfCents(baseCents, 16);
  const defaultIva16Usd = fromMinorUnits(defaultIvaCents);
  const ivaUsd = safeNonNegativeMoney(input.ivaUsd, defaultIva16Usd);
  const ivaCents = toMinorUnits(ivaUsd);

  const rawRetIva = Number(input.retencionIvaPct ?? 0);
  const retIvaPct =
    Number.isFinite(rawRetIva) && rawRetIva >= 0 && rawRetIva <= 100
      ? rawRetIva
      : 0;
  const retIvaCents = calcPctOfCents(ivaCents, retIvaPct);

  const rawRetIslr = Number(input.retencionIslrPct ?? 0);
  const retIslrPct =
    Number.isFinite(rawRetIslr) && rawRetIslr >= 0 && rawRetIslr <= 100
      ? rawRetIslr
      : 0;
  const sustraendoUsd = safeNonNegativeMoney(input.sustraendoIslrUsd, 0);
  const sustraendoCents = toMinorUnits(sustraendoUsd);
  const retIslrCents =
    retIslrPct > 0
      ? Math.max(0, calcPctOfCents(baseCents, retIslrPct) - sustraendoCents)
      : 0;

  const baseIgtfUsd = safeNonNegativeMoney(input.baseIgtfUsd, 0);
  const baseIgtfCents = toMinorUnits(baseIgtfUsd);
  const defaultIgtfCents = calcPctOfCents(baseIgtfCents, 3);
  const defaultIgtf3Usd = fromMinorUnits(defaultIgtfCents);
  const igtfUsd = safeNonNegativeMoney(input.igtfUsd, defaultIgtf3Usd);
  const igtfCents = toMinorUnits(igtfUsd);

  const totalFacturadoCents = exentoCents + baseCents + ivaCents + igtfCents;
  const totalRetencionesCents = retIvaCents + retIslrCents;
  const netoACobrarCents = totalFacturadoCents - totalRetencionesCents;

  let validRate = false;
  let totalFacturadoBs: number | null = null;
  if (
    input.tasaBcv !== null &&
    input.tasaBcv !== undefined &&
    String(input.tasaBcv).trim() !== ''
  ) {
    try {
      const rate4d = toRate4d(input.tasaBcv);
      validRate = rate4d > 0;
      totalFacturadoBs = fromMinorUnits(toVesCents(totalFacturadoCents, rate4d));
    } catch {
      validRate = false;
      totalFacturadoBs = null;
    }
  }

  return {
    validBaseOrExempt: baseCents + exentoCents > 0,
    validRate,
    baseUsd,
    exentoUsd,
    defaultIva16Usd,
    ivaUsd,
    retencionIvaUsd: fromMinorUnits(retIvaCents),
    retencionIslrUsd: fromMinorUnits(retIslrCents),
    totalRetencionesUsd: fromMinorUnits(totalRetencionesCents),
    defaultIgtf3Usd,
    igtfUsd,
    totalFacturadoUsd: fromMinorUnits(totalFacturadoCents),
    totalFacturadoBs,
    netoACobrarUsd: fromMinorUnits(netoACobrarCents)
  };
}

/**
 * Construye las 2 hojas corporativas (`Cartera Maestra` y `Libro Facturas SENIAT`)
 * para exportación mediante `exportSheetsToExcel`.
 */
export function buildPortfolioExportSheets(
  budgets: EnrichedMasterBudget[] = []
): ExcelSheetDefinition[] {
  const carteraRows = (budgets || []).map((b) => {
    const origin = classifyBudgetOrigin(b);
    const stateMeta = getBudgetStateBadgeMeta(b.estado);
    const sinDesglose = Boolean(b.sinDesgloseHistorico && b.utilidadNetaUsd === null);

    return {
      codigo: b.codigo,
      origen: BUDGET_ORIGIN_META[origin].label,
      fechaEmision: b.fechaEmision,
      clienteNombre: b.clienteNombre,
      clienteRif: b.clienteRif || '',
      titulo: b.titulo,
      estado: stateMeta.label,
      baseSinIvaUsd: b.baseIngresoSinIvaUsd,
      ivaUsd: b.ivaUsd,
      totalUsd: b.totalUsd,
      cobradoTotalUsd: b.cobradoTotalUsd,
      retencionesUsd: b.totalRetencionesUsd,
      saldoPendienteUsd: b.saldoPendienteUsd,
      costoImputadoUsd: sinDesglose ? '' : b.costoTotalImputadoUsd,
      utilidadNetaUsd: sinDesglose || b.utilidadNetaUsd === null ? '' : b.utilidadNetaUsd,
      margenRealPct: sinDesglose || b.margenRealPct === null ? '' : b.margenRealPct,
      totalFacturadoSeniatUsd: b.totalFacturadoSeniatUsd
    };
  });

  const flatInvoices: Array<Record<string, unknown>> = [];
  for (const b of budgets || []) {
    for (const inv of b.facturasSeniat || []) {
      if (!inv) continue;
      flatInvoices.push({
        fechaEmision: inv.fechaEmision,
        tipoDocumento: inv.tipoDocumento || 'FACTURA',
        estadoFiscal: inv.anulada ? 'ANULADA' : 'VIGENTE',
        numeroFactura: inv.numeroFactura,
        numeroControl: inv.numeroControl,
        facturaAfectada: inv.facturaAfectada || '',
        presupuestoCodigo: inv.presupuestoCodigo || b.codigo,
        clienteNombre: inv.clienteNombre || b.clienteNombre,
        clienteRif: inv.clienteRif || b.clienteRif || '',
        tasaBcv: inv.tasaBcv,
        baseImponibleUsd: inv.baseImponibleUsd,
        montoExentoUsd: inv.montoExentoUsd ?? 0,
        ivaUsd: inv.ivaUsd,
        retencionIvaPct: inv.retencionIvaPct ?? 0,
        retencionIvaUsd: inv.retencionIvaUsd ?? 0,
        comprobanteRetIva: inv.comprobanteRetIva || '',
        retencionIslrPct: inv.retencionIslrPct ?? 0,
        sustraendoIslrUsd: inv.sustraendoIslrUsd ?? 0,
        retencionIslrUsd: inv.retencionIslrUsd ?? 0,
        comprobanteRetIslr: inv.comprobanteRetIslr || '',
        igtfUsd: inv.igtfUsd ?? 0,
        totalFacturadoUsd: inv.totalFacturadoUsd,
        totalFacturadoBs: inv.totalFacturadoBs,
        netoACobrarUsd: inv.netoACobrarUsd
      });
    }
  }

  flatInvoices.sort((a, b) =>
    String(b.fechaEmision || '').localeCompare(String(a.fechaEmision || ''))
  );

  return [
    {
      name: 'Cartera Maestra',
      columns: [
        { header: 'Código', key: 'codigo', width: 18 },
        { header: 'Origen', key: 'origen', width: 20 },
        { header: 'Fecha Emisión', key: 'fechaEmision', width: 14 },
        { header: 'Cliente', key: 'clienteNombre', width: 30 },
        { header: 'RIF', key: 'clienteRif', width: 15 },
        { header: 'Título / Alcance', key: 'titulo', width: 36 },
        { header: 'Estado', key: 'estado', width: 16 },
        { header: 'Base s/IVA USD', key: 'baseSinIvaUsd', width: 16, numFmt: '#,##0.00' },
        { header: 'IVA USD', key: 'ivaUsd', width: 14, numFmt: '#,##0.00' },
        { header: 'Total USD', key: 'totalUsd', width: 16, numFmt: '#,##0.00' },
        { header: 'Cobrado USD', key: 'cobradoTotalUsd', width: 16, numFmt: '#,##0.00' },
        { header: 'Retenciones USD', key: 'retencionesUsd', width: 16, numFmt: '#,##0.00' },
        { header: 'Saldo CxC USD', key: 'saldoPendienteUsd', width: 16, numFmt: '#,##0.00' },
        { header: 'Costo Imputado USD', key: 'costoImputadoUsd', width: 18, numFmt: '#,##0.00' },
        { header: 'Utilidad s/IVA USD', key: 'utilidadNetaUsd', width: 18, numFmt: '#,##0.00' },
        { header: 'Margen %', key: 'margenRealPct', width: 12, numFmt: '#,##0.00' },
        { header: 'Facturado SENIAT USD', key: 'totalFacturadoSeniatUsd', width: 20, numFmt: '#,##0.00' }
      ],
      rows: carteraRows
    },
    {
      name: 'Libro Facturas SENIAT',
      columns: [
        { header: 'Fecha', key: 'fechaEmision', width: 13 },
        { header: 'Tipo Doc.', key: 'tipoDocumento', width: 15 },
        { header: 'Estado', key: 'estadoFiscal', width: 12 },
        { header: 'N° Factura / Doc', key: 'numeroFactura', width: 18 },
        { header: 'N° Control', key: 'numeroControl', width: 18 },
        { header: 'Factura Afectada', key: 'facturaAfectada', width: 16 },
        { header: 'Presupuesto', key: 'presupuestoCodigo', width: 18 },
        { header: 'Cliente', key: 'clienteNombre', width: 30 },
        { header: 'RIF', key: 'clienteRif', width: 15 },
        { header: 'Tasa BCV', key: 'tasaBcv', width: 14, numFmt: '#,##0.0000' },
        { header: 'Base Imponible USD', key: 'baseImponibleUsd', width: 18, numFmt: '#,##0.00' },
        { header: 'Exento USD', key: 'montoExentoUsd', width: 14, numFmt: '#,##0.00' },
        { header: 'IVA 16% USD', key: 'ivaUsd', width: 15, numFmt: '#,##0.00' },
        { header: 'Ret. IVA %', key: 'retencionIvaPct', width: 12 },
        { header: 'Ret. IVA USD', key: 'retencionIvaUsd', width: 15, numFmt: '#,##0.00' },
        { header: 'Comp. Ret. IVA', key: 'comprobanteRetIva', width: 20 },
        { header: 'Ret. ISLR %', key: 'retencionIslrPct', width: 12 },
        { header: 'Sustraendo USD', key: 'sustraendoIslrUsd', width: 15, numFmt: '#,##0.00' },
        { header: 'Ret. ISLR USD', key: 'retencionIslrUsd', width: 15, numFmt: '#,##0.00' },
        { header: 'Comp. Ret. ISLR', key: 'comprobanteRetIslr', width: 20 },
        { header: 'IGTF 3% USD', key: 'igtfUsd', width: 14, numFmt: '#,##0.00' },
        { header: 'Total Facturado USD', key: 'totalFacturadoUsd', width: 18, numFmt: '#,##0.00' },
        { header: 'Total Facturado Bs', key: 'totalFacturadoBs', width: 20, numFmt: '#,##0.00' },
        { header: 'Neto a Cobrar USD', key: 'netoACobrarUsd', width: 18, numFmt: '#,##0.00' }
      ],
      rows: flatInvoices
    }
  ];
}
