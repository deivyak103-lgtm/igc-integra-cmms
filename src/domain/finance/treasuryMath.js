/**
 * Motor puro de aritmética financiera bimonetaria (USD / VES) — IGC INTEGRA CMMS.
 *
 * Reglas de diseño:
 * - Cero dependencias de React o Firebase.
 * - Conversión decimal exacta mediante manipulación de dígitos en base 10 + BigInt
 *   (evita errores binarios IEEE-754 como 1.005 * 100 = 100.49999999999999).
 * - Redondeo contable half-up (alejándose de cero en empates .5).
 * - Fechas operativas ancladas a zona horaria America/Caracas (UTC-4).
 */

const CARACAS_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Caracas',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const STRICT_NUMERIC_REGEX = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

/**
 * Escala un número o string numérico finito por 10^scaleDigits con redondeo half-up exacto.
 *
 * @param {number|string} input
 * @param {number} scaleDigits
 * @returns {number} Entero seguro escalado
 */
function scaleDecimalToSafeInt(input, scaleDigits) {
  if (input === null || input === undefined) {
    throw new RangeError('Monto o tasa inválido: valor nulo o indefinido.');
  }

  let rawStr;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new RangeError('Monto o tasa inválido: número no finito.');
    }
    rawStr = String(input);
  } else if (typeof input === 'string') {
    rawStr = input.trim();
    if (rawStr === '') {
      throw new RangeError('Monto o tasa inválido: cadena vacía.');
    }
  } else {
    throw new RangeError(`Tipo de dato no numérico no permitido: ${typeof input}.`);
  }

  const match = STRICT_NUMERIC_REGEX.exec(rawStr);
  if (!match) {
    throw new RangeError(`Formato numérico inválido: "${rawStr}".`);
  }

  const negative = match[1] === '-';
  const intPart = match[2] || '0';
  const fracPart = (match[3] !== undefined ? match[3] : match[4]) || '';
  const exp = match[5] !== undefined ? Number(match[5]) : 0;

  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 1000) {
    throw new RangeError('Exponente numérico fuera de rango seguro.');
  }

  const digits = intPart + fracPart;
  if (/^0+$/.test(digits)) {
    return 0;
  }

  const splitIdx = intPart.length + exp + scaleDigits;
  const firstNonZeroIdx = digits.search(/[1-9]/);

  // Number.MAX_SAFE_INTEGER tiene 16 dígitos; > 20 dígitos significativos desborda con certeza.
  if (splitIdx - firstNonZeroIdx > 20) {
    throw new RangeError('El valor excede el rango de entero seguro (MAX_SAFE_INTEGER).');
  }

  let wholeBig = 0n;
  let firstDroppedDigit = 0;

  if (splitIdx >= digits.length) {
    const trailingZeros = '0'.repeat(splitIdx - digits.length);
    wholeBig = BigInt(digits + trailingZeros);
    firstDroppedDigit = 0;
  } else if (splitIdx > 0) {
    wholeBig = BigInt(digits.slice(0, splitIdx));
    firstDroppedDigit = Number(digits[splitIdx]);
  } else if (splitIdx === 0) {
    wholeBig = 0n;
    firstDroppedDigit = Number(digits[0]);
  } else {
    wholeBig = 0n;
    firstDroppedDigit = 0;
  }

  if (firstDroppedDigit >= 5) {
    wholeBig += 1n;
  }

  if (wholeBig === 0n) {
    return 0;
  }

  const signedBig = negative ? -wholeBig : wholeBig;
  if (
    signedBig > BigInt(Number.MAX_SAFE_INTEGER) ||
    signedBig < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError('El resultado en unidades menores excede Number.MAX_SAFE_INTEGER.');
  }

  return Number(signedBig);
}

/**
 * Devuelve la fecha YYYY-MM-DD en zona horaria America/Caracas (UTC-4).
 *
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function hoyCaracasISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw new RangeError('Fecha inválida para hoyCaracasISO.');
  }
  const parts = CARACAS_DATE_FORMATTER.formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

/**
 * Convierte un monto decimal (número o string) a centavos/céntimos enteros seguros
 * con redondeo half-up exacto (alejándose de cero en empates .005).
 *
 * @param {number|string} amount
 * @returns {number}
 */
export function toMinorUnits(amount) {
  return scaleDecimalToSafeInt(amount, 2);
}

/**
 * Convierte centavos/céntimos enteros seguros a número decimal con 2 decimales exactos.
 *
 * @param {number} minorUnits
 * @returns {number}
 */
export function fromMinorUnits(minorUnits) {
  if (typeof minorUnits !== 'number' || !Number.isSafeInteger(minorUnits)) {
    throw new RangeError('minorUnits debe ser un entero seguro (Number.isSafeInteger).');
  }
  return minorUnits === 0 ? 0 : Number((minorUnits / 100).toFixed(2));
}

/**
 * Redondea un monto monetario a 2 decimales exactos usando redondeo half-up sin sesgo binario.
 *
 * @param {number|string} amount
 * @returns {number}
 */
export function roundMoney(amount) {
  return fromMinorUnits(toMinorUnits(amount));
}

/**
 * Escala una tasa de cambio positiva a entero seguro con 4 decimales exactos (rate * 10_000).
 *
 * @param {number|string} rate
 * @returns {number}
 */
export function toRate4d(rate) {
  const scaled = scaleDecimalToSafeInt(rate, 4);
  if (scaled <= 0) {
    throw new RangeError('La tasa BCV / cambio debe ser estrictamente mayor a cero.');
  }
  return scaled;
}

