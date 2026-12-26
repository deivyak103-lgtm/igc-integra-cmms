import { db } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  calcPctOfCents,
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  normalizeTimestampSortKey,
  parseOptionalMoney,
  roundMoney,
  toMinorUnits,
  toRate4d,
  toUsdCents,
  toVesCents
} from '../domain/finance/treasuryMath';

export const ACCOUNT_TYPES = {
  CAJA_USD: { label: 'Caja Principal Efectivo USD', monedaDefault: 'USD', orden: 1 },
  CAJA_BS: { label: 'Caja Principal Efectivo Bs', monedaDefault: 'BS', orden: 2 },
  BANCO_BS: { label: 'Bancos Nacionales en Bs', monedaDefault: 'BS', orden: 3 },
  CUSTODIA_ACCIONISTA: { label: 'Custodia de Accionistas', monedaDefault: 'USD', orden: 4 },
  PLATAFORMA_DIGITAL: { label: 'Billeteras / Plataformas Digitales', monedaDefault: 'USD', orden: 5 }
};

export const BUDGET_STATES = [
  'EMITIDO',
  'APROBADO',
  'EN_EJECUCION',
  'EJECUTADO',
  'FACTURADO',
  'COBRADO_TOTAL',
  'RECHAZADO',
  'ANULADO'
];

export const DEFAULT_ACCOUNTS_V3 = [
  {
    id: 'cta-caja-usd-principal',
    nombre: 'Caja Principal Efectivo (USD)',
    tipo: 'CAJA_USD',
    moneda: 'USD',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'Fondo físico corporativo en divisas',
    baseMinimaUsd: 4000,
    activa: true
  },
  {
    id: 'cta-caja-bs-principal',
    nombre: 'Caja Principal Efectivo (Bs)',
    tipo: 'CAJA_BS',
    moneda: 'BS',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'Efectivo físico corporativo en bolívares',
    activa: true
  },
  {
    id: 'cta-bco-venezuela',
    nombre: 'Banco de Venezuela (Cuenta Corriente)',
    tipo: 'BANCO_BS',
    moneda: 'BS',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'RIF J-507899632',
    activa: true
  },
  {
    id: 'cta-bco-mercantil',
    nombre: 'Banco Mercantil (Cuenta Corriente)',
    tipo: 'BANCO_BS',
    moneda: 'BS',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'RIF J-507899632',
    activa: true
  },
  {
    id: 'cta-custodia-deivy',
    nombre: 'Custodia — Ing. Deivy Meléndez',
    tipo: 'CUSTODIA_ACCIONISTA',
    moneda: 'USD',
    titular: 'Ing. Deivy Meléndez',
    detalle: 'Presidente / CEO',
    activa: true
  },
  {
    id: 'cta-custodia-jesus-diaz',
    nombre: 'Custodia — Ing. Jesús Díaz',
    tipo: 'CUSTODIA_ACCIONISTA',
    moneda: 'USD',
    titular: 'Ing. Jesús Díaz',
    detalle: 'Director Técnico',
    activa: true
  },
  {
    id: 'cta-custodia-jesus-ramos',
    nombre: 'Custodia — Jesús Ramos',
    tipo: 'CUSTODIA_ACCIONISTA',
    moneda: 'USD',
    titular: 'Jesús Ramos',
    detalle: 'Socio / Coordinador',
    activa: true
  },
  {
    id: 'cta-plat-binance',
    nombre: 'Binance Corporativo (USDT)',
    tipo: 'PLATAFORMA_DIGITAL',
    moneda: 'USD',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'Stablecoin USDT',
    activa: true
  },
  {
    id: 'cta-plat-digital',
    nombre: 'Billetera Digital / Zelle / Zinli USD',
    tipo: 'PLATAFORMA_DIGITAL',
    moneda: 'USD',
    titular: 'IGC INTEGRA, C.A.',
    detalle: 'Divisas electrónicas',
    activa: true
  }
];

