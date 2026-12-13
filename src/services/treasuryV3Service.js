import { db } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc
} from 'firebase/firestore';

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

const round2 = (n) => Number((Number(n) || 0).toFixed(2));

const hoyISO = () => new Date().toISOString().slice(0, 10);

export const getTasaBcvActual = async () => {
  try {
    const snap = await getDoc(doc(db, 'igc_config', 'tesoreria_general'));
    if (snap.exists()) {
      const tasa = Number(snap.data()?.tasaBCV);
      if (tasa > 0) return tasa;
    }
  } catch {
    // Fallback
  }
  return 45.5;
};

export const saveTasaBcvActual = async (nuevaTasa) => {
  const tasa = Number(nuevaTasa);
  if (!tasa || tasa <= 0) throw new Error('Ingresa una tasa BCV válida mayor a 0.');
  await setDoc(
    doc(db, 'igc_config', 'tesoreria_general'),
    { tasaBCV: tasa, tasaActualizadaAt: new Date().toISOString() },
    { merge: true }
  );
  return tasa;
};

export const getBaseMinimaUsd = (cuentas = []) => {
  const caja = cuentas.find((c) => c.tipo === 'CAJA_USD');
  return Number(caja?.baseMinimaUsd ?? 4000);
};

// ============================================================================
// 1. GESTION DE CUENTAS DE TESORERIA (tesoreria_cuentas) + MIGRACION LEGACY
// ============================================================================
export const getTreasuryAccountsV3 = async () => {
  const snap = await getDocs(collection(db, 'tesoreria_cuentas'));
  if (!snap.empty) {
    const lista = [];
    snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
    return lista.sort((a, b) => {
      const oa = ACCOUNT_TYPES[a.tipo]?.orden || 99;
      const ob = ACCOUNT_TYPES[b.tipo]?.orden || 99;
      if (oa !== ob) return oa - ob;
      return String(a.nombre || '').localeCompare(String(b.nombre || ''));
    });
  }

  // Inicializacion unica con migracion segura de saldos previos de igc_config/tesoreria_general
  const ahora = new Date().toISOString();
  let legacy = null;
  try {
    const legSnap = await getDoc(doc(db, 'igc_config', 'tesoreria_general'));
    if (legSnap.exists()) legacy = legSnap.data();
  } catch {
    legacy = null;
  }

  const cuentasIniciales = DEFAULT_ACCOUNTS_V3.map((c) => ({
    ...c,
    baseMinimaUsd:
      c.tipo === 'CAJA_USD'
        ? Number(legacy?.cajaPrincipalUSD?.baseMinimaUSD ?? c.baseMinimaUsd ?? 4000)
        : undefined,
    createdAt: ahora,
    updatedAt: ahora
  }));

  for (const cta of cuentasIniciales) {
    const payload = { ...cta };
    if (payload.baseMinimaUsd === undefined) delete payload.baseMinimaUsd;
    await setDoc(doc(db, 'tesoreria_cuentas', cta.id), payload, { merge: true });
  }

  // Migrar saldos positivos existentes en legacy como SALDO_INICIAL auditado (solo si no hay movimientos aun)
  try {
    const movSnap = await getDocs(collection(db, 'tesoreria_movimientos'));
    if (movSnap.empty && legacy) {
      const tasaLeg = Number(legacy.tasaBCV) || 45.5;
      const migrarSaldo = async (cuentaId, moneda, monto, concepto) => {
        if (!monto || Number(monto) <= 0) return;
        const movId = `mov-mig-${cuentaId}`;
        const eqUsd = moneda === 'BS' ? round2(monto / tasaLeg) : round2(monto);
        await setDoc(doc(db, 'tesoreria_movimientos', movId), {
          id: movId,
          fecha: hoyISO(),
          tipo: 'SALDO_INICIAL',
          cuentaId,
          moneda,
          montoOriginal: round2(monto),
          tasaBcvAplicada: moneda === 'BS' ? tasaLeg : 1,
          equivalenteUsd: eqUsd,
          categoria: 'Saldo Inicial / Apertura',
          concepto,
          vinculadoPresupuesto: false,
          presupuestoId: '',
          presupuestoCodigo: '',
          clienteNombre: '',
          usuarioNombre: 'Migración Automática v3',
          usuarioEmail: 'sistema@igcintegra.com',
          anulado: false,
          createdAt: ahora
        });
      };

      const accMap = {
        'acc-deivy': 'cta-custodia-deivy',
        'acc-jesus-diaz': 'cta-custodia-jesus-diaz',
        'acc-jesus-ramos': 'cta-custodia-jesus-ramos'
      };
      for (const acc of legacy.accionistas || []) {
        const targetId = accMap[acc.id];
        if (targetId && Number(acc.saldoCustodiaUSD) > 0) {
          await migrarSaldo(
            targetId,
            'USD',
            Number(acc.saldoCustodiaUSD),
            `Saldo inicial migrado de ${acc.nombre}`
          );
        }
      }
      const platMap = {
        'plat-binance': 'cta-plat-binance',
        'plat-divisas-digital': 'cta-plat-digital'
      };
      for (const pl of legacy.plataformasUSD || []) {
        const targetId = platMap[pl.id];
        if (targetId && Number(pl.saldoUSD) > 0) {
          await migrarSaldo(
            targetId,
            'USD',
            Number(pl.saldoUSD),
            `Saldo inicial migrado de ${pl.nombre}`
          );
        }
      }
      const bcoMap = {
        'bco-venezuela': 'cta-bco-venezuela',
        'bco-mercantil': 'cta-bco-mercantil'
      };
      for (const bco of legacy.bancosNacionalesBs || []) {
        const targetId = bcoMap[bco.id];
        if (targetId && Number(bco.saldoActualBs) > 0) {
          await migrarSaldo(
            targetId,
            'BS',
            Number(bco.saldoActualBs),
            `Saldo inicial migrado de ${bco.nombre}`
          );
        }
      }
    }
  } catch (err) {
    console.warn('Aviso en migración inicial de saldos:', err?.message || err);
  }

  return cuentasIniciales;
};

