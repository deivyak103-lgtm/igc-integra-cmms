import {
  fromMinorUnits,
  hoyCaracasISO,
  toMinorUnits,
  toRate4d,
  toUsdCents,
  toVesCents
} from '../../domain/finance/treasuryMath.js';

export type AccountTypeKey =
  | 'CAJA_USD'
  | 'CAJA_BS'
  | 'BANCO_BS'
  | 'CUSTODIA_ACCIONISTA'
  | 'PLATAFORMA_DIGITAL';

export type CurrencyCode = 'USD' | 'BS';

export type MovementTypeKey =
  | 'SALDO_INICIAL'
  | 'INGRESO'
  | 'EGRESO'
  | 'TRANSFERENCIA';

export type TreasuryTabKey =
  | 'ALL'
  | 'EFECTIVO'
  | 'BANCOS_BS'
  | 'CUSTODIA'
  | 'DIGITAL'
  | 'LEDGER';

export type LedgerPeriodKey = 'CURRENT_MONTH' | 'LAST_30_DAYS' | 'QUARTER' | 'ALL';

export interface TreasuryAccountComputed {
  id: string;
  nombre: string;
  tipo: AccountTypeKey;
  moneda: CurrencyCode;
  titular?: string;
  detalle?: string;
  activa?: boolean;
  baseMinimaUsd?: number;
  saldoInicial: number;
  ingresos: number;
  egresos: number;
  transferenciasEntrantes?: number;
  transferenciasSalientes?: number;
  saldoActual: number;
  costoHistoricoUsd?: number;
  equivalenteUsd: number;
}

export interface TreasuryMovementRecord {
  id: string;
  tipo: MovementTypeKey;
  fecha: string;
  cuentaId: string;
  cuentaDestinoId?: string;
  moneda: CurrencyCode;
  monedaDestino?: CurrencyCode | '';
  montoOriginal: number;
  montoDestino?: number;
  tasaBcvAplicada?: number;
  equivalenteUsd: number;
  equivalenteUsdDestino?: number;
  diferencialCambiarioRealizadoUsd?: number;
  categoria?: string;
  concepto: string;
  referencia?: string;
  vinculadoPresupuesto?: boolean;
  presupuestoId?: string;
  presupuestoCodigo?: string;
  clienteNombre?: string;
  tipoPago?: string;
  usuarioUid?: string;
  usuarioNombre?: string;
  usuarioEmail?: string;
  anulado?: boolean;
  motivoAnulacion?: string;
  anuladoPor?: string;
  anuladoAt?: string;
  createdAt?: string;
  createdAtServer?: unknown;
}

export interface EnrichedBudgetSummary {
  id: string;
  codigo: string;
  clienteNombre: string;
  titulo?: string;
  estado: string;
  totalUsd: number;
  cobradoTotalUsd: number;
  saldoPendienteUsd: number;
}

export interface TreasurySnapshotData {
  tasaBcvActual: number | null;
  tasaBcvValida: boolean;
  cuentas: TreasuryAccountComputed[];
  totalesGrupo: {
    cajaUsd: number;
    cajaBs: number;
    cajaBsUsd: number;
    bancosBs: number;
    bancosBsUsd: number;
    custodiaUsd: number;
    plataformasUsd: number;
  };
  liquidezTotalUsd: number;
  baseMinimaUsd: number;
  efectivoLibreCajaUsd: number;
  deficitReservaCajaUsd: number;
  liquidezLibreConsolidadaUsd: number;
  deficitReservaConsolidadoUsd: number;
  ingresosOperativosUsd: number;
  egresosOperativosUsd: number;
  utilidadOperativaCajaUsd: number;
  saldosInicialesUsd: number;
  diferencialCambiarioRealizadoUsd: number;
  variacionCambiariaNoRealizadaUsd: number | null;
  movimientosCuentaHuerfana: Array<{
    id: string;
    tipo: string;
    cuentaId: string;
    cuentaDestinoId?: string;
    moneda: string;
    montoOriginal: number;
    equivalenteUsd: number;
  }>;
  saldoCuentasInactivasUsd: number;
  alertasIntegridad: string[];
  totalPorCobrarUsd: number;
  presupuestosEnriquecidos: EnrichedBudgetSummary[];
}