const VALID_MOVEMENT_TYPES = ['SALDO_INICIAL', 'INGRESO', 'EGRESO', 'TRANSFERENCIA'];
const VALID_CURRENCIES = ['USD', 'BS'];
const VALID_SENIAT_DOC_TYPES = ['FACTURA', 'NOTA_CREDITO', 'NOTA_DEBITO'];
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,100}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDateISO(dateStr) {
  if (typeof dateStr !== 'string' || !ISO_DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function sortTreasuryAccounts(lista) {
  return [...lista].sort((a, b) => {
    const oa = ACCOUNT_TYPES[a.tipo]?.orden || 99;
    const ob = ACCOUNT_TYPES[b.tipo]?.orden || 99;
    if (oa !== ob) return oa - ob;
    return String(a.nombre || '').localeCompare(String(b.nombre || ''));
  });
}

function safeMinorUnitsOrZero(val) {
  if (val === undefined || val === null || val === '') return 0;
  try {
    return toMinorUnits(val);
  } catch {
    return 0;
  }
}

// ============================================================================
// 0. TASA BCV OFICIAL (SIN VALORES FANTASMA)
// ============================================================================
export const getTasaBcvActual = async () => {
  const snap = await getDoc(doc(db, 'igc_config', 'tesoreria_general'));
  if (!snap.exists()) {
    return null;
  }
  const raw = snap.data()?.tasaBCV;
  if (
    raw === null ||
    raw === undefined ||
    (typeof raw === 'string' && raw.trim() === '') ||
    typeof raw === 'boolean'
  ) {
    return null;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return num;
  }
  return null;
};

export const saveTasaBcvActual = async (nuevaTasa, usuarioActivo = null) => {
  if (
    nuevaTasa === null ||
    nuevaTasa === undefined ||
    (typeof nuevaTasa === 'string' && nuevaTasa.trim() === '') ||
    typeof nuevaTasa === 'boolean'
  ) {
    throw new Error('Ingresa una tasa BCV válida mayor a 0.');
  }
  const tasa = Number(nuevaTasa);
  if (!Number.isFinite(tasa) || tasa <= 0) {
    throw new Error('Ingresa una tasa BCV válida mayor a 0.');
  }
  toRate4d(nuevaTasa);

  await setDoc(
    doc(db, 'igc_config', 'tesoreria_general'),
    {
      tasaBCV: tasa,
      tasaActualizadaAt: new Date().toISOString(),
      tasaActualizadaAtServer: serverTimestamp(),
      tasaActualizadaPor: usuarioActivo?.email || '',
      tasaActualizadaPorUid: usuarioActivo?.uid || ''
    },
    { merge: true }
  );
  return tasa;
};

export const getBaseMinimaUsd = (cuentas = []) => {
  if (!Array.isArray(cuentas) || cuentas.length === 0) {
    return 0;
  }
  let totalCents = 0;
  for (const c of cuentas) {
    if (!c || c.activa === false || c.tipo !== 'CAJA_USD') continue;
    if (c.baseMinimaUsd === undefined || c.baseMinimaUsd === null || c.baseMinimaUsd === '') {
      continue;
    }
    try {
      const cents = toMinorUnits(c.baseMinimaUsd);
      if (cents > 0) {
        totalCents += cents;
      }
    } catch {
      // Ignorar campo malformado individual
    }
  }
  return fromMinorUnits(totalCents);
};

// ============================================================================
// 1. GESTIÓN DE CUENTAS DE TESORERÍA (tesoreria_cuentas — LECTURA PURA)
// ============================================================================
export const getTreasuryAccountsV3 = async () => {
  const snap = await getDocs(collection(db, 'tesoreria_cuentas'));
  const lista = [];
  snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
  return sortTreasuryAccounts(lista);
};

export const seedDefaultTreasuryAccountsV3 = async () => {
  const existentes = await getTreasuryAccountsV3();
  if (existentes.length > 0) {
    return existentes;
  }

  const batch = writeBatch(db);
  const ahora = new Date().toISOString();
  const creadas = DEFAULT_ACCOUNTS_V3.map((c) => {
    const payload = {
      id: c.id,
      nombre: c.nombre,
      tipo: c.tipo,
      moneda: c.moneda,
      titular: c.titular,
      detalle: c.detalle,
      activa: c.activa !== false,
      createdAt: ahora,
      updatedAt: ahora,
      createdAtServer: serverTimestamp(),
      updatedAtServer: serverTimestamp()
    };
    if (c.tipo === 'CAJA_USD') {
      payload.baseMinimaUsd = roundMoney(c.baseMinimaUsd ?? 4000);
    }
    batch.set(doc(db, 'tesoreria_cuentas', c.id), payload, { merge: true });
    return payload;
  });

  await batch.commit();
  return sortTreasuryAccounts(creadas);
};

export const saveTreasuryAccountV3 = async (cuenta) => {
  const nombre = String(cuenta?.nombre || '').trim();
  if (!nombre) {
    throw new Error('El nombre de la cuenta es obligatorio.');
  }

  const tipo = String(cuenta?.tipo || '').trim();
  if (!Object.prototype.hasOwnProperty.call(ACCOUNT_TYPES, tipo)) {
    throw new Error(`Tipo de cuenta inválido: "${tipo}".`);
  }

  const moneda = String(cuenta?.moneda || '').trim().toUpperCase();
  if (!VALID_CURRENCIES.includes(moneda)) {
    throw new Error(`Moneda de cuenta inválida: "${moneda}". Use USD o BS.`);
  }

  let baseMinimaFinal;
  if (tipo === 'CAJA_USD') {
    const rawBase = cuenta?.baseMinimaUsd ?? 0;
    let baseCents;
    try {
      baseCents = toMinorUnits(rawBase);
    } catch {
      throw new Error('La base mínima en USD debe ser un monto numérico válido mayor o igual a 0.');
    }
    if (baseCents < 0) {
      throw new Error('La base mínima en USD no puede ser negativa.');
    }
    baseMinimaFinal = fromMinorUnits(baseCents);
  }

  const esNueva = !cuenta?.id || !String(cuenta.id).trim();
  const id = esNueva ? generateEntityId('cta') : String(cuenta.id).trim();
  const ahora = new Date().toISOString();

  const payload = {
    id,
    nombre,
    tipo,
    moneda,
    titular: String(cuenta?.titular || 'IGC INTEGRA, C.A.').trim(),
    detalle: String(cuenta?.detalle || '').trim(),
    activa: cuenta?.activa !== false,
    updatedAt: ahora,
    updatedAtServer: serverTimestamp()
  };

  if (esNueva) {
    payload.createdAt = ahora;
    payload.createdAtServer = serverTimestamp();
  }

  if (tipo === 'CAJA_USD') {
    payload.baseMinimaUsd = baseMinimaFinal;
  }

  await setDoc(doc(db, 'tesoreria_cuentas', id), payload, { merge: true });
  return payload;
};

// ============================================================================
// 2. MOVIMIENTOS CONTABLES TRANSACCIONALES CON TASA BCV CONGELADA
// ============================================================================
export const getTreasuryMovementsV3 = async () => {
  const snap = await getDocs(collection(db, 'tesoreria_movimientos'));
  const lista = [];
  snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
  return lista.sort((a, b) => {
    const fa = String(a.fecha || '');
    const fb = String(b.fecha || '');
    if (fa !== fb) {
      return fb.localeCompare(fa);
    }
    const ta = normalizeTimestampSortKey(a.createdAtServer || a.createdAt);
    const tb = normalizeTimestampSortKey(b.createdAtServer || b.createdAt);
    return tb.localeCompare(ta);
  });
};

export const registerTreasuryMovementV3 = async ({
  tipo,
  fecha,
  cuentaId,
  cuentaDestinoId = '',
  moneda = 'USD',
  monedaDestino = '',
  montoOriginal,
  montoDestino = 0,
  tasaBcvAplicada = null,
  categoria = '',
  concepto = '',
  referencia = '',
  vinculadoPresupuesto = false,
  presupuestoId = '',
  presupuestoCodigo = '',
  clienteNombre = '',
  tipoPago = 'OTRO',
  idempotencyKey = null,
  usuarioActivo = null
} = {}) => {
  if (!VALID_MOVEMENT_TYPES.includes(tipo)) {
    throw new Error(
      `Tipo de movimiento inválido: "${tipo}". Permitidos: ${VALID_MOVEMENT_TYPES.join(', ')}.`
    );
  }

  const cuentaOrigClean = String(cuentaId || '').trim();
  if (!cuentaOrigClean) {
    throw new Error('Debes seleccionar una cuenta origen válida.');
  }

  const fechaFinal = fecha ? String(fecha).trim() : hoyCaracasISO();
  if (!isValidCalendarDateISO(fechaFinal)) {
    throw new Error(`Fecha contable inválida: "${fechaFinal}". Use formato real YYYY-MM-DD.`);
  }

  const monedaClean = String(moneda || '').trim().toUpperCase();
  if (!VALID_CURRENCIES.includes(monedaClean)) {
    throw new Error(`Moneda inválida: "${moneda}". Use USD o BS.`);
  }

  let montoCents;
  try {
    montoCents = toMinorUnits(montoOriginal);
  } catch {
    throw new Error('El monto del movimiento debe ser un número válido mayor a cero.');
  }
  if (montoCents <= 0) {
    throw new Error('El monto debe ser mayor a cero.');
  }

  const conceptoClean = String(concepto || '').trim();
  if (!conceptoClean) {
    throw new Error('Indica un concepto o descripción para el asiento.');
  }

  const cuentaDestClean = tipo === 'TRANSFERENCIA' ? String(cuentaDestinoId || '').trim() : '';
  if (tipo === 'TRANSFERENCIA') {
    if (!cuentaDestClean || cuentaDestClean === cuentaOrigClean) {
      throw new Error('Selecciona una cuenta destino diferente a la cuenta origen.');
    }
  }

  const tieneIdempotencyKey =
    idempotencyKey !== null &&
    idempotencyKey !== undefined &&
    String(idempotencyKey) !== '';
  let idemStr = '';
  if (tieneIdempotencyKey) {
    idemStr = String(idempotencyKey);
    if (!IDEMPOTENCY_KEY_REGEX.test(idemStr)) {
      throw new Error(
        'idempotencyKey inválido: debe tener entre 8 y 100 caracteres (A-Z, a-z, 0-9, _ o -).'
      );
    }
  }

  const movId = tieneIdempotencyKey ? `mov-idem-${idemStr}` : generateEntityId('mov');

  const tieneVinculo = Boolean(vinculadoPresupuesto && String(presupuestoId || '').trim());
  const presIdClean = tieneVinculo ? String(presupuestoId).trim() : '';
  let presRef = null;
  if (tieneVinculo) {
    if (presIdClean.startsWith('m6-')) {
      presRef = doc(db, 'budgets', presIdClean.slice(3));
    } else if (presIdClean.startsWith('m12-')) {
      presRef = doc(db, 'salesQuotes', presIdClean.slice(4));
    } else {
      presRef = doc(db, 'presupuestos_maestro', presIdClean);
    }
  }

  return runTransaction(db, async (tx) => {
    const movRef = doc(db, 'tesoreria_movimientos', movId);

    // 1. LECTURAS TRANSACCIONALES ESTRICTAMENTE ANTES DE ESCRIBIR
    if (tieneIdempotencyKey) {
      const existingSnap = await tx.get(movRef);
      if (existingSnap.exists()) {
        return {
          ...existingSnap.data(),
          id: existingSnap.id,
          _idempotentReplay: true
        };
      }
    }

    const configSnap = await tx.get(doc(db, 'igc_config', 'tesoreria_general'));
    const ctaOrigSnap = await tx.get(doc(db, 'tesoreria_cuentas', cuentaOrigClean));
    const ctaDestSnap =
      tipo === 'TRANSFERENCIA'
        ? await tx.get(doc(db, 'tesoreria_cuentas', cuentaDestClean))
        : null;
    const presSnap = presRef ? await tx.get(presRef) : null;

    // 2. VALIDACIONES DE NEGOCIO Y PERÍODO CONTABLE
    const lockedBeforeDate = configSnap.exists()
      ? String(configSnap.data()?.lockedBeforeDate || '').trim()
      : '';
    if (lockedBeforeDate && fechaFinal <= lockedBeforeDate) {
      throw new Error(
        `El período contable hasta ${lockedBeforeDate} está cerrado. No se permiten asientos con fecha ${fechaFinal}.`
      );
    }

    if (!ctaOrigSnap.exists()) {
      throw new Error('La cuenta origen seleccionada no existe en Tesorería.');
    }
    const cuentaOrig = ctaOrigSnap.data() || {};
    if (cuentaOrig.activa === false) {
      throw new Error('La cuenta origen seleccionada se encuentra inactiva.');
    }
    if (cuentaOrig.moneda !== monedaClean) {
      throw new Error(
        `La moneda del movimiento (${monedaClean}) no coincide con la moneda de la cuenta (${cuentaOrig.moneda}).`
      );
    }

    let monedaDestFinal = '';
    if (tipo === 'TRANSFERENCIA') {
      if (!ctaDestSnap || !ctaDestSnap.exists()) {
        throw new Error('La cuenta destino seleccionada no existe en Tesorería.');
      }
      const cuentaDest = ctaDestSnap.data() || {};
      if (cuentaDest.activa === false) {
        throw new Error('La cuenta destino seleccionada se encuentra inactiva.');
      }
      const monedaDestInput = String(monedaDestino || '').trim().toUpperCase();
      monedaDestFinal = monedaDestInput || cuentaDest.moneda;
      if (!VALID_CURRENCIES.includes(monedaDestFinal) || monedaDestFinal !== cuentaDest.moneda) {
        throw new Error(
          `La moneda destino (${monedaDestFinal}) no coincide con la moneda de la cuenta destino (${cuentaDest.moneda}).`
        );
      }
    }

    if (tieneVinculo) {
      if (!presSnap || !presSnap.exists()) {
        throw new Error('El presupuesto vinculado no existe.');
      }
      const presData = presSnap.data() || {};
      const estPres = normalizeState(
        presData.estado ?? presData.estadoComercial ?? presData.estadoCotizacion ?? 'EMITIDO'
      );
      if (estPres === 'ANULADO' || estPres === 'RECHAZADO') {
        throw new Error(
          `No se pueden vincular movimientos a un presupuesto en estado ${estPres}.`
        );
      }
    }

    // 3. CÁLCULOS ARITMÉTICOS EXACTOS EN CENTAVOS + BIGINT
    const requiereTasa =
      monedaClean === 'BS' || (tipo === 'TRANSFERENCIA' && monedaDestFinal === 'BS');

    let rate4d = 10_000;
    let tasaFinal = 1;
    if (requiereTasa) {
      if (
        tasaBcvAplicada === null ||
        tasaBcvAplicada === undefined ||
        (typeof tasaBcvAplicada === 'string' && tasaBcvAplicada.trim() === '')
      ) {
        throw new Error('Debes indicar la tasa BCV vigente para movimientos en bolívares.');
      }
      try {
        rate4d = toRate4d(tasaBcvAplicada);
      } catch {
        throw new Error('La tasa BCV aplicada debe ser un número válido estrictamente mayor a 0.');
      }
      tasaFinal = Number(tasaBcvAplicada);
    }

    const equivalenteUsdCents = toUsdCents(montoCents, monedaClean, rate4d);
    let montoDestCents = 0;
    let equivalenteUsdDestinoCents = 0;
    let diffRealizadoCents = 0;

    if (tipo === 'TRANSFERENCIA') {
      if (monedaClean === monedaDestFinal) {
        montoDestCents = montoCents;
        equivalenteUsdDestinoCents = equivalenteUsdCents;
        diffRealizadoCents = 0;
      } else {
        const tieneMontoDestInformado =
          montoDestino !== undefined &&
          montoDestino !== null &&
          !(typeof montoDestino === 'string' && montoDestino.trim() === '') &&
          Number(montoDestino) !== 0;

        if (tieneMontoDestInformado) {
          try {
            montoDestCents = toMinorUnits(montoDestino);
          } catch {
            throw new Error('El monto recibido en destino es inválido.');
          }
          if (montoDestCents <= 0) {
            throw new Error('El monto recibido en destino debe ser mayor a cero.');
          }
        } else if (monedaClean === 'USD' && monedaDestFinal === 'BS') {
          montoDestCents = toVesCents(montoCents, rate4d);
        } else {
          montoDestCents = toUsdCents(montoCents, 'BS', rate4d);
        }

        if (montoDestCents <= 0) {
          throw new Error('El monto convertido para la cuenta destino debe ser mayor a cero.');
        }

        equivalenteUsdDestinoCents = toUsdCents(montoDestCents, monedaDestFinal, rate4d);
        diffRealizadoCents = equivalenteUsdDestinoCents - equivalenteUsdCents;
      }
    }

    const payload = {
      id: movId,
      tipo,
      fecha: fechaFinal,
      cuentaId: cuentaOrigClean,
      cuentaDestinoId: tipo === 'TRANSFERENCIA' ? cuentaDestClean : '',
      moneda: monedaClean,
      monedaDestino: tipo === 'TRANSFERENCIA' ? monedaDestFinal : '',
      montoOriginal: fromMinorUnits(montoCents),
      montoDestino: tipo === 'TRANSFERENCIA' ? fromMinorUnits(montoDestCents) : 0,
      tasaBcvAplicada: tasaFinal,
      equivalenteUsd: fromMinorUnits(equivalenteUsdCents),
      equivalenteUsdDestino:
        tipo === 'TRANSFERENCIA' ? fromMinorUnits(equivalenteUsdDestinoCents) : 0,
      diferencialCambiarioRealizadoUsd:
        tipo === 'TRANSFERENCIA' ? fromMinorUnits(diffRealizadoCents) : 0,
      categoria: String(
        categoria ||
          (tipo === 'SALDO_INICIAL'
            ? 'Saldo Inicial / Apertura'
            : tipo === 'TRANSFERENCIA'
            ? 'Transferencia Interna'
            : 'General')
      ).trim(),
      concepto: conceptoClean,
      referencia: String(referencia || '').trim(),
      vinculadoPresupuesto: tieneVinculo,
      presupuestoId: tieneVinculo ? presIdClean : '',
      presupuestoCodigo: tieneVinculo ? String(presupuestoCodigo || '').trim() : '',
      clienteNombre: String(clienteNombre || '').trim(),
      tipoPago: tieneVinculo ? tipoPago : 'OTRO',
      usuarioUid: usuarioActivo?.uid || '',
      usuarioNombre: usuarioActivo?.nombre || 'Usuario Activo',
      usuarioEmail: usuarioActivo?.email || '',
      anulado: false,
      createdAt: new Date().toISOString(),
      createdAtServer: serverTimestamp()
    };

    if (tieneIdempotencyKey) {
      payload.idempotencyKey = idemStr;
    }

    tx.set(movRef, payload);
    return payload;
  });
};

export const annulTreasuryMovementV3 = async (movId, usuarioActivo = null, motivo = '') => {
  const idClean = String(movId || '').trim();
  if (!idClean) {
    throw new Error('Identificador de movimiento inválido.');
  }

  const motivoClean = String(motivo || '').trim();
  if (motivoClean.length < 10) {
    throw new Error('El motivo de anulación es obligatorio y debe tener al menos 10 caracteres.');
  }

  const resultado = await runTransaction(db, async (tx) => {
    const movRef = doc(db, 'tesoreria_movimientos', idClean);
    const configRef = doc(db, 'igc_config', 'tesoreria_general');

    const movSnap = await tx.get(movRef);
    const configSnap = await tx.get(configRef);

    if (!movSnap.exists()) {
      throw new Error('El movimiento contable a anular no existe.');
    }

    const mov = movSnap.data() || {};
    if (mov.anulado === true) {
      throw new Error('Este movimiento ya se encuentra anulado.');
    }

    const lockedBeforeDate = configSnap.exists()
      ? String(configSnap.data()?.lockedBeforeDate || '').trim()
      : '';
    if (lockedBeforeDate && mov.fecha && String(mov.fecha) <= lockedBeforeDate) {
      throw new Error(
        `No se puede anular un movimiento en período fiscal cerrado (<= ${lockedBeforeDate}).`
      );
    }

    const updateFields = {
      anulado: true,
      motivoAnulacion: motivoClean,
      anuladoPorUid: usuarioActivo?.uid || '',
      anuladoPor: usuarioActivo?.email || usuarioActivo?.nombre || 'Usuario',
      anuladoAt: new Date().toISOString(),
      anuladoAtServer: serverTimestamp()
    };

    tx.update(movRef, updateFields);
    return { ...mov, id: idClean, ...updateFields };
  });

  if (typeof globalThis.window?.registrarAuditoriaIGC === 'function') {
    try {
      await globalThis.window.registrarAuditoriaIGC({
        modulo: 'Módulo 1 — Tesorería Multi-Caja v3',
        tipoRegistro: `Anulación de ${resultado.tipo || 'MOVIMIENTO'}`,
        codigo: idClean,
        nombre: resultado.concepto || idClean,
        detalle: `Monto: ${resultado.moneda || ''} ${resultado.montoOriginal ?? 0} | Motivo: ${motivoClean}`,
        usuario: usuarioActivo
      });
    } catch {
      // No interrumpir promesa principal si falla el registro secundario de auditoría
    }
  }

  return resultado;
};

// ============================================================================
// 3. MOTOR DE CÁLCULO CONTABLE RECONCILIADO AL CENTAVO
// ============================================================================
export const computeTreasurySnapshotV3 = (
  cuentas = [],
  movimientos = [],
  tasaBcvActual = null,
  presupuestos = []
) => {
  let currentRate4d = null;
  let tasaNormalizada = null;

  if (
    tasaBcvActual !== null &&
    tasaBcvActual !== undefined &&
    !(typeof tasaBcvActual === 'string' && tasaBcvActual.trim() === '') &&
    typeof tasaBcvActual !== 'boolean'
  ) {
    const numTasa = Number(tasaBcvActual);
    if (Number.isFinite(numTasa) && numTasa > 0) {
      try {
        currentRate4d = toRate4d(tasaBcvActual);
        tasaNormalizada = numTasa;
      } catch {
        currentRate4d = null;
        tasaNormalizada = null;
      }
    }
  }

  const tasaBcvValida = currentRate4d !== null;
  const alertasSet = new Set();
  const movimientosCuentaHuerfana = [];

  if (!tasaBcvValida) {
    alertasSet.add('TASA_BCV_NO_CONFIGURADA');
  }

  const saldosPorCuenta = {};
  for (const cta of cuentas || []) {
    if (!cta || !cta.id) continue;
    saldosPorCuenta[cta.id] = {
      ...cta,
      saldoInicialCents: 0,
      ingresosCents: 0,
      egresosCents: 0,
      transferenciasEntrantesCents: 0,
      transferenciasSalientesCents: 0,
      saldoActualCents: 0,
      costoHistoricoUsdCents: 0
    };
  }

  let ingresosOperativosUsdCents = 0;
  let egresosOperativosUsdCents = 0;
  let saldosInicialesUsdCents = 0;
  let diferencialCambiarioRealizadoCents = 0;

  const resolverEquivalenteUsdMovCents = (m, montoCents, monedaMov) => {
    if (m.equivalenteUsd !== undefined && m.equivalenteUsd !== null && m.equivalenteUsd !== '') {
      return safeMinorUnitsOrZero(m.equivalenteUsd);
    }
    if (monedaMov === 'USD') {
      return montoCents;
    }
    if (Number(m.tasaBcvAplicada) > 0) {
      try {
        return toUsdCents(montoCents, 'BS', toRate4d(m.tasaBcvAplicada));
      } catch {
        return 0;
      }
    }
    return 0;
  };

  for (const m of movimientos || []) {
    if (!m || m.anulado) continue;

    const montoCents = safeMinorUnitsOrZero(m.montoOriginal);
    const ctaOrig = saldosPorCuenta[m.cuentaId];
    const monedaOrig = String(m.moneda || ctaOrig?.moneda || 'USD').toUpperCase();
    const eqUsdCents = resolverEquivalenteUsdMovCents(m, montoCents, monedaOrig);

    if (m.tipo === 'SALDO_INICIAL') {
      if (!ctaOrig) {
        movimientosCuentaHuerfana.push({
          id: m.id,
          tipo: m.tipo,
          cuentaId: m.cuentaId || '',
          cuentaDestinoId: '',
          moneda: monedaOrig,
          montoOriginal: fromMinorUnits(montoCents),
          equivalenteUsd: fromMinorUnits(eqUsdCents)
        });
        alertasSet.add('MOVIMIENTO_CUENTA_HUERFANA');
        continue;
      }
      ctaOrig.saldoInicialCents += montoCents;
      ctaOrig.saldoActualCents += montoCents;
      ctaOrig.costoHistoricoUsdCents += eqUsdCents;
      saldosInicialesUsdCents += eqUsdCents;
    } else if (m.tipo === 'INGRESO') {
      if (!ctaOrig) {
        movimientosCuentaHuerfana.push({
          id: m.id,
          tipo: m.tipo,
          cuentaId: m.cuentaId || '',
          cuentaDestinoId: '',
          moneda: monedaOrig,
          montoOriginal: fromMinorUnits(montoCents),
          equivalenteUsd: fromMinorUnits(eqUsdCents)
        });
        alertasSet.add('MOVIMIENTO_CUENTA_HUERFANA');
        continue;
      }
      ctaOrig.ingresosCents += montoCents;
      ctaOrig.saldoActualCents += montoCents;
      ctaOrig.costoHistoricoUsdCents += eqUsdCents;
      ingresosOperativosUsdCents += eqUsdCents;
    } else if (m.tipo === 'EGRESO') {
      if (!ctaOrig) {
        movimientosCuentaHuerfana.push({
          id: m.id,
          tipo: m.tipo,
          cuentaId: m.cuentaId || '',
          cuentaDestinoId: '',
          moneda: monedaOrig,
          montoOriginal: fromMinorUnits(montoCents),
          equivalenteUsd: fromMinorUnits(eqUsdCents)
        });
        alertasSet.add('MOVIMIENTO_CUENTA_HUERFANA');
        continue;
      }
      ctaOrig.egresosCents += montoCents;
      ctaOrig.saldoActualCents -= montoCents;
      ctaOrig.costoHistoricoUsdCents -= eqUsdCents;
      egresosOperativosUsdCents += eqUsdCents;
    } else if (m.tipo === 'TRANSFERENCIA') {
      const ctaDest = saldosPorCuenta[m.cuentaDestinoId];
      if (!ctaOrig || !ctaDest) {
        movimientosCuentaHuerfana.push({
          id: m.id,
          tipo: m.tipo,
          cuentaId: m.cuentaId || '',
          cuentaDestinoId: m.cuentaDestinoId || '',
          moneda: monedaOrig,
          montoOriginal: fromMinorUnits(montoCents),
          equivalenteUsd: fromMinorUnits(eqUsdCents)
        });
        alertasSet.add('MOVIMIENTO_CUENTA_HUERFANA');
        continue;
      }

      const monedaDest = String(m.monedaDestino || ctaDest.moneda || monedaOrig).toUpperCase();
      const esMultimoneda = monedaOrig !== monedaDest;

      let montoDestCents = 0;
      if (esMultimoneda) {
        const tieneDestino =
          m.montoDestino !== undefined &&
          m.montoDestino !== null &&
          !(typeof m.montoDestino === 'string' && m.montoDestino.trim() === '');
        if (!tieneDestino) {
          alertasSet.add('TRANSFERENCIA_MULTIMONEDA_SIN_DESTINO');
          continue;
        }
        montoDestCents = safeMinorUnitsOrZero(m.montoDestino);
        if (montoDestCents <= 0) {
          alertasSet.add('TRANSFERENCIA_MULTIMONEDA_SIN_DESTINO');
          continue;
        }
      } else {
        const rawDest = safeMinorUnitsOrZero(m.montoDestino);
        montoDestCents = rawDest > 0 ? rawDest : montoCents;
      }

      let eqUsdDestinoCents;
      const tieneEqUsdDest =
        m.equivalenteUsdDestino !== undefined &&
        m.equivalenteUsdDestino !== null &&
        !(typeof m.equivalenteUsdDestino === 'string' && m.equivalenteUsdDestino.trim() === '');

      if (tieneEqUsdDest) {
        eqUsdDestinoCents = safeMinorUnitsOrZero(m.equivalenteUsdDestino);
      } else if (!esMultimoneda && montoDestCents === montoCents) {
        eqUsdDestinoCents = eqUsdCents;
      } else if (monedaDest === 'USD') {
        eqUsdDestinoCents = montoDestCents;
      } else if (Number(m.tasaBcvAplicada) > 0) {
        try {
          eqUsdDestinoCents = toUsdCents(montoDestCents, 'BS', toRate4d(m.tasaBcvAplicada));
        } catch {
          eqUsdDestinoCents = eqUsdCents;
        }
      } else {
        eqUsdDestinoCents = eqUsdCents;
      }

      ctaOrig.transferenciasSalientesCents += montoCents;
      ctaOrig.saldoActualCents -= montoCents;
      ctaOrig.costoHistoricoUsdCents -= eqUsdCents;

      ctaDest.transferenciasEntrantesCents += montoDestCents;
      ctaDest.saldoActualCents += montoDestCents;
      ctaDest.costoHistoricoUsdCents += eqUsdDestinoCents;

      diferencialCambiarioRealizadoCents += eqUsdDestinoCents - eqUsdCents;
    }
  }

  const totalesGrupoCents = {
    CAJA_USD: 0,
    CAJA_BS_ORIGINAL: 0,
    CAJA_BS_USD: 0,
    BANCO_BS_ORIGINAL: 0,
    BANCO_BS_USD: 0,
    CUSTODIA_ACCIONISTA_USD: 0,
    PLATAFORMA_DIGITAL_USD: 0
  };

  let saldoCuentasInactivasUsdCents = 0;
  let variacionNoRealizadaActivasCents = 0;

  const cuentasCalculadas = Object.values(saldosPorCuenta).map((c) => {
    const esBs = c.moneda === 'BS';
    const eqUsdCents = esBs
      ? tasaBcvValida
        ? toUsdCents(c.saldoActualCents, 'BS', currentRate4d)
        : 0
      : c.saldoActualCents;

    if (c.activa !== false) {
      if (c.tipo === 'CAJA_USD') {
        totalesGrupoCents.CAJA_USD += eqUsdCents;
      } else if (c.tipo === 'CAJA_BS') {
        totalesGrupoCents.CAJA_BS_ORIGINAL += c.saldoActualCents;
        totalesGrupoCents.CAJA_BS_USD += eqUsdCents;
      } else if (c.tipo === 'BANCO_BS') {
        totalesGrupoCents.BANCO_BS_ORIGINAL += c.saldoActualCents;
        totalesGrupoCents.BANCO_BS_USD += eqUsdCents;
      } else if (c.tipo === 'CUSTODIA_ACCIONISTA') {
        totalesGrupoCents.CUSTODIA_ACCIONISTA_USD += eqUsdCents;
      } else if (c.tipo === 'PLATAFORMA_DIGITAL') {
        totalesGrupoCents.PLATAFORMA_DIGITAL_USD += eqUsdCents;
      }

      if (tasaBcvValida) {
        variacionNoRealizadaActivasCents += eqUsdCents - c.costoHistoricoUsdCents;
      }
    } else if (c.saldoActualCents !== 0) {
      saldoCuentasInactivasUsdCents += eqUsdCents;
      alertasSet.add('CUENTA_INACTIVA_CON_SALDO');
    }

    const {
      saldoInicialCents,
      ingresosCents,
      egresosCents,
      transferenciasEntrantesCents,
      transferenciasSalientesCents,
      saldoActualCents,
      costoHistoricoUsdCents,
      ...restCuenta
    } = c;

    return {
      ...restCuenta,
      saldoInicial: fromMinorUnits(saldoInicialCents),
      ingresos: fromMinorUnits(ingresosCents),
      egresos: fromMinorUnits(egresosCents),
      transferenciasEntrantes: fromMinorUnits(transferenciasEntrantesCents),
      transferenciasSalientes: fromMinorUnits(transferenciasSalientesCents),
      saldoActual: fromMinorUnits(saldoActualCents),
      costoHistoricoUsd: fromMinorUnits(costoHistoricoUsdCents),
      equivalenteUsd: fromMinorUnits(eqUsdCents)
    };
  });

  const liquidezTotalUsdCents =
    totalesGrupoCents.CAJA_USD +
    totalesGrupoCents.CAJA_BS_USD +
    totalesGrupoCents.BANCO_BS_USD +
    totalesGrupoCents.CUSTODIA_ACCIONISTA_USD +
    totalesGrupoCents.PLATAFORMA_DIGITAL_USD;

  const baseMinimaUsd = getBaseMinimaUsd(cuentas);
  const baseMinimaCents = toMinorUnits(baseMinimaUsd);
  const cajaFisicaUsdCents = totalesGrupoCents.CAJA_USD;

  const efectivoLibreCajaUsd = fromMinorUnits(Math.max(0, cajaFisicaUsdCents - baseMinimaCents));
  const deficitReservaCajaUsd = fromMinorUnits(Math.max(0, baseMinimaCents - cajaFisicaUsdCents));
  const liquidezLibreConsolidadaUsd = fromMinorUnits(
    Math.max(0, liquidezTotalUsdCents - baseMinimaCents)
  );
  const deficitReservaConsolidadoUsd = fromMinorUnits(
    Math.max(0, baseMinimaCents - liquidezTotalUsdCents)
  );

  const presupuestosEnriquecidos = enrichBudgetsWithTreasury(presupuestos, movimientos);
  const totalPorCobrarCents = presupuestosEnriquecidos
    .filter((p) => ['APROBADO', 'EN_EJECUCION', 'EJECUTADO', 'FACTURADO'].includes(p.estado))
    .reduce((acc, p) => acc + safeMinorUnitsOrZero(p.saldoPendienteUsd), 0);

  return {
    tasaBcvActual: tasaBcvValida ? tasaNormalizada : null,
    tasaBcvValida,
    cuentas: cuentasCalculadas,
    totalesGrupo: {
      cajaUsd: fromMinorUnits(totalesGrupoCents.CAJA_USD),
      cajaBs: fromMinorUnits(totalesGrupoCents.CAJA_BS_ORIGINAL),
      cajaBsUsd: fromMinorUnits(totalesGrupoCents.CAJA_BS_USD),
      bancosBs: fromMinorUnits(totalesGrupoCents.BANCO_BS_ORIGINAL),
      bancosBsUsd: fromMinorUnits(totalesGrupoCents.BANCO_BS_USD),
      custodiaUsd: fromMinorUnits(totalesGrupoCents.CUSTODIA_ACCIONISTA_USD),
      plataformasUsd: fromMinorUnits(totalesGrupoCents.PLATAFORMA_DIGITAL_USD)
    },
    liquidezTotalUsd: fromMinorUnits(liquidezTotalUsdCents),
    baseMinimaUsd,
    efectivoLibreCajaUsd,
    deficitReservaCajaUsd,
    liquidezLibreConsolidadaUsd,
    deficitReservaConsolidadoUsd,
    efectivoLibreUsd: efectivoLibreCajaUsd,
    deficitReservaUsd: deficitReservaCajaUsd,
    ingresosOperativosUsd: fromMinorUnits(ingresosOperativosUsdCents),
    egresosOperativosUsd: fromMinorUnits(egresosOperativosUsdCents),
    utilidadOperativaCajaUsd: fromMinorUnits(
      ingresosOperativosUsdCents - egresosOperativosUsdCents
    ),
    saldosInicialesUsd: fromMinorUnits(saldosInicialesUsdCents),
    diferencialCambiarioRealizadoUsd: fromMinorUnits(diferencialCambiarioRealizadoCents),
    variacionCambiariaNoRealizadaUsd: tasaBcvValida
      ? fromMinorUnits(variacionNoRealizadaActivasCents)
      : null,
    movimientosCuentaHuerfana,
    saldoCuentasInactivasUsd: fromMinorUnits(saldoCuentasInactivasUsdCents),
    alertasIntegridad: Array.from(alertasSet),
    totalPorCobrarUsd: fromMinorUnits(totalPorCobrarCents),
    presupuestosEnriquecidos
  };
};

// ============================================================================
// 4. PRESUPUESTOS MAESTROS UNIFICADOS (M6 + M12 + HISTÓRICOS + SENIAT)
// ============================================================================
export const normalizeState = (rawState = '') => {
  const s = String(rawState || '').toUpperCase().trim();
  if (s.includes('ANUL')) return 'ANULADO';
  if (s.includes('RECHAZ')) return 'RECHAZADO';
  if (s.includes('COBRADO') && s.includes('TOTAL')) return 'COBRADO_TOTAL';
  if (s.includes('FACTUR')) return 'FACTURADO';
  if (s.includes('EJECUTAD') || s.includes('TERMINAD') || s.includes('FINALIZ')) return 'EJECUTADO';
  if (s.includes('EJECUCI') || s.includes('CURSO') || s.includes('PROCESO')) return 'EN_EJECUCION';
  if (s.includes('APROB')) return 'APROBADO';
  return 'EMITIDO';
};

export const getMasterBudgetsV3 = async () => {
  const mapa = new Map();
  const legacyIdsVistos = new Set();
  const codigosVistos = new Set();

  // 1. Fuente primaria: presupuestos_maestro (propaga errores de red/permisos)
  const snapM = await getDocs(collection(db, 'presupuestos_maestro'));
  snapM.forEach((d) => {
    const item = { id: d.id, ...d.data() };
    mapa.set(d.id, item);
    if (item.legacySourceId) {
      legacyIdsVistos.add(String(item.legacySourceId).trim());
    }
    if (item.codigo) {
      codigosVistos.add(String(item.codigo).trim().toUpperCase());
    }
  });

  // 2. Sincronizar registros existentes de budgets (M6) y salesQuotes (M12) en O(n)
  const [snapB, snapS] = await Promise.all([
    getDocs(collection(db, 'budgets')).catch(() => null),
    getDocs(collection(db, 'salesQuotes')).catch(() => null)
  ]);

  if (snapB) {
    snapB.forEach((d) => {
      const b = d.data() || {};
      const codigo = String(b.codigoOferta || b.codigo || b.numero || d.id).trim();
      const codUpper = codigo.toUpperCase();
      if (legacyIdsVistos.has(d.id) || (codUpper && codigosVistos.has(codUpper))) {
        return;
      }
      legacyIdsVistos.add(d.id);
      if (codUpper) codigosVistos.add(codUpper);

      const subCents = safeMinorUnitsOrZero(b.subtotalUSD ?? b.subtotal ?? b.totalUSD ?? 0);
      const ivaCents = safeMinorUnitsOrZero(b.ivaUSD ?? b.iva ?? 0);
      const totRaw = b.totalUSD ?? b.total;
      const totCents =
        totRaw !== undefined && totRaw !== null && totRaw !== ''
          ? safeMinorUnitsOrZero(totRaw)
          : subCents + ivaCents;

      mapa.set(`m6-${d.id}`, {
        id: `m6-${d.id}`,
        legacySourceId: d.id,
        origen: 'SERVICIOS_APU',
        codigo,
        fechaEmision: b.fechaEmision || b.fecha || hoyCaracasISO(),
        clienteNombre: b.clienteNombre || b.cliente || b.sedeNombre || 'Cliente Sin Nombre',
        clienteRif: b.clienteRif || b.rif || '',
        titulo: b.tituloGeneralOferta || b.alcance || b.titulo || 'Propuesta de Servicios / APU',
        subtotalUsd: fromMinorUnits(subCents),
        ivaUsd: fromMinorUnits(ivaCents),
        totalUsd: fromMinorUnits(totCents),
        estado: normalizeState(b.estadoComercial || b.estado || 'EMITIDO'),
        esHistorico: false,
        sinDesgloseHistorico: false,
        cobradoPrevioUsd: 0,
        costoHistoricoEstimadoUsd: 0,
        facturasSeniat: Array.isArray(b.facturas) ? b.facturas : [],
        soloLecturaLegacy: true
      });
    });
  }

  if (snapS) {
    snapS.forEach((d) => {
      const q = d.data() || {};
      const codigo = String(q.codigoOferta || d.id).trim();
      const codUpper = codigo.toUpperCase();
      if (legacyIdsVistos.has(d.id) || (codUpper && codigosVistos.has(codUpper))) {
        return;
      }
      legacyIdsVistos.add(d.id);
      if (codUpper) codigosVistos.add(codUpper);

      const subCents = safeMinorUnitsOrZero(q.subtotalUSD ?? 0);
      const ivaCents = safeMinorUnitsOrZero(q.ivaUSD ?? 0);
      const totRaw = q.totalUSD;
      const totCents =
        totRaw !== undefined && totRaw !== null && totRaw !== ''
          ? safeMinorUnitsOrZero(totRaw)
          : subCents + ivaCents;
      const gananciaEstCents =
        q.gananciaNetaEstimadaUSD !== undefined
          ? safeMinorUnitsOrZero(q.gananciaNetaEstimadaUSD)
          : null;
      const costoEstCents =
        gananciaEstCents !== null ? Math.max(0, subCents - gananciaEstCents) : 0;

      mapa.set(`m12-${d.id}`, {
        id: `m12-${d.id}`,
        legacySourceId: d.id,
        origen: 'VENTA_EQUIPOS',
        codigo,
        fechaEmision: q.fechaEmision || hoyCaracasISO(),
        clienteNombre: q.clienteNombre || q.clinicaEmpresa || 'Cliente Ventas',
        clienteRif: q.rifCliente || '',
        titulo: q.tituloGeneralOferta || 'Cotización Venta de Equipos',
        subtotalUsd: fromMinorUnits(subCents),
        ivaUsd: fromMinorUnits(ivaCents),
        totalUsd: fromMinorUnits(totCents),
        estado: normalizeState(q.estadoCotizacion || 'EMITIDO'),
        esHistorico: false,
        sinDesgloseHistorico: false,
        cobradoPrevioUsd: 0,
        costoHistoricoEstimadoUsd: fromMinorUnits(costoEstCents),
        facturasSeniat: [],
        soloLecturaLegacy: true
      });
    });
  }

  return Array.from(mapa.values()).sort((a, b) =>
    String(b.fechaEmision || '').localeCompare(String(a.fechaEmision || ''))
  );
};

export const saveMasterBudgetV3 = async (budget, usuarioActivo = null) => {
  const codigo = String(budget?.codigo || '').trim().toUpperCase();
  const clienteNombre = String(budget?.clienteNombre || '').trim();
  if (!codigo) {
    throw new Error('El código o número de presupuesto es obligatorio.');
  }
  if (!clienteNombre) {
    throw new Error('El nombre del cliente es obligatorio.');
  }

  const esMaestroExistente = Boolean(
    budget?.id &&
      !String(budget.id).startsWith('m6-') &&
      !String(budget.id).startsWith('m12-')
  );
  const id = esMaestroExistente ? String(budget.id).trim() : generateEntityId('pres');

  // TODO Sprint 6 (Cloud Functions): reforzar unicidad estricta en servidor
  const dupSnap = await getDocs(
    query(collection(db, 'presupuestos_maestro'), where('codigo', '==', codigo))
  );
  let codigoDuplicado = false;
  dupSnap.forEach((d) => {
    if (d.id === id) return;
    const est = normalizeState(d.data()?.estado || 'EMITIDO');
    if (est !== 'ANULADO') {
      codigoDuplicado = true;
    }
  });
  if (codigoDuplicado) {
    throw new Error(`Ya existe un presupuesto activo con el código "${codigo}".`);
  }

  let subtotalCents;
  let cobradoPrevioCents;
  let costoEstCents;
  try {
    subtotalCents = toMinorUnits(budget?.subtotalUsd ?? 0);
    cobradoPrevioCents = toMinorUnits(budget?.cobradoPrevioUsd ?? 0);
    costoEstCents = toMinorUnits(budget?.costoHistoricoEstimadoUsd ?? 0);
  } catch {
    throw new Error('Los montos del presupuesto deben ser valores numéricos válidos.');
  }

  if (subtotalCents < 0 || cobradoPrevioCents < 0 || costoEstCents < 0) {
    throw new Error('Los montos del presupuesto no pueden ser negativos.');
  }

  const aplicaIva =
    budget?.aplicaIva !== undefined
      ? Boolean(budget.aplicaIva)
      : Number(budget?.ivaUsd || 0) > 0;

  const defaultIvaUsd = fromMinorUnits(calcPctOfCents(subtotalCents, 16));
  const ivaUsd = aplicaIva ? parseOptionalMoney(budget?.ivaUsd, defaultIvaUsd) : 0;
  const ivaCents = toMinorUnits(ivaUsd);
  if (ivaCents < 0) {
    throw new Error('El monto de IVA no puede ser negativo.');
  }

  const subtotalUsd = fromMinorUnits(subtotalCents);
  const totalUsd = fromMinorUnits(subtotalCents + ivaCents);

  const fechaEmision = budget?.fechaEmision
    ? String(budget.fechaEmision).trim()
    : hoyCaracasISO();
  if (!isValidCalendarDateISO(fechaEmision)) {
    throw new Error(`Fecha de emisión inválida: "${fechaEmision}". Use YYYY-MM-DD.`);
  }

  const ahora = new Date().toISOString();
  const payload = {
    id,
    legacySourceId: budget?.legacySourceId ? String(budget.legacySourceId).trim() : '',
    origen: budget?.origen || (budget?.esHistorico ? 'HISTORICO' : 'SERVICIOS_APU'),
    codigo,
    fechaEmision,
    clienteNombre,
    clienteRif: String(budget?.clienteRif || '').trim().toUpperCase(),
    titulo: String(budget?.titulo || 'Presupuesto de Ingeniería / Suministro').trim(),
    subtotalUsd,
    aplicaIva,
    ivaUsd,
    totalUsd,
    estado: normalizeState(budget?.estado || 'EMITIDO'),
    esHistorico: Boolean(budget?.esHistorico),
    sinDesgloseHistorico: Boolean(budget?.sinDesgloseHistorico),
    cobradoPrevioUsd: fromMinorUnits(cobradoPrevioCents),
    costoHistoricoEstimadoUsd: fromMinorUnits(costoEstCents),
    observaciones: String(budget?.observaciones || '').trim(),
    facturasSeniat: Array.isArray(budget?.facturasSeniat) ? budget.facturasSeniat : [],
    usuarioUid: usuarioActivo?.uid || budget?.usuarioUid || '',
    usuarioEmail: usuarioActivo?.email || budget?.usuarioEmail || '',
    updatedAt: ahora,
    updatedAtServer: serverTimestamp(),
    createdAt: budget?.createdAt || ahora
  };

  if (!esMaestroExistente) {
    payload.createdAtServer = serverTimestamp();
  }

  await setDoc(doc(db, 'presupuestos_maestro', id), payload, { merge: true });
  return payload;
};

export const addSeniatInvoiceToBudgetV3 = async (budget, invoiceData, usuarioActivo = null) => {
  if (!budget) {
    throw new Error('Selecciona un presupuesto válido.');
  }

  const numFactura = String(invoiceData?.numeroFactura || '').trim().toUpperCase();
  if (!numFactura) {
    throw new Error('El N° de Factura / Documento SENIAT es obligatorio.');
  }

  const numControl = String(invoiceData?.numeroControl || '').trim().toUpperCase();
  if (!numControl) {
    throw new Error('El N° de Control SENIAT es obligatorio.');
  }

  const estadoPrevio = normalizeState(budget.estado || 'EMITIDO');
  if (estadoPrevio === 'RECHAZADO' || estadoPrevio === 'ANULADO') {
    throw new Error(
      `No se puede asociar facturación SENIAT a un presupuesto en estado ${estadoPrevio}.`
    );
  }

  const tipoDocumento = invoiceData?.tipoDocumento
    ? String(invoiceData.tipoDocumento).trim().toUpperCase()
    : 'FACTURA';
  if (!VALID_SENIAT_DOC_TYPES.includes(tipoDocumento)) {
    throw new Error(
      `Tipo de documento fiscal inválido: "${tipoDocumento}". Use FACTURA, NOTA_CREDITO o NOTA_DEBITO.`
    );
  }

  if (
    invoiceData?.tasaBcv === null ||
    invoiceData?.tasaBcv === undefined ||
    (typeof invoiceData?.tasaBcv === 'string' && invoiceData.tasaBcv.trim() === '')
  ) {
    throw new Error('La tasa BCV del documento fiscal es obligatoria.');
  }

  let rate4d;
  try {
    rate4d = toRate4d(invoiceData.tasaBcv);
  } catch {
    throw new Error('La tasa BCV del documento fiscal debe ser un número válido mayor a cero.');
  }
  const tasaBcv = Number(invoiceData.tasaBcv);

  const fechaEmision = invoiceData?.fechaEmision
    ? String(invoiceData.fechaEmision).trim()
    : hoyCaracasISO();
  if (!isValidCalendarDateISO(fechaEmision)) {
    throw new Error(`Fecha de emisión fiscal inválida: "${fechaEmision}". Use YYYY-MM-DD.`);
  }

  const montoExentoUsd = parseOptionalMoney(invoiceData?.montoExentoUsd, 0);
  const exentoCents = toMinorUnits(montoExentoUsd);
  if (exentoCents < 0) {
    throw new Error('El monto exento no puede ser negativo.');
  }

  const baseImponibleUsd = parseOptionalMoney(invoiceData?.baseImponibleUsd, 0);
  const baseCents = toMinorUnits(baseImponibleUsd);
  if (baseCents < 0) {
    throw new Error('La base imponible no puede ser negativa.');
  }

  if (exentoCents + baseCents <= 0) {
    throw new Error('La suma de Base Imponible y Monto Exento debe ser mayor a cero.');
  }

  const defaultIvaUsd = fromMinorUnits(calcPctOfCents(baseCents, 16));
  const ivaUsd = parseOptionalMoney(invoiceData?.ivaUsd, defaultIvaUsd);
  const ivaCents = toMinorUnits(ivaUsd);
  if (ivaCents < 0) {
    throw new Error('El monto de IVA no puede ser negativo.');
  }

  const rawRetIva = invoiceData?.retencionIvaPct;
  const retencionIvaPct =
    rawRetIva === undefined || rawRetIva === null || String(rawRetIva).trim() === ''
      ? 0
      : Number(rawRetIva);
  if (!Number.isFinite(retencionIvaPct) || retencionIvaPct < 0 || retencionIvaPct > 100) {
    throw new Error('El porcentaje de retención de IVA debe estar entre 0% y 100%.');
  }
  const retIvaCents = calcPctOfCents(ivaCents, retencionIvaPct);

  const rawRetIslr = invoiceData?.retencionIslrPct;
  const retencionIslrPct =
    rawRetIslr === undefined || rawRetIslr === null || String(rawRetIslr).trim() === ''
      ? 0
      : Number(rawRetIslr);
  if (!Number.isFinite(retencionIslrPct) || retencionIslrPct < 0 || retencionIslrPct > 100) {
    throw new Error('El porcentaje de retención de ISLR debe estar entre 0% y 100%.');
  }

  const sustraendoIslrUsd = parseOptionalMoney(invoiceData?.sustraendoIslrUsd, 0);
  const sustraendoCents = toMinorUnits(sustraendoIslrUsd);
  if (sustraendoCents < 0) {
    throw new Error('El sustraendo de ISLR no puede ser negativo.');
  }
  const retIslrBrutaCents = calcPctOfCents(baseCents, retencionIslrPct);
  const retIslrCents =
    retencionIslrPct > 0 ? Math.max(0, retIslrBrutaCents - sustraendoCents) : 0;

  const baseIgtfUsd = parseOptionalMoney(invoiceData?.baseIgtfUsd, 0);
  const baseIgtfCents = toMinorUnits(baseIgtfUsd);
  if (baseIgtfCents < 0) {
    throw new Error('La base IGTF no puede ser negativa.');
  }
  const defaultIgtfUsd = fromMinorUnits(calcPctOfCents(baseIgtfCents, 3));
  const igtfUsd = parseOptionalMoney(invoiceData?.igtfUsd, defaultIgtfUsd);
  const igtfCents = toMinorUnits(igtfUsd);
  if (igtfCents < 0) {
    throw new Error('El monto de IGTF no puede ser negativo.');
  }

  const totalFacturadoCents = exentoCents + baseCents + ivaCents + igtfCents;
  const netoACobrarCents = totalFacturadoCents - retIvaCents - retIslrCents;
  const totalFacturadoBsCents = toVesCents(totalFacturadoCents, rate4d);

  // TODO Sprint 6 (Cloud Functions): reforzar unicidad estricta en servidor
  const [dupFacturaSnap, dupControlSnap] = await Promise.all([
    getDocs(query(collection(db, 'facturas_seniat'), where('numeroFactura', '==', numFactura))),
    getDocs(query(collection(db, 'facturas_seniat'), where('numeroControl', '==', numControl)))
  ]);

  let numDuplicado = false;
  dupFacturaSnap.forEach((d) => {
    const data = d.data() || {};
    if (data.anulada === true) return;
    const docTipo = String(data.tipoDocumento || 'FACTURA').toUpperCase();
    if (docTipo === tipoDocumento) {
      numDuplicado = true;
    }
  });
  if (numDuplicado) {
    throw new Error(
      `Ya existe un documento ${tipoDocumento} registrado con el número "${numFactura}".`
    );
  }

  let controlDuplicado = false;
  dupControlSnap.forEach((d) => {
    const data = d.data() || {};
    if (data.anulada === true) return;
    controlDuplicado = true;
  });
  if (controlDuplicado) {
    throw new Error(
      `Ya existe un documento fiscal registrado con el N° de Control "${numControl}".`
    );
  }

  let targetBudget = budget;
  if (budget.soloLecturaLegacy) {
    targetBudget = await saveMasterBudgetV3(
      { ...budget, soloLecturaLegacy: false },
      usuarioActivo
    );
  }

  const facId = generateEntityId('fac');
  const ahora = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const presRef = doc(db, 'presupuestos_maestro', targetBudget.id);
    const facRef = doc(db, 'facturas_seniat', facId);

    const presSnap = await tx.get(presRef);
    const presActual = presSnap.exists() ? presSnap.data() || {} : targetBudget;
    const estadoActual = normalizeState(presActual.estado || targetBudget.estado || 'EMITIDO');
    if (estadoActual === 'RECHAZADO' || estadoActual === 'ANULADO') {
      throw new Error(
        `No se puede emitir facturación SENIAT sobre un presupuesto en estado ${estadoActual}.`
      );
    }

    const facturasPrevias = Array.isArray(presActual.facturasSeniat)
      ? presActual.facturasSeniat
      : Array.isArray(targetBudget.facturasSeniat)
      ? targetBudget.facturasSeniat
      : [];

    // Copia limpia SIN serverTimestamp() para almacenar dentro del array en Firestore
    const facturaSinSentinel = {
      id: facId,
      tipoDocumento,
      presupuestoId: targetBudget.id,
      presupuestoCodigo: presActual.codigo || targetBudget.codigo,
      clienteNombre: presActual.clienteNombre || targetBudget.clienteNombre,
      clienteRif: presActual.clienteRif || targetBudget.clienteRif || '',
      fechaEmision,
      numeroFactura: numFactura,
      numeroControl: numControl,
      facturaAfectada: String(invoiceData?.facturaAfectada || '').trim().toUpperCase(),
      tasaBcv,
      montoExentoUsd: fromMinorUnits(exentoCents),
      baseImponibleUsd: fromMinorUnits(baseCents),
      ivaUsd: fromMinorUnits(ivaCents),
      retencionIvaPct,
      retencionIvaUsd: fromMinorUnits(retIvaCents),
      comprobanteRetIva: String(invoiceData?.comprobanteRetIva || '').trim(),
      fechaRetIva: String(invoiceData?.fechaRetIva || '').trim(),
      retencionIslrPct,
      sustraendoIslrUsd: fromMinorUnits(sustraendoCents),
      retencionIslrUsd: fromMinorUnits(retIslrCents),
      comprobanteRetIslr: String(invoiceData?.comprobanteRetIslr || '').trim(),
      fechaRetIslr: String(invoiceData?.fechaRetIslr || '').trim(),
      baseIgtfUsd: fromMinorUnits(baseIgtfCents),
      igtfUsd: fromMinorUnits(igtfCents),
      totalFacturadoUsd: fromMinorUnits(totalFacturadoCents),
      netoACobrarUsd: fromMinorUnits(netoACobrarCents),
      totalFacturadoBs: fromMinorUnits(totalFacturadoBsCents),
      observaciones: String(invoiceData?.observaciones || '').trim(),
      registradoPorUid: usuarioActivo?.uid || '',
      registradoPor: usuarioActivo?.email || '',
      createdAt: ahora
    };

    const facturaColeccion = {
      ...facturaSinSentinel,
      createdAtServer: serverTimestamp()
    };

    const estadoNuevo =
      tipoDocumento === 'NOTA_CREDITO'
        ? estadoActual
        : estadoActual === 'COBRADO_TOTAL'
        ? 'COBRADO_TOTAL'
        : 'FACTURADO';

    tx.set(facRef, facturaColeccion);
    tx.set(
      presRef,
      {
        ...(presSnap.exists() ? {} : targetBudget),
        facturasSeniat: [facturaSinSentinel, ...facturasPrevias],
        estado: estadoNuevo,
        updatedAt: ahora,
        updatedAtServer: serverTimestamp()
      },
      { merge: true }
    );

    return facturaSinSentinel;
  });
};

