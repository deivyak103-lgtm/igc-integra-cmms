import { fromMinorUnits, toMinorUnits, toRate4d } from './treasuryMath.js';

export interface MoneyFormatOptions {
  showSign?: boolean;
  fromCents?: boolean;
}

const USD_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const VES_NUMBER_FORMATTER = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const RATE_NUMBER_FORMATTER = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4
});

function resolveCents(
  amount: number | string | null | undefined,
  fromCents = false
): number | null {
  if (
    amount === null ||
    amount === undefined ||
    (typeof amount === 'string' && amount.trim() === '')
  ) {
    return null;
  }

  if (fromCents) {
    const parsed = typeof amount === 'number' ? amount : Number(amount.trim());
    if (!Number.isSafeInteger(parsed)) {
      return null;
    }
    return parsed === 0 ? 0 : parsed;
  }

  try {
    return toMinorUnits(amount);
  } catch {
    return null;
  }
}

/**
 * Formatea un monto en dólares estadounidenses ($1,250.00).
 */
export function formatUSD(
  amount: number | string | null | undefined,
  options: MoneyFormatOptions = {}
): string {
  const cents = resolveCents(amount, options.fromCents);
  if (cents === null) return '—';

  const absVal = Math.abs(fromMinorUnits(cents));
  const formatted = USD_NUMBER_FORMATTER.format(absVal);

  if (cents < 0) return `-$${formatted}`;
  if (cents > 0 && options.showSign) return `+$${formatted}`;
  return `$${formatted}`;
}

/**
 * Formatea un monto en bolívares venezolanos (Bs. 1.250,00).
 */
export function formatVES(
  amount: number | string | null | undefined,
  options: MoneyFormatOptions = {}
): string {
  const cents = resolveCents(amount, options.fromCents);
  if (cents === null) return '—';

  const absVal = Math.abs(fromMinorUnits(cents));
  const formatted = VES_NUMBER_FORMATTER.format(absVal);

  if (cents < 0) return `-Bs. ${formatted}`;
  if (cents > 0 && options.showSign) return `+Bs. ${formatted}`;
  return `Bs. ${formatted}`;
}

/**
 * Formatea una tasa cambiaria oficial con 4 decimales exactos (es-VE).
 */
export function formatRate(rate: number | string | null | undefined): string {
  if (
    rate === null ||
    rate === undefined ||
    (typeof rate === 'string' && rate.trim() === '')
  ) {
    return '—';
  }
  try {
    const scaled = toRate4d(rate);
    return RATE_NUMBER_FORMATTER.format(scaled / 10_000);
  } catch {
    return '—';
  }
}

/**
 * Calcula el margen económico real en puntos básicos (1% = 100 bps, 100% = 10_000 bps)
 * comparando los centavos USD efectivamente cobrados a tasa de reposición menos el costo
 * de reposición en centavos USD sobre el monto cotizado sin IVA en centavos USD.
 */
export function calcEconomicMarginBps(
  collectedUsdCentsAtRep: number,
  restockCostUsdCents: number,
  quotedUsdCents: number
): number | null {
  if (
    !Number.isSafeInteger(collectedUsdCentsAtRep) ||
    !Number.isSafeInteger(restockCostUsdCents) ||
    !Number.isSafeInteger(quotedUsdCents)
  ) {
    throw new RangeError(
      'calcEconomicMarginBps exige enteros seguros en centavos para los tres parámetros.'
    );
  }

  if (quotedUsdCents <= 0) {
    return null;
  }

  const netCents = collectedUsdCentsAtRep - restockCostUsdCents;
  if (netCents === 0) {
    return 0;
  }

  const negative = netCents < 0;
  const absNet = BigInt(Math.abs(netCents));
  const denom = BigInt(quotedUsdCents);
  const bpsAbs = (absNet * 10_000n + denom / 2n) / denom;
  const result = Number(bpsAbs);

  return result === 0 ? 0 : negative ? -result : result;
}