export interface LiquidityGroupSeriesItem {
  key: AccountTypeKey;
  tabKey: Exclude<TreasuryTabKey, 'ALL' | 'LEDGER'>;
  label: string;
  currency: CurrencyCode;
  accountCount: number;
  usdValue: number;
  nativeBsValue: number | null;
  sharePct: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  ingresosUsd: number;
  egresosUsd: number;
  netoUsd: number;
}

export interface LedgerFilterCriteria {
  period?: LedgerPeriodKey;
  type?: 'ALL' | MovementTypeKey;
  accountId?: string;
  includeAnnulled?: boolean;
  search?: string;
}

export interface MovementLivePreview {
  validAmount: boolean;
  requiresRate: boolean;
  validRate: boolean;
  isMultiCurrencyTransfer: boolean;
  equivalenteUsd: number | null;
  montoDestinoCalculado: number | null;
  equivalenteUsdDestino: number | null;
  diferencialCambiarioUsd: number | null;
}

export const TREASURY_TAB_KEYS: readonly TreasuryTabKey[] = [
  'ALL',
  'EFECTIVO',
  'BANCOS_BS',
  'CUSTODIA',
  'DIGITAL',
  'LEDGER'
] as const;

export const TAB_TO_ACCOUNT_TYPES: Record<
  Exclude<TreasuryTabKey, 'ALL' | 'LEDGER'>,
  readonly AccountTypeKey[]
> = {
  EFECTIVO: ['CAJA_USD', 'CAJA_BS'],
  BANCOS_BS: ['BANCO_BS'],
  CUSTODIA: ['CUSTODIA_ACCIONISTA'],
  DIGITAL: ['PLATAFORMA_DIGITAL']
};

export const ACCOUNT_GROUP_LABELS: Record<AccountTypeKey, string> = {
  CAJA_USD: 'Caja USD',
  CAJA_BS: 'Caja Bs',
  BANCO_BS: 'Bancos Bs',
  CUSTODIA_ACCIONISTA: 'Custodia Socios',
  PLATAFORMA_DIGITAL: 'Digital'
};

const SHORT_MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic'
] as const;

const TREASURY_WRITE_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'ADMINISTRACION_FINANZAS'
]);

/**
 * Determina si el usuario autenticado posee privilegios de escritura en Tesorería
 * conforme a `isTreasuryRole()` en `firestore.rules`.
 */
export function canUserWriteTreasury(
  rol?: string | null,
  esCEO = false
): boolean {
  if (esCEO) return true;
  return TREASURY_WRITE_ROLES.has(String(rol || '').trim());
}

export function sanitizeTreasuryTab(raw: string | null): TreasuryTabKey {
  const upper = String(raw || '').trim().toUpperCase() as TreasuryTabKey;
  return TREASURY_TAB_KEYS.includes(upper) ? upper : 'ALL';
}

function safeCents(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  try {
    return toMinorUnits(val as number | string);
  } catch {
    return 0;
  }
}