export const enrichBudgetsWithTreasury = (presupuestos = [], movimientos = []) => {
  const movsActivos = (movimientos || []).filter((m) => m && !m.anulado && m.presupuestoId);

  return (presupuestos || []).map((p) => {
    const candidateIds = new Set();
    if (p.id) {
      const idStr = String(p.id);
      candidateIds.add(idStr);
      if (idStr.startsWith('m6-')) candidateIds.add(idStr.slice(3));
      if (idStr.startsWith('m12-')) candidateIds.add(idStr.slice(4));
    }
    if (p.legacySourceId) {
      const leg = String(p.legacySourceId);
      candidateIds.add(leg);
      candidateIds.add(`m6-${leg}`);
      candidateIds.add(`m12-${leg}`);
    }

    const abonos = movsActivos.filter(
      (m) => m.tipo === 'INGRESO' && candidateIds.has(String(m.presupuestoId))
    );
    const egresos = movsActivos.filter(
      (m) => m.tipo === 'EGRESO' && candidateIds.has(String(m.presupuestoId))
    );

    const cobradoTesoreriaCents = abonos.reduce(
      (acc, m) => acc + safeMinorUnitsOrZero(m.equivalenteUsd),
      0
    );
    const cobradoPrevioCents = safeMinorUnitsOrZero(p.cobradoPrevioUsd);
    const cobradoTotalCents = cobradoPrevioCents + cobradoTesoreriaCents;
    const totalCents = safeMinorUnitsOrZero(p.totalUsd);

    // Facturación SENIAT con signo contable (NOTA_CREDITO = -1)
    let totalFacturadoSeniatCents = 0;
    let totalNotasCreditoCents = 0;
    let totalRetencionesIvaCents = 0;
    let totalRetencionesIslrCents = 0;

    for (const f of p.facturasSeniat || []) {
      if (!f || f.anulada) continue;
      const esNotaCredito = String(f.tipoDocumento || 'FACTURA').toUpperCase() === 'NOTA_CREDITO';
      const signo = esNotaCredito ? -1 : 1;
      const montoFacCents = safeMinorUnitsOrZero(f.totalFacturadoUsd);

      totalFacturadoSeniatCents += signo * montoFacCents;
      if (esNotaCredito) {
        totalNotasCreditoCents += montoFacCents;
      }
      totalRetencionesIvaCents += signo * safeMinorUnitsOrZero(f.retencionIvaUsd);
      totalRetencionesIslrCents += signo * safeMinorUnitsOrZero(f.retencionIslrUsd);
    }

    const totalRetencionesCents = totalRetencionesIvaCents + totalRetencionesIslrCents;
    const retencionesAplicablesCents = Math.max(0, totalRetencionesCents);
    const totalExigibleCents = Math.max(0, totalCents - totalNotasCreditoCents);
    const aplicadoTotalCents = cobradoTotalCents + retencionesAplicablesCents;

    const saldoPendienteCents = Math.max(0, totalExigibleCents - aplicadoTotalCents);
    const sobrepagoCents = Math.max(0, aplicadoTotalCents - totalExigibleCents);

    // Costos imputados sin doble conteo en VENTA_EQUIPOS (M12)
    const egresosTesoreriaCents = egresos.reduce(
      (acc, m) => acc + safeMinorUnitsOrZero(m.equivalenteUsd),
      0
    );
    const costoEstimadoBaseCents = safeMinorUnitsOrZero(p.costoHistoricoEstimadoUsd);

    let costoTotalImputadoCents = 0;
    let origenCosto = 'SIN_COSTOS';

    if (p.esHistorico) {
      costoTotalImputadoCents = costoEstimadoBaseCents + egresosTesoreriaCents;
      origenCosto =
        p.sinDesgloseHistorico && costoTotalImputadoCents === 0 ? 'SIN_COSTOS' : 'HISTORICO';
    } else if (egresosTesoreriaCents > 0) {
      costoTotalImputadoCents = egresosTesoreriaCents;
      origenCosto = 'REAL';
    } else if (costoEstimadoBaseCents > 0) {
      costoTotalImputadoCents = costoEstimadoBaseCents;
      origenCosto = 'ESTIMADO';
    }

    // Rentabilidad real sobre base sin IVA 16% (sin colapsar ante anticipos parciales)
    const subtotalCents = safeMinorUnitsOrZero(p.subtotalUsd);
    const ivaCents = safeMinorUnitsOrZero(p.ivaUsd);
    const baseIngresoSinIvaCents =
      subtotalCents > 0 ? subtotalCents : Math.max(0, totalCents - Math.max(0, ivaCents));

    const sinDesglose = Boolean(p.sinDesgloseHistorico && costoTotalImputadoCents === 0);
    const utilidadNetaCents = baseIngresoSinIvaCents - costoTotalImputadoCents;
    const utilidadNetaUsd = sinDesglose ? null : fromMinorUnits(utilidadNetaCents);

    let margenRealPct = null;
    if (!sinDesglose && baseIngresoSinIvaCents > 0) {
      const negMargen = utilidadNetaCents < 0;
      const absUtil = BigInt(Math.abs(utilidadNetaCents));
      const divBase = BigInt(baseIngresoSinIvaCents);
      const pctScaledCents = (absUtil * 10_000n + divBase / 2n) / divBase;
      const signedPctCents = negMargen ? -Number(pctScaledCents) : Number(pctScaledCents);
      margenRealPct = fromMinorUnits(signedPctCents);
    }

    const flujoCajaProyectoUsd = fromMinorUnits(cobradoTotalCents - costoTotalImputadoCents);

    let avanceCobroPct = 0;
    if (totalExigibleCents > 0 && aplicadoTotalCents > 0) {
      const pctCobroCents =
        (BigInt(aplicadoTotalCents) * 10_000n + BigInt(totalExigibleCents) / 2n) /
        BigInt(totalExigibleCents);
      avanceCobroPct = Math.min(100, fromMinorUnits(Number(pctCobroCents)));
    }

    return {
      ...p,
      abonosVinculados: abonos,
      egresosVinculados: egresos,
      cobradoTesoreriaUsd: fromMinorUnits(cobradoTesoreriaCents),
      cobradoTotalUsd: fromMinorUnits(cobradoTotalCents),
      totalNotasCreditoUsd: fromMinorUnits(totalNotasCreditoCents),
      totalRetencionesIvaUsd: fromMinorUnits(totalRetencionesIvaCents),
      totalRetencionesIslrUsd: fromMinorUnits(totalRetencionesIslrCents),
      totalRetencionesUsd: fromMinorUnits(totalRetencionesCents),
      saldoPendienteUsd: fromMinorUnits(saldoPendienteCents),
      sobrepagoUsd: fromMinorUnits(sobrepagoCents),
      egresosTesoreriaUsd: fromMinorUnits(egresosTesoreriaCents),
      costoEstimadoBaseUsd: fromMinorUnits(costoEstimadoBaseCents),
      costoTotalImputadoUsd: fromMinorUnits(costoTotalImputadoCents),
      origenCosto,
      baseIngresoSinIvaUsd: fromMinorUnits(baseIngresoSinIvaCents),
      utilidadNetaUsd,
      margenRealPct,
      flujoCajaProyectoUsd,
      totalFacturadoSeniatUsd: fromMinorUnits(totalFacturadoSeniatCents),
      avanceCobroPct
    };
  });
};