/**
 * Convierte unidades menores (centavos USD o céntimos BS) a centavos USD usando BigInt half-up.
 *
 * @param {number} minorUnits
 * @param {'USD'|'BS'} moneda
 * @param {number} [rate4d] Tasa escalada por 10_000 (obligatoria si moneda === 'BS')
 * @returns {number}
 */
export function toUsdCents(minorUnits, moneda, rate4d) {
  if (typeof minorUnits !== 'number' || !Number.isSafeInteger(minorUnits)) {
    throw new RangeError('minorUnits debe ser un entero seguro.');
  }
  if (moneda !== 'USD' && moneda !== 'BS') {
    throw new RangeError(`Moneda no soportada: "${moneda}". Use 'USD' o 'BS'.`);
  }
  if (moneda === 'USD') {
    return minorUnits === 0 ? 0 : minorUnits;
  }
  if (typeof rate4d !== 'number' || !Number.isSafeInteger(rate4d) || rate4d <= 0) {
    throw new RangeError('rate4d debe ser un entero seguro mayor a cero para convertir BS a USD.');
  }
  if (minorUnits === 0) {
    return 0;
  }

  const negative = minorUnits < 0;
  const absMinor = BigInt(negative ? -minorUnits : minorUnits);
  const div = BigInt(rate4d);
  const usdAbs = (absMinor * 10_000n + div / 2n) / div;

  if (usdAbs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('El equivalente en centavos USD excede Number.MAX_SAFE_INTEGER.');
  }

  const num = Number(usdAbs);
  return num === 0 ? 0 : negative ? -num : num;
}

/**
 * Convierte centavos USD a céntimos BS usando tasa escalada rate4d con BigInt half-up.
 *
 * @param {number} usdCents
 * @param {number} rate4d
 * @returns {number}
 */
export function toVesCents(usdCents, rate4d) {
  if (typeof usdCents !== 'number' || !Number.isSafeInteger(usdCents)) {
    throw new RangeError('usdCents debe ser un entero seguro.');
  }
  if (typeof rate4d !== 'number' || !Number.isSafeInteger(rate4d) || rate4d <= 0) {
    throw new RangeError('rate4d debe ser un entero seguro mayor a cero.');
  }
  if (usdCents === 0) {
    return 0;
  }

  const negative = usdCents < 0;
  const absUsd = BigInt(negative ? -usdCents : usdCents);
  const vesAbs = (absUsd * BigInt(rate4d) + 5_000n) / 10_000n;

  if (vesAbs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('El equivalente en céntimos BS excede Number.MAX_SAFE_INTEGER.');
  }

  const num = Number(vesAbs);
  return num === 0 ? 0 : negative ? -num : num;
}

/**
 * Calcula un porcentaje sobre centavos con redondeo half-up exacto vía BigInt.
 * Escala pct a 4 decimales para soportar tasas fiscales (16, 75, 100, 1, 2, 3, 5, etc.).
 *
 * @param {number} baseCents
 * @param {number|string} pct
 * @returns {number}
 */
export function calcPctOfCents(baseCents, pct) {
  if (typeof baseCents !== 'number' || !Number.isSafeInteger(baseCents)) {
    throw new RangeError('baseCents debe ser un entero seguro.');
  }
  const pct4d = scaleDecimalToSafeInt(pct, 4);
  if (baseCents === 0 || pct4d === 0) {
    return 0;
  }

  const negative = (baseCents < 0) !== (pct4d < 0);
  const absBase = BigInt(Math.abs(baseCents));
  const absPct4d = BigInt(Math.abs(pct4d));
  const resAbs = (absBase * absPct4d + 500_000n) / 1_000_000n;

  if (resAbs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('El porcentaje calculado excede Number.MAX_SAFE_INTEGER.');
  }

  const num = Number(resAbs);
  return num === 0 ? 0 : negative ? -num : num;
}

/**
 * Parsea un campo monetario opcional: si está vacío (undefined, null o string en blanco)
 * devuelve defaultValue; de lo contrario valida número finito y redondea a 2 decimales.
 *
 * @template T
 * @param {unknown} value
 * @param {T} defaultValue
 * @returns {number|T}
 */
export function parseOptionalMoney(value, defaultValue) {
  if (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return defaultValue;
  }
  return roundMoney(value);
}

/**
 * Genera un identificador único criptográfico con prefijo (prohibido Math.random).
 *
 * @param {string} prefix
 * @returns {string}
 */
export function generateEntityId(prefix) {
  const cleanPrefix = String(prefix ?? '').trim();
  if (!cleanPrefix) {
    throw new RangeError('El prefijo es obligatorio en generateEntityId.');
  }

  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${cleanPrefix}-${globalThis.crypto.randomUUID()}`;
  }

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    return `${cleanPrefix}-${uuid}`;
  }

  throw new Error('Web Crypto API no disponible para generar identificador seguro.');
}

/**
 * Normaliza strings ISO, instancias Date, objetos Timestamp de Firestore (.toDate())
 * o estructuras { seconds, nanoseconds } a un string ISO ordenable lexicográficamente.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeTimestampSortKey(value) {
  if (!value) return '';

  if (typeof value === 'string') {
    return value.trim();
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }

  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const d = value.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
      } catch {
        return '';
      }
    }

    const secs =
      typeof value.seconds === 'number'
        ? value.seconds
        : typeof value._seconds === 'number'
        ? value._seconds
        : null;

    if (secs !== null && Number.isFinite(secs)) {
      const nanos =
        typeof value.nanoseconds === 'number'
          ? value.nanoseconds
          : typeof value._nanoseconds === 'number'
          ? value._nanoseconds
          : 0;
      const ms = secs * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1e6);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString();
    }
  }

  return '';
}