function subtractDaysISO(baseDateISO: string, days: number): string {
  const [y, m, d] = baseDateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Construye las 5 series de liquidez por grupo para gráfico horizontal y tarjetas interactivas.
 */
export function buildLiquidityGroupSeries(
  snapshot: TreasurySnapshotData
): LiquidityGroupSeriesItem[] {
  const activeByType: Record<AccountTypeKey, number> = {
    CAJA_USD: 0,
    CAJA_BS: 0,
    BANCO_BS: 0,
    CUSTODIA_ACCIONISTA: 0,
    PLATAFORMA_DIGITAL: 0
  };

  for (const cta of snapshot.cuentas || []) {
    if (cta && cta.activa !== false && cta.tipo in activeByType) {
      activeByType[cta.tipo] += 1;
    }
  }

  const rawGroups: Array<Omit<LiquidityGroupSeriesItem, 'sharePct'>> = [
    {
      key: 'CAJA_USD',
      tabKey: 'EFECTIVO',
      label: 'Caja USD',
      currency: 'USD',
      accountCount: activeByType.CAJA_USD,
      usdValue: snapshot.totalesGrupo.cajaUsd,
      nativeBsValue: null
    },
    {
      key: 'CAJA_BS',
      tabKey: 'EFECTIVO',
      label: 'Caja Bs',
      currency: 'BS',
      accountCount: activeByType.CAJA_BS,
      usdValue: snapshot.totalesGrupo.cajaBsUsd,
      nativeBsValue: snapshot.totalesGrupo.cajaBs
    },
    {
      key: 'BANCO_BS',
      tabKey: 'BANCOS_BS',
      label: 'Bancos Bs',
      currency: 'BS',
      accountCount: activeByType.BANCO_BS,
      usdValue: snapshot.totalesGrupo.bancosBsUsd,
      nativeBsValue: snapshot.totalesGrupo.bancosBs
    },
    {
      key: 'CUSTODIA_ACCIONISTA',
      tabKey: 'CUSTODIA',
      label: 'Custodia Socios',
      currency: 'USD',
      accountCount: activeByType.CUSTODIA_ACCIONISTA,
      usdValue: snapshot.totalesGrupo.custodiaUsd,
      nativeBsValue: null
    },
    {
      key: 'PLATAFORMA_DIGITAL',
      tabKey: 'DIGITAL',
      label: 'Digital',
      currency: 'USD',
      accountCount: activeByType.PLATAFORMA_DIGITAL,
      usdValue: snapshot.totalesGrupo.plataformasUsd,
      nativeBsValue: null
    }
  ];

  const positivePoolCents = rawGroups.reduce(
    (acc, g) => acc + Math.max(0, safeCents(g.usdValue)),
    0
  );

  return rawGroups.map((g) => {
    const cents = safeCents(g.usdValue);
    let sharePct = 0;
    if (positivePoolCents > 0 && cents > 0) {
      sharePct = Math.min(
        100,
        Number(((cents / positivePoolCents) * 100).toFixed(1))
      );
    }
    return {
      ...g,
      sharePct
    };
  });
}

/**
 * Agrupa ingresos y egresos operativos activos (!anulado, excluyendo SALDO_INICIAL y TRANSFERENCIA)
 * en centavos durante los últimos `monthsCount` meses respecto a la fecha Caracas.
 */
export function buildMonthlyCashflowSeries(
  movimientos: TreasuryMovementRecord[] = [],
  monthsCount = 6,
  referenceDateISO?: string
): MonthlyCashflowPoint[] {
  const count = Math.max(1, Math.min(24, Math.trunc(monthsCount)));
  const refISO =
    referenceDateISO && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateISO)
      ? referenceDateISO
      : hoyCaracasISO();

  const refYear = Number(refISO.slice(0, 4));
  const refMonthIndex = Number(refISO.slice(5, 7)) - 1;

  const buckets = new Map<
    string,
    { label: string; ingresosCents: number; egresosCents: number }
  >();

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(refYear, refMonthIndex - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    buckets.set(monthKey, {
      label: SHORT_MONTHS_ES[m],
      ingresosCents: 0,
      egresosCents: 0
    });
  }

  for (const mov of movimientos || []) {
    if (!mov || mov.anulado) continue;
    if (mov.tipo !== 'INGRESO' && mov.tipo !== 'EGRESO') continue;

    const monthKey = String(mov.fecha || '').slice(0, 7);
    const bucket = buckets.get(monthKey);
    if (!bucket) continue;

    let usdCents = 0;
    if (
      mov.equivalenteUsd !== undefined &&
      mov.equivalenteUsd !== null &&
      String(mov.equivalenteUsd) !== ''
    ) {
      usdCents = safeCents(mov.equivalenteUsd);
    } else if (mov.moneda === 'USD') {
      usdCents = safeCents(mov.montoOriginal);
    } else if (Number(mov.tasaBcvAplicada) > 0) {
      try {
        usdCents = toUsdCents(
          safeCents(mov.montoOriginal),
          'BS',
          toRate4d(mov.tasaBcvAplicada as number)
        );
      } catch {
        usdCents = 0;
      }
    }

    if (mov.tipo === 'INGRESO') {
      bucket.ingresosCents += usdCents;
    } else {
      bucket.egresosCents += usdCents;
    }
  }

  return Array.from(buckets.entries()).map(([monthKey, b]) => ({
    monthKey,
    label: b.label,
    ingresosUsd: fromMinorUnits(b.ingresosCents),
    egresosUsd: fromMinorUnits(b.egresosCents),
    netoUsd: fromMinorUnits(b.ingresosCents - b.egresosCents)
  }));
}