export const saveTreasuryAccountV3 = async (cuenta) => {
  const nombre = String(cuenta?.nombre || '').trim();
  if (!nombre) throw new Error('El nombre de la cuenta es obligatorio.');
  const tipo = cuenta.tipo || 'BANCO_BS';
  const moneda = cuenta.moneda || ACCOUNT_TYPES[tipo]?.monedaDefault || 'USD';
  const id =
    cuenta.id ||
    `cta-${tipo.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36)}`;
  const payload = {
    id,
    nombre,
    tipo,
    moneda,
    titular: String(cuenta.titular || 'IGC INTEGRA, C.A.').trim(),
    detalle: String(cuenta.detalle || '').trim(),
    activa: cuenta.activa !== false,
    updatedAt: new Date().toISOString()
  };
  if (tipo === 'CAJA_USD') {
    payload.baseMinimaUsd = Number(cuenta.baseMinimaUsd ?? 4000);
  }
  await setDoc(doc(db, 'tesoreria_cuentas', id), payload, { merge: true });
  return payload;
};

// ============================================================================
// 2. MOVIMIENTOS CONTABLES CON TASA BCV CONGELADA (tesoreria_movimientos)
// ============================================================================
export const getTreasuryMovementsV3 = async () => {
  const snap = await getDocs(collection(db, 'tesoreria_movimientos'));
  const lista = [];
  snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
  return lista.sort((a, b) => {
    const fa = `${a.fecha || ''}T${a.createdAt || ''}`;
    const fb = `${b.fecha || ''}T${b.createdAt || ''}`;
    return fb.localeCompare(fa);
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
  tasaBcvAplicada = 1,
  categoria = '',
  concepto = '',
  referencia = '',
  vinculadoPresupuesto = false,
  presupuestoId = '',
  presupuestoCodigo = '',
  clienteNombre = '',
  tipoPago = 'OTRO',
  usuarioActivo = null
}) => {
  const monto = Number(montoOriginal);
  if (!cuentaId) throw new Error('Debes seleccionar una cuenta.');
  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a cero.');
  if (!String(concepto || '').trim()) throw new Error('Indica un concepto o descripción.');

  const tasa = moneda === 'BS' || monedaDestino === 'BS' ? Number(tasaBcvAplicada) : 1;
  if ((moneda === 'BS' || monedaDestino === 'BS') && (!tasa || tasa <= 0)) {
    throw new Error('Debes indicar la tasa BCV vigente para movimientos en bolívares.');
  }

  let equivalenteUsd = moneda === 'BS' ? round2(monto / tasa) : round2(monto);
  let montoDestFinal = 0;

  if (tipo === 'TRANSFERENCIA') {
    if (!cuentaDestinoId || cuentaDestinoId === cuentaId) {
      throw new Error('Selecciona una cuenta destino diferente a la cuenta origen.');
    }
    if (Number(montoDestino) > 0) {
      montoDestFinal = round2(montoDestino);
    } else if (moneda === monedaDestino || !monedaDestino) {
      montoDestFinal = round2(monto);
    } else if (moneda === 'USD' && monedaDestino === 'BS') {
      montoDestFinal = round2(monto * tasa);
    } else if (moneda === 'BS' && monedaDestino === 'USD') {
      montoDestFinal = round2(monto / tasa);
    }
  }

  const id = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const payload = {
    id,
    tipo,
    fecha: fecha || hoyISO(),
    cuentaId,
    cuentaDestinoId: tipo === 'TRANSFERENCIA' ? cuentaDestinoId : '',
    moneda,
    monedaDestino: tipo === 'TRANSFERENCIA' ? (monedaDestino || moneda) : '',
    montoOriginal: round2(monto),
    montoDestino: tipo === 'TRANSFERENCIA' ? montoDestFinal : 0,
    tasaBcvAplicada: tasa,
    equivalenteUsd,
    categoria: String(categoria || (tipo === 'SALDO_INICIAL' ? 'Saldo Inicial / Apertura' : tipo === 'TRANSFERENCIA' ? 'Transferencia Interna' : 'General')).trim(),
    concepto: String(concepto).trim(),
    referencia: String(referencia || '').trim(),
    vinculadoPresupuesto: Boolean(vinculadoPresupuesto && presupuestoId),
    presupuestoId: vinculadoPresupuesto && presupuestoId ? presupuestoId : '',
    presupuestoCodigo: vinculadoPresupuesto && presupuestoId ? String(presupuestoCodigo || '') : '',
    clienteNombre: String(clienteNombre || '').trim(),
    tipoPago: vinculadoPresupuesto ? tipoPago : 'OTRO',
    usuarioNombre: usuarioActivo?.nombre || 'Usuario Activo',
    usuarioEmail: usuarioActivo?.email || '',
    anulado: false,
    createdAt: new Date().toISOString()
  };

  await setDoc(doc(db, 'tesoreria_movimientos', id), payload);
  return payload;
};

export const annulTreasuryMovementV3 = async (movId, usuarioActivo = null, motivo = 'Reversión solicitada por usuario') => {
  if (!movId) throw new Error('Movimiento inválido.');
  await updateDoc(doc(db, 'tesoreria_movimientos', movId), {
    anulado: true,
    motivoAnulacion: String(motivo || 'Reversión').trim(),
    anuladoPor: usuarioActivo?.email || usuarioActivo?.nombre || 'Usuario',
    anuladoAt: new Date().toISOString()
  });
};

// ============================================================================
// 3. MOTOR DE CALCULO CONTABLE EXACTO (CERO DUPLICACION DE SALDOS)
// ============================================================================
export const computeTreasurySnapshotV3 = (cuentas = [], movimientos = [], tasaBcvActual = 45.5, presupuestos = []) => {
  const tasa = Number(tasaBcvActual) > 0 ? Number(tasaBcvActual) : 45.5;
  const saldosPorCuenta = {};

  for (const cta of cuentas) {
    saldosPorCuenta[cta.id] = {
      ...cta,
      saldoInicial: 0,
      ingresos: 0,
      egresos: 0,
      transferenciasEntrantes: 0,
      transferenciasSalientes: 0,
      saldoActual: 0,
      equivalenteUsd: 0
    };
  }

  let ingresosOperativosUsd = 0;
  let egresosOperativosUsd = 0;
  let saldosInicialesUsd = 0;

  for (const m of movimientos) {
    if (!m || m.anulado) continue;
    const monto = Number(m.montoOriginal) || 0;
    const eqUsd = Number(m.equivalenteUsd) || 0;
    const ctaOrig = saldosPorCuenta[m.cuentaId];

    if (m.tipo === 'SALDO_INICIAL') {
      if (ctaOrig) {
        ctaOrig.saldoInicial += monto;
        ctaOrig.saldoActual += monto;
      }
      saldosInicialesUsd += eqUsd;
    } else if (m.tipo === 'INGRESO') {
      if (ctaOrig) {
        ctaOrig.ingresos += monto;
        ctaOrig.saldoActual += monto;
      }
      ingresosOperativosUsd += eqUsd;
    } else if (m.tipo === 'EGRESO') {
      if (ctaOrig) {
        ctaOrig.egresos += monto;
        ctaOrig.saldoActual -= monto;
      }
      egresosOperativosUsd += eqUsd;
    } else if (m.tipo === 'TRANSFERENCIA') {
      if (ctaOrig) {
        ctaOrig.transferenciasSalientes += monto;
        ctaOrig.saldoActual -= monto;
      }
      const ctaDest = saldosPorCuenta[m.cuentaDestinoId];
      if (ctaDest) {
        const montoDest = Number(m.montoDestino) || monto;
        ctaDest.transferenciasEntrantes += montoDest;
        ctaDest.saldoActual += montoDest;
      }
    }
  }

  const totalesGrupo = {
    CAJA_USD: 0,
    CAJA_BS_ORIGINAL: 0,
    CAJA_BS_USD: 0,
    BANCO_BS_ORIGINAL: 0,
    BANCO_BS_USD: 0,
    CUSTODIA_ACCIONISTA_USD: 0,
    PLATAFORMA_DIGITAL_USD: 0
  };

  const cuentasCalculadas = Object.values(saldosPorCuenta).map((c) => {
    const saldoActual = round2(c.saldoActual);
    const eqUsd = c.moneda === 'BS' ? round2(saldoActual / tasa) : saldoActual;
    if (c.activa !== false) {
      if (c.tipo === 'CAJA_USD') totalesGrupo.CAJA_USD += eqUsd;
      else if (c.tipo === 'CAJA_BS') {
        totalesGrupo.CAJA_BS_ORIGINAL += saldoActual;
        totalesGrupo.CAJA_BS_USD += eqUsd;
      } else if (c.tipo === 'BANCO_BS') {
        totalesGrupo.BANCO_BS_ORIGINAL += saldoActual;
        totalesGrupo.BANCO_BS_USD += eqUsd;
      } else if (c.tipo === 'CUSTODIA_ACCIONISTA') {
        totalesGrupo.CUSTODIA_ACCIONISTA_USD += eqUsd;
      } else if (c.tipo === 'PLATAFORMA_DIGITAL') {
        totalesGrupo.PLATAFORMA_DIGITAL_USD += eqUsd;
      }
    }
    return {
      ...c,
      saldoInicial: round2(c.saldoInicial),
      ingresos: round2(c.ingresos),
      egresos: round2(c.egresos),
      saldoActual,
      equivalenteUsd: eqUsd
    };
  });

  const liquidezTotalUsd = round2(
    totalesGrupo.CAJA_USD +
      totalesGrupo.CAJA_BS_USD +
      totalesGrupo.BANCO_BS_USD +
      totalesGrupo.CUSTODIA_ACCIONISTA_USD +
      totalesGrupo.PLATAFORMA_DIGITAL_USD
  );

  const baseMinimaUsd = getBaseMinimaUsd(cuentas);
  const efectivoLibreUsd = round2(Math.max(0, liquidezTotalUsd - baseMinimaUsd));
  const deficitReservaUsd = round2(Math.max(0, baseMinimaUsd - liquidezTotalUsd));

  // Calcular CxC consolidada de presupuestos activos
  const presupuestosEnriquecidos = enrichBudgetsWithTreasury(presupuestos, movimientos);
  const totalPorCobrarUsd = round2(
    presupuestosEnriquecidos
      .filter((p) => ['APROBADO', 'EN_EJECUCION', 'EJECUTADO', 'FACTURADO'].includes(p.estado))
      .reduce((acc, p) => acc + p.saldoPendienteUsd, 0)
  );

  return {
    tasaBcvActual: tasa,
    cuentas: cuentasCalculadas,
    totalesGrupo: {
      cajaUsd: round2(totalesGrupo.CAJA_USD),
      cajaBs: round2(totalesGrupo.CAJA_BS_ORIGINAL),
      cajaBsUsd: round2(totalesGrupo.CAJA_BS_USD),
      bancosBs: round2(totalesGrupo.BANCO_BS_ORIGINAL),
      bancosBsUsd: round2(totalesGrupo.BANCO_BS_USD),
      custodiaUsd: round2(totalesGrupo.CUSTODIA_ACCIONISTA_USD),
      plataformasUsd: round2(totalesGrupo.PLATAFORMA_DIGITAL_USD)
    },
    liquidezTotalUsd,
    baseMinimaUsd,
    efectivoLibreUsd,
    deficitReservaUsd,
    ingresosOperativosUsd: round2(ingresosOperativosUsd),
    egresosOperativosUsd: round2(egresosOperativosUsd),
    utilidadOperativaCajaUsd: round2(ingresosOperativosUsd - egresosOperativosUsd),
    saldosInicialesUsd: round2(saldosInicialesUsd),
    totalPorCobrarUsd,
    presupuestosEnriquecidos
  };
};

// ============================================================================
// 4. PRESUPUESTOS MAESTROS UNIFICADOS (M6 + M12 + HISTORICOS + SENIAT)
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

  // 1. Fuente primaria: presupuestos_maestro
  try {
    const snapM = await getDocs(collection(db, 'presupuestos_maestro'));
    snapM.forEach((d) => mapa.set(d.id, { id: d.id, ...d.data() }));
  } catch {
    // Ignorar
  }

  // 2. Sincronizar registros existentes de budgets (Modulo 6) y salesQuotes (Modulo 12) que aun no esten en maestro
  const [snapB, snapS] = await Promise.all([
    getDocs(collection(db, 'budgets')).catch(() => null),
    getDocs(collection(db, 'salesQuotes')).catch(() => null)
  ]);

  if (snapB) {
    snapB.forEach((d) => {
      const b = d.data() || {};
      const codigo = String(b.codigoOferta || b.codigo || b.numero || d.id).trim();
      const yaExiste = Array.from(mapa.values()).some(
        (x) => x.legacySourceId === d.id || (codigo && x.codigo === codigo)
      );
      if (!yaExiste) {
        const sub = Number(b.subtotalUSD ?? b.subtotal ?? b.totalUSD ?? 0);
        const iva = Number(b.ivaUSD ?? b.iva ?? 0);
        const tot = Number(b.totalUSD ?? b.total ?? (sub + iva));
        mapa.set(`m6-${d.id}`, {
          id: `m6-${d.id}`,
          legacySourceId: d.id,
          origen: 'SERVICIOS_APU',
          codigo,
          fechaEmision: b.fechaEmision || b.fecha || hoyISO(),
          clienteNombre: b.clienteNombre || b.cliente || b.sedeNombre || 'Cliente Sin Nombre',
          clienteRif: b.clienteRif || b.rif || '',
          titulo: b.tituloGeneralOferta || b.alcance || b.titulo || 'Propuesta de Servicios / APU',
          subtotalUsd: round2(sub),
          ivaUsd: round2(iva),
          totalUsd: round2(tot),
          estado: normalizeState(b.estadoComercial || b.estado || 'EMITIDO'),
          esHistorico: false,
          sinDesgloseHistorico: false,
          cobradoPrevioUsd: 0,
          costoHistoricoEstimadoUsd: 0,
          facturasSeniat: Array.isArray(b.facturas) ? b.facturas : [],
          soloLecturaLegacy: true
        });
      }
    });
  }

  if (snapS) {
    snapS.forEach((d) => {
      const q = d.data() || {};
      const codigo = String(q.codigoOferta || d.id).trim();
      const yaExiste = Array.from(mapa.values()).some(
        (x) => x.legacySourceId === d.id || (codigo && x.codigo === codigo)
      );
      if (!yaExiste) {
        const sub = Number(q.subtotalUSD ?? 0);
        const iva = Number(q.ivaUSD ?? 0);
        const tot = Number(q.totalUSD ?? (sub + iva));
        const costoEst =
          q.gananciaNetaEstimadaUSD !== undefined
            ? Math.max(0, sub - Number(q.gananciaNetaEstimadaUSD || 0))
            : 0;
        mapa.set(`m12-${d.id}`, {
          id: `m12-${d.id}`,
          legacySourceId: d.id,
          origen: 'VENTA_EQUIPOS',
          codigo,
          fechaEmision: q.fechaEmision || hoyISO(),
          clienteNombre: q.clienteNombre || q.clinicaEmpresa || 'Cliente Ventas',
          clienteRif: q.rifCliente || '',
          titulo: q.tituloGeneralOferta || 'Cotización Venta de Equipos',
          subtotalUsd: round2(sub),
          ivaUsd: round2(iva),
          totalUsd: round2(tot),
          estado: normalizeState(q.estadoCotizacion || 'EMITIDO'),
          esHistorico: false,
          sinDesgloseHistorico: false,
          cobradoPrevioUsd: 0,
          costoHistoricoEstimadoUsd: round2(costoEst),
          facturasSeniat: [],
          soloLecturaLegacy: true
        });
      }
    });
  }

  return Array.from(mapa.values()).sort((a, b) =>
    String(b.fechaEmision || '').localeCompare(String(a.fechaEmision || ''))
  );
};