/**
 * Filtra movimientos del libro diario por período (en fecha Caracas), tipo, cuenta
 * (origen o destino), estado de anulación y texto libre.
 */
export function filterLedgerMovements(
  movimientos: TreasuryMovementRecord[] = [],
  filters: LedgerFilterCriteria = {},
  referenceDateISO?: string
): TreasuryMovementRecord[] {
  const period = filters.period ?? 'CURRENT_MONTH';
  const typeFilter = filters.type ?? 'ALL';
  const accountId = filters.accountId ?? 'ALL';
  const includeAnnulled = filters.includeAnnulled ?? true;
  const searchClean = String(filters.search || '').trim().toLowerCase();

  const refISO =
    referenceDateISO && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateISO)
      ? referenceDateISO
      : hoyCaracasISO();

  const currentMonthPrefix = refISO.slice(0, 7);
  const cutoff30 = period === 'LAST_30_DAYS' ? subtractDaysISO(refISO, 30) : '';
  const cutoff90 = period === 'QUARTER' ? subtractDaysISO(refISO, 90) : '';

  return (movimientos || []).filter((m) => {
    if (!m) return false;
    if (!includeAnnulled && m.anulado) return false;

    const fecha = String(m.fecha || '').trim();
    if (period === 'CURRENT_MONTH') {
      if (fecha.slice(0, 7) !== currentMonthPrefix) return false;
    } else if (period === 'LAST_30_DAYS') {
      if (!fecha || fecha < cutoff30) return false;
    } else if (period === 'QUARTER') {
      if (!fecha || fecha < cutoff90) return false;
    }

    if (typeFilter !== 'ALL' && m.tipo !== typeFilter) {
      return false;
    }

    if (
      accountId !== 'ALL' &&
      m.cuentaId !== accountId &&
      m.cuentaDestinoId !== accountId
    ) {
      return false;
    }

    if (searchClean) {
      const haystack = [
        m.concepto,
        m.categoria,
        m.referencia,
        m.presupuestoCodigo,
        m.clienteNombre,
        m.usuarioNombre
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

export function filterAccountsByTab(
  cuentas: TreasuryAccountComputed[] = [],
  tabKey: TreasuryTabKey
): TreasuryAccountComputed[] {
  if (tabKey === 'ALL' || tabKey === 'LEDGER') {
    return cuentas;
  }
  const allowedTypes = TAB_TO_ACCOUNT_TYPES[tabKey];
  return (cuentas || []).filter((c) => allowedTypes.includes(c.tipo));
}

export function getAccountMovements(
  movimientos: TreasuryMovementRecord[] = [],
  accountId: string
): TreasuryMovementRecord[] {
  if (!accountId) return [];
  return (movimientos || []).filter(
    (m) => m && (m.cuentaId === accountId || m.cuentaDestinoId === accountId)
  );
}

/**
 * Calcula en tiempo real la vista previa contable de un asiento en el formulario usando treasuryMath.js.
 */
export function computeMovementLivePreview(params: {
  tipo: MovementTypeKey;
  monedaOrigen: CurrencyCode;
  monedaDestino?: CurrencyCode;
  montoOriginalInput: string;
  montoDestinoInput?: string;
  tasaBcvInput: string;
}): MovementLivePreview {
  const {
    tipo,
    monedaOrigen,
    monedaDestino = monedaOrigen,
    montoOriginalInput,
    montoDestinoInput = '',
    tasaBcvInput
  } = params;

  const isMultiCurrencyTransfer =
    tipo === 'TRANSFERENCIA' && monedaOrigen !== monedaDestino;
  const requiresRate =
    monedaOrigen === 'BS' || (tipo === 'TRANSFERENCIA' && monedaDestino === 'BS');

  let montoCents = 0;
  let validAmount = false;
  try {
    montoCents = toMinorUnits(montoOriginalInput);
    validAmount = montoCents > 0;
  } catch {
    validAmount = false;
  }

  let rate4d = 10_000;
  let validRate = !requiresRate;
  if (requiresRate) {
    try {
      rate4d = toRate4d(tasaBcvInput);
      validRate = rate4d > 0;
    } catch {
      validRate = false;
    }
  }

  if (!validAmount || !validRate) {
    return {
      validAmount,
      requiresRate,
      validRate,
      isMultiCurrencyTransfer,
      equivalenteUsd: null,
      montoDestinoCalculado: null,
      equivalenteUsdDestino: null,
      diferencialCambiarioUsd: null
    };
  }

  const eqOrigCents = toUsdCents(montoCents, monedaOrigen, rate4d);

  if (tipo !== 'TRANSFERENCIA') {
    return {
      validAmount: true,
      requiresRate,
      validRate: true,
      isMultiCurrencyTransfer: false,
      equivalenteUsd: fromMinorUnits(eqOrigCents),
      montoDestinoCalculado: null,
      equivalenteUsdDestino: null,
      diferencialCambiarioUsd: null
    };
  }

  let destCents = montoCents;
  if (isMultiCurrencyTransfer) {
    const trimmedDest = String(montoDestinoInput || '').trim();
    if (trimmedDest !== '') {
      try {
        const parsedDest = toMinorUnits(trimmedDest);
        destCents = parsedDest > 0 ? parsedDest : 0;
      } catch {
        destCents = 0;
      }
    } else {
      destCents =
        monedaOrigen === 'USD'
          ? toVesCents(montoCents, rate4d)
          : toUsdCents(montoCents, 'BS', rate4d);
    }
  }

  if (destCents <= 0) {
    return {
      validAmount: true,
      requiresRate,
      validRate: true,
      isMultiCurrencyTransfer,
      equivalenteUsd: fromMinorUnits(eqOrigCents),
      montoDestinoCalculado: null,
      equivalenteUsdDestino: null,
      diferencialCambiarioUsd: null
    };
  }

  const eqDestCents = isMultiCurrencyTransfer
    ? toUsdCents(destCents, monedaDestino, rate4d)
    : eqOrigCents;
  const diffCents = eqDestCents - eqOrigCents;

  return {
    validAmount: true,
    requiresRate,
    validRate: true,
    isMultiCurrencyTransfer,
    equivalenteUsd: fromMinorUnits(eqOrigCents),
    montoDestinoCalculado: fromMinorUnits(destCents),
    equivalenteUsdDestino: fromMinorUnits(eqDestCents),
    diferencialCambiarioUsd: fromMinorUnits(diffCents)
  };
}