export const saveMasterBudgetV3 = async (budget, usuarioActivo = null) => {
  const codigo = String(budget?.codigo || '').trim().toUpperCase();
  const clienteNombre = String(budget?.clienteNombre || '').trim();
  if (!codigo) throw new Error('El código o número de presupuesto es obligatorio.');
  if (!clienteNombre) throw new Error('El nombre del cliente es obligatorio.');

  const subtotalUsd = round2(budget.subtotalUsd);
  const aplicaIva = Boolean(budget.aplicaIva);
  const ivaUsd = aplicaIva ? round2(budget.ivaUsd ?? subtotalUsd * 0.16) : 0;
  const totalUsd = round2(Number(budget.totalUsd) > 0 ? budget.totalUsd : subtotalUsd + ivaUsd);

  const id =
    budget.id && !String(budget.id).startsWith('m6-') && !String(budget.id).startsWith('m12-')
      ? budget.id
      : `pres-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  const payload = {
    id,
    legacySourceId: budget.legacySourceId || '',
    origen: budget.origen || (budget.esHistorico ? 'HISTORICO' : 'SERVICIOS_APU'),
    codigo,
    fechaEmision: budget.fechaEmision || hoyISO(),
    clienteNombre,
    clienteRif: String(budget.clienteRif || '').trim().toUpperCase(),
    titulo: String(budget.titulo || 'Presupuesto de Ingeniería / Suministro').trim(),
    subtotalUsd,
    aplicaIva,
    ivaUsd,
    totalUsd,
    estado: normalizeState(budget.estado || 'EMITIDO'),
    esHistorico: Boolean(budget.esHistorico),
    sinDesgloseHistorico: Boolean(budget.sinDesgloseHistorico),
    cobradoPrevioUsd: round2(budget.cobradoPrevioUsd || 0),
    costoHistoricoEstimadoUsd: round2(budget.costoHistoricoEstimadoUsd || 0),
    observaciones: String(budget.observaciones || '').trim(),
    facturasSeniat: Array.isArray(budget.facturasSeniat) ? budget.facturasSeniat : [],
    usuarioEmail: usuarioActivo?.email || budget.usuarioEmail || '',
    updatedAt: new Date().toISOString(),
    createdAt: budget.createdAt || new Date().toISOString()
  };

  await setDoc(doc(db, 'presupuestos_maestro', id), payload, { merge: true });
  return payload;
};

export const addSeniatInvoiceToBudgetV3 = async (budget, invoiceData, usuarioActivo = null) => {
  if (!budget) throw new Error('Selecciona un presupuesto válido.');
  const numFactura = String(invoiceData?.numeroFactura || '').trim();
  if (!numFactura) throw new Error('El N° de Factura SENIAT es obligatorio.');

  // Si el presupuesto viene de legacy (m6-/m12-), primero lo promovemos a presupuestos_maestro
  let targetBudget = budget;
  if (budget.soloLecturaLegacy) {
    targetBudget = await saveMasterBudgetV3({ ...budget, soloLecturaLegacy: false }, usuarioActivo);
  }

  const baseUsd = round2(invoiceData.baseImponibleUsd);
  const ivaUsd = round2(invoiceData.ivaUsd ?? baseUsd * 0.16);
  const retencionIvaPct = Number(invoiceData.retencionIvaPct || 0);
  const retencionIvaUsd = round2(ivaUsd * (retencionIvaPct / 100));
  const retencionIslrPct = Number(invoiceData.retencionIslrPct || 0);
  const retencionIslrUsd = round2(baseUsd * (retencionIslrPct / 100));
  const igtfUsd = round2(invoiceData.igtfUsd || 0);
  const totalFacturadoUsd = round2(baseUsd + ivaUsd + igtfUsd);
  const netoACobrarUsd = round2(totalFacturadoUsd - retencionIvaUsd - retencionIslrUsd);
  const tasaBcv = Number(invoiceData.tasaBcv) > 0 ? Number(invoiceData.tasaBcv) : 45.5;

  const nuevaFactura = {
    id: `fac-${Date.now()}`,
    presupuestoId: targetBudget.id,
    presupuestoCodigo: targetBudget.codigo,
    clienteNombre: targetBudget.clienteNombre,
    clienteRif: targetBudget.clienteRif || '',
    fechaEmision: invoiceData.fechaEmision || hoyISO(),
    numeroFactura: numFactura,
    numeroControl: String(invoiceData.numeroControl || '').trim(),
    tasaBcv,
    baseImponibleUsd: baseUsd,
    ivaUsd,
    retencionIvaPct,
    retencionIvaUsd,
    retencionIslrPct,
    retencionIslrUsd,
    igtfUsd,
    totalFacturadoUsd,
    netoACobrarUsd,
    totalFacturadoBs: round2(totalFacturadoUsd * tasaBcv),
    observaciones: String(invoiceData.observaciones || '').trim(),
    registradoPor: usuarioActivo?.email || '',
    createdAt: new Date().toISOString()
  };

  await setDoc(doc(db, 'facturas_seniat', nuevaFactura.id), nuevaFactura);

  const facturasPrevias = Array.isArray(targetBudget.facturasSeniat) ? targetBudget.facturasSeniat : [];
  const estadoNuevo = targetBudget.estado === 'COBRADO_TOTAL' ? 'COBRADO_TOTAL' : 'FACTURADO';
  await setDoc(
    doc(db, 'presupuestos_maestro', targetBudget.id),
    {
      facturasSeniat: [nuevaFactura, ...facturasPrevias],
      estado: estadoNuevo,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );

  return nuevaFactura;
};

export const enrichBudgetsWithTreasury = (presupuestos = [], movimientos = []) => {
  const movsActivos = (movimientos || []).filter((m) => m && !m.anulado && m.presupuestoId);

  return (presupuestos || []).map((p) => {
    const abonos = movsActivos.filter(
      (m) => m.tipo === 'INGRESO' && (m.presupuestoId === p.id || (p.legacySourceId && m.presupuestoId === p.legacySourceId))
    );
    const egresos = movsActivos.filter(
      (m) => m.tipo === 'EGRESO' && (m.presupuestoId === p.id || (p.legacySourceId && m.presupuestoId === p.legacySourceId))
    );

    const cobradoTesoreriaUsd = round2(abonos.reduce((acc, m) => acc + (Number(m.equivalenteUsd) || 0), 0));
    const cobradoPrevioUsd = round2(p.cobradoPrevioUsd || 0);
    const cobradoTotalUsd = round2(cobradoPrevioUsd + cobradoTesoreriaUsd);
    const totalUsd = round2(p.totalUsd || 0);
    const saldoPendienteUsd = round2(Math.max(0, totalUsd - cobradoTotalUsd));

    const egresosTesoreriaUsd = round2(egresos.reduce((acc, m) => acc + (Number(m.equivalenteUsd) || 0), 0));
    const costoEstimadoBaseUsd = round2(p.costoHistoricoEstimadoUsd || 0);
    const costoTotalImputadoUsd = round2(costoEstimadoBaseUsd + egresosTesoreriaUsd);

    const baseIngresoUtilidad = cobradoTotalUsd > 0 ? cobradoTotalUsd : totalUsd;
    const utilidadNetaUsd = p.sinDesgloseHistorico ? null : round2(baseIngresoUtilidad - costoTotalImputadoUsd);
    const margenRealPct =
      p.sinDesgloseHistorico || baseIngresoUtilidad <= 0
        ? null
        : round2((utilidadNetaUsd / baseIngresoUtilidad) * 100);

    const totalFacturadoSeniatUsd = round2(
      (p.facturasSeniat || []).reduce((acc, f) => acc + (Number(f.totalFacturadoUsd) || 0), 0)
    );

    return {
      ...p,
      abonosVinculados: abonos,
      egresosVinculados: egresos,
      cobradoTesoreriaUsd,
      cobradoTotalUsd,
      saldoPendienteUsd,
      egresosTesoreriaUsd,
      costoTotalImputadoUsd,
      utilidadNetaUsd,
      margenRealPct,
      totalFacturadoSeniatUsd,
      avanceCobroPct: totalUsd > 0 ? Math.min(100, round2((cobradoTotalUsd / totalUsd) * 100)) : 0
    };
  });
};
