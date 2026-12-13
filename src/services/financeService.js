// src/services/financeService.js
import { db } from '../config/firebase';
import {
  collection,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  getDoc
} from 'firebase/firestore';

const STORAGE_KEYS = {
  TESORERIA: 'igc_tesoreria_consolidada_v2',
  PRESUPUESTOS: 'igc_budgets_cache_v3',
  TRANSACCIONES: 'igc_transactions_cache_v2',
  CATALOGO_APU: 'igc_master_catalog_v3',
  CORP_DOCS: 'igc_corporate_docs_cache_v1',
  USUARIOS: 'igc_usuarios_registrados',
  SESION: 'igc_session_user',
  KARDEX: 'igc_kardex_cache_v1',
  KARDEX_V2: 'igc_kardex_inventory_v2',
  DELETED_BUDGETS: 'igc_deleted_budgets_ids',
  DELETED_TRANSACTIONS: 'igc_deleted_transactions_ids',
  DELETED_CORP_DOCS: 'igc_deleted_corp_docs_ids',
  DELETED_CATALOG_APU: 'igc_deleted_apu_ids',
  DELETED_KARDEX: 'igc_deleted_kardex_ids'
};

const obtenerSetEliminados = (key) => {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarASetEliminados = (key, ids = []) => {
  try {
    const actual = obtenerSetEliminados(key);
    ids.forEach((id) => {
      if (id) actual.add(String(id));
    });
    localStorage.setItem(key, JSON.stringify(Array.from(actual)));
  } catch {
    // Ignorar error de storage
  }
};

// ============================================================================
// 1. GESTIÓN DE FIRMAS DIGITALES Y PERMISOS DE FIRMA POR USUARIO
// ============================================================================
export const getAuthorizedSigners = async () => {
  let usuarios = [];
  try {
    const snap = await getDocs(collection(db, 'igc_usuarios'));
    snap.forEach((d) => usuarios.push({ ...d.data(), id: d.id }));
  } catch (e) {
    console.warn('Leyendo firmantes desde almacenamiento local:', e);
  }

  const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.USUARIOS) || '[]');
  if (Array.isArray(locales)) {
    locales.forEach((uLoc) => {
      const idx = usuarios.findIndex(
        (u) => u.id === uLoc.id || (u.email && u.email.toLowerCase() === uLoc.email?.toLowerCase())
      );
      if (idx >= 0) {
        usuarios[idx] = { ...usuarios[idx], ...uLoc };
      } else {
        usuarios.push(uLoc);
      }
    });
  }

  const correoCEO = 'deivy.melendez@igcintegra.com';
  const existeCEO = usuarios.some(
    (u) =>
      u.email?.toLowerCase() === correoCEO ||
      u.email?.toLowerCase() === 'presidencia@igcintegra.com'
  );

  if (!existeCEO) {
    usuarios.unshift({
      id: 'ceo-deivy-melendez-oficial',
      nombre: 'Ing. Deivy Meléndez',
      cedula: 'V-22603000',
      cargo: 'Presidente / CEO',
      especialidad: 'Ingeniería Civil y Hospitalaria NFPA 99',
      email: correoCEO,
      rol: 'CEO',
      permisoFirma: true,
      firmaImagenBase64: localStorage.getItem('igc_firma_ceo_base64') || ''
    });
  } else {
    usuarios = usuarios.map((u) => {
      const esCEO =
        u.rol === 'CEO' ||
        u.email?.toLowerCase() === correoCEO ||
        u.email?.toLowerCase() === 'presidencia@igcintegra.com';
      if (esCEO) {
        return {
          ...u,
          permisoFirma: true,
          firmaImagenBase64:
            u.firmaImagenBase64 || localStorage.getItem('igc_firma_ceo_base64') || ''
        };
      }
      return {
        ...u,
        permisoFirma: Boolean(u.permisoFirma)
      };
    });
  }

  localStorage.setItem(STORAGE_KEYS.USUARIOS, JSON.stringify(usuarios));
  return usuarios;
};

export const saveUserSignature = async (userId, userEmail, firmaImagenBase64) => {
  const usuarios = await getAuthorizedSigners();
  const actualizados = usuarios.map((u) => {
    const coincide =
      u.id === userId ||
      (userEmail && u.email?.toLowerCase() === userEmail.toLowerCase());
    if (coincide) {
      if (
        u.rol === 'CEO' ||
        u.email?.toLowerCase() === 'deivy.melendez@igcintegra.com' ||
        u.email?.toLowerCase() === 'presidencia@igcintegra.com'
      ) {
        localStorage.setItem('igc_firma_ceo_base64', firmaImagenBase64 || '');
      }
      return {
        ...u,
        firmaImagenBase64: firmaImagenBase64 || '',
        fechaActualizacionFirma: new Date().toISOString()
      };
    }
    return u;
  });

  localStorage.setItem(STORAGE_KEYS.USUARIOS, JSON.stringify(actualizados));

  try {
    const sesion = JSON.parse(localStorage.getItem(STORAGE_KEYS.SESION) || 'null');
    if (
      sesion &&
      (sesion.id === userId ||
        (userEmail && sesion.email?.toLowerCase() === userEmail.toLowerCase()))
    ) {
      sesion.firmaImagenBase64 = firmaImagenBase64 || '';
      localStorage.setItem(STORAGE_KEYS.SESION, JSON.stringify(sesion));
    }
  } catch (e) {
    console.warn(e);
  }

  try {
    if (userId) {
      await setDoc(
        doc(db, 'igc_usuarios', userId),
        {
          firmaImagenBase64: firmaImagenBase64 || '',
          fechaActualizacionFirma: new Date().toISOString()
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('Firma guardada en almacenamiento local:', err);
  }

  return actualizados;
};

export const toggleUserSignaturePermission = async (userId, userEmail, permitir) => {
  const usuarios = await getAuthorizedSigners();
  const actualizados = usuarios.map((u) => {
    const coincide =
      u.id === userId ||
      (userEmail && u.email?.toLowerCase() === userEmail.toLowerCase());
    if (coincide) {
      if (u.rol === 'CEO' || u.email?.toLowerCase() === 'deivy.melendez@igcintegra.com') {
        return { ...u, permisoFirma: true };
      }
      return { ...u, permisoFirma: Boolean(permitir) };
    }
    return u;
  });

  localStorage.setItem(STORAGE_KEYS.USUARIOS, JSON.stringify(actualizados));

  try {
    if (userId) {
      await setDoc(
        doc(db, 'igc_usuarios', userId),
        { permisoFirma: Boolean(permitir) },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('Permiso de firma actualizado localmente:', err);
  }

  return actualizados;
};

// ============================================================================
// 2. TESORERÍA GENERAL CONSOLIDADA MULTI-CAJA (OPCIÓN B: CONSOLIDACIÓN AUTOMÁTICA)
// ============================================================================
export const INITIAL_TREASURY_STATE = {
  tasaBCV: 45.5,
  cajaPrincipalUSD: {
    saldoTotalUSD: 0.0,
    baseMinimaUSD: 4000.0,
    ultimaActualizacion: new Date().toISOString()
  },
  accionistas: [
    {
      id: 'acc-deivy',
      nombre: 'Ing. Deivy Meléndez',
      cargo: 'Presidente / CEO',
      saldoCustodiaUSD: 0.0,
      ultimaOperacion: 'Cuenta de custodia activa'
    },
    {
      id: 'acc-jesus-diaz',
      nombre: 'Ing. Jesús Díaz',
      cargo: 'Co-Fundador / Director Técnico',
      saldoCustodiaUSD: 0.0,
      ultimaOperacion: 'Cuenta de custodia activa'
    },
    {
      id: 'acc-jesus-ramos',
      nombre: 'Jesús Ramos',
      cargo: 'Socio / Accionista',
      saldoCustodiaUSD: 0.0,
      ultimaOperacion: 'Cuenta de custodia activa'
    }
  ],
  plataformasUSD: [
    {
      id: 'plat-binance',
      nombre: 'Binance Corporativo (USDT)',
      tipo: 'Cripto / Stablecoin USDT',
      titular: 'IGC INTEGRA, C.A.',
      saldoUSD: 0.0
    },
    {
      id: 'plat-divisas-digital',
      nombre: 'Billetera Digital / Zelle USD',
      tipo: 'Transferencia Internacional',
      titular: 'IGC INTEGRA, C.A.',
      saldoUSD: 0.0
    }
  ],
  bancosNacionalesBs: [
    {
      id: 'bco-venezuela',
      nombre: 'Banco de Venezuela (Cuenta Corriente)',
      numeroCuenta: '0102-XXXX-XXXX-0001',
      rifTitular: 'J-507899632',
      saldoInicialBs: 0.0,
      ingresosAcumuladosBs: 0.0,
      egresosAcumuladosBs: 0.0,
      saldoActualBs: 0.0
    },
    {
      id: 'bco-mercantil',
      nombre: 'Banco Mercantil (Cuenta Corriente)',
      numeroCuenta: '0105-XXXX-XXXX-0002',
      rifTitular: 'J-507899632',
      saldoInicialBs: 0.0,
      ingresosAcumuladosBs: 0.0,
      egresosAcumuladosBs: 0.0,
      saldoActualBs: 0.0
    }
  ],
  bitacoraMovimientos: []
};

// Calcula siempre el Saldo Consolidado Real sumando las 3 fuentes reales (Sin duplicar Caja Principal)
export const calcularTotalesConsolidadosTesoreria = (tesoreriaData = {}) => {
  const tasa = Number(tesoreriaData?.tasaBCV) || 45.5;
  const totalCustodiaUSD = (tesoreriaData?.accionistas || []).reduce(
    (acc, a) => acc + Number(a.saldoCustodiaUSD || 0),
    0
  );
  const totalPlataformasUSD = (tesoreriaData?.plataformasUSD || []).reduce(
    (acc, p) => acc + Number(p.saldoUSD || 0),
    0
  );
  const totalBancosBs = (tesoreriaData?.bancosNacionalesBs || []).reduce(
    (acc, b) => acc + Number(b.saldoActualBs || 0),
    0
  );
  const equivalenteBancosUSD = tasa > 0 ? totalBancosBs / tasa : 0;

  // Opción B: El Saldo Total en Caja Principal ES la suma consolidada de todas las cuentas reales
  const liquidezTotalConsolidadaUSD = Number(
    (totalCustodiaUSD + totalPlataformasUSD + equivalenteBancosUSD).toFixed(2)
  );
  const baseMinimaReservaUSD = Number(
    tesoreriaData?.cajaPrincipalUSD?.baseMinimaUSD ?? 4000
  );
  const efectivoLibreDisponibleUSD = Number(
    Math.max(0, liquidezTotalConsolidadaUSD - baseMinimaReservaUSD).toFixed(2)
  );
  const deficitBaseMinimaUSD = Number(
    Math.max(0, baseMinimaReservaUSD - liquidezTotalConsolidadaUSD).toFixed(2)
  );

  return {
    tasaCambio: tasa,
    totalCustodiaUSD: Number(totalCustodiaUSD.toFixed(2)),
    totalPlataformasUSD: Number(totalPlataformasUSD.toFixed(2)),
    totalBancosBs: Number(totalBancosBs.toFixed(2)),
    equivalenteBancosUSD: Number(equivalenteBancosUSD.toFixed(2)),
    liquidezTotalConsolidadaUSD,
    saldoTotalCajaConsolidadoUSD: liquidezTotalConsolidadaUSD,
    baseMinimaReservaUSD,
    efectivoLibreDisponibleUSD,
    deficitBaseMinimaUSD
  };
};

// Normaliza el objeto de tesorería asegurando que cajaPrincipalUSD.saldoTotalUSD no duplique montos manuales
const normalizarEstadoTesoreria = (raw) => {
  const base = raw && typeof raw === 'object' ? raw : INITIAL_TREASURY_STATE;
  const baseMinima = Number(base?.cajaPrincipalUSD?.baseMinimaUSD ?? 4000);
  const totales = calcularTotalesConsolidadosTesoreria(base);

  return {
    ...INITIAL_TREASURY_STATE,
    ...base,
    tasaBCV: Number(base.tasaBCV) || 45.5,
    cajaPrincipalUSD: {
      ...(base.cajaPrincipalUSD || {}),
      // Guardamos el consolidado automático y eliminamos cualquier saldo manual suelto
      saldoTotalUSD: totales.liquidezTotalConsolidadaUSD,
      baseMinimaUSD: baseMinima,
      ultimaActualizacion:
        base?.cajaPrincipalUSD?.ultimaActualizacion || new Date().toISOString()
    }
  };
};

export const getTreasuryData = async () => {
  try {
    const docRef = doc(db, 'igc_config', 'tesoreria_general');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const normalizado = normalizarEstadoTesoreria(snap.data());
      localStorage.setItem(STORAGE_KEYS.TESORERIA, JSON.stringify(normalizado));
      return normalizado;
    }
  } catch (err) {
    console.warn('Leyendo tesorería desde almacenamiento local sincronizado:', err);
  }

  const guardado = localStorage.getItem(STORAGE_KEYS.TESORERIA);
  if (guardado) {
    try {
      const normalizado = normalizarEstadoTesoreria(JSON.parse(guardado));
      localStorage.setItem(STORAGE_KEYS.TESORERIA, JSON.stringify(normalizado));
      return normalizado;
    } catch {
      return INITIAL_TREASURY_STATE;
    }
  }

  localStorage.setItem(STORAGE_KEYS.TESORERIA, JSON.stringify(INITIAL_TREASURY_STATE));
  return INITIAL_TREASURY_STATE;
};

export const saveTreasuryData = async (nuevoEstado) => {
  const normalizado = normalizarEstadoTesoreria(nuevoEstado);
  const estadoActualizado = {
    ...normalizado,
    ultimaSincronizacion: new Date().toISOString()
  };

  localStorage.setItem(STORAGE_KEYS.TESORERIA, JSON.stringify(estadoActualizado));

  try {
    const docRef = doc(db, 'igc_config', 'tesoreria_general');
    await setDoc(docRef, estadoActualizado);
  } catch (err) {
    console.warn('Tesorería guardada en caché local:', err);
  }

  return estadoActualizado;
};

// Reiniciar todos los saldos y movimientos de Tesorería a 0 (Conservando las cuentas creadas)
export const resetTreasuryToZero = async () => {
  const actual = await getTreasuryData();
  const limpio = {
    ...actual,
    tasaBCV: Number(actual?.tasaBCV) || 45.5,
    cajaPrincipalUSD: {
      ...(actual?.cajaPrincipalUSD || {}),
      saldoTotalUSD: 0,
      baseMinimaUSD: Number(actual?.cajaPrincipalUSD?.baseMinimaUSD ?? 4000),
      ultimaActualizacion: new Date().toISOString()
    },
    accionistas: (actual?.accionistas || INITIAL_TREASURY_STATE.accionistas).map((a) => ({
      ...a,
      saldoCustodiaUSD: 0,
      ultimaOperacion: 'Saldo reiniciado a 0.00'
    })),
    plataformasUSD: (actual?.plataformasUSD || INITIAL_TREASURY_STATE.plataformasUSD).map((p) => ({
      ...p,
      saldoUSD: 0
    })),
    bancosNacionalesBs: (actual?.bancosNacionalesBs || INITIAL_TREASURY_STATE.bancosNacionalesBs).map((b) => ({
      ...b,
      saldoInicialBs: 0,
      ingresosAcumuladosBs: 0,
      egresosAcumuladosBs: 0,
      saldoActualBs: 0
    })),
    bitacoraMovimientos: []
  };
  return await saveTreasuryData(limpio);
};

// ============================================================================
// MOTOR UNIFICADO DE MOVIMIENTOS EN TESORERÍA (OPCIÓN B: SIEMPRE EN CUENTA REAL)
// ============================================================================
export const ejecutarMovimientoEnTesoreria = async ({
  origenTipo = 'ACCIONISTA', // 'ACCIONISTA' | 'PLATAFORMA_USD' | 'BANCO_BS'
  cuentaId = 'acc-deivy',
  tipoMovimiento = 'EGRESO', // 'INGRESO' | 'EGRESO'
  monto = 0,
  moneda = 'USD', // 'USD' | 'BS'
  concepto = '',
  responsable = 'Ing. Deivy Meléndez',
  referenciaFactura = '',
  otFolio = ''
}) => {
  const tesoreria = await getTreasuryData();
  const tasa = Number(tesoreria.tasaBCV) || 45.5;
  const valorInput = Math.abs(Number(monto) || 0);
  const factor = tipoMovimiento === 'INGRESO' ? 1 : -1;

  // Si algún llamado antiguo envía 'CAJA_USD', enrutarlo automáticamente a Custodia de Accionista para no crear saldos fantasma
  const tipoEfectivo = origenTipo === 'CAJA_USD' ? 'ACCIONISTA' : origenTipo;
  const idCuentaEfectiva =
    !cuentaId || cuentaId === 'caja-principal-usd'
      ? tesoreria.accionistas?.[0]?.id || 'acc-deivy'
      : cuentaId;

  let nombreCuenta = 'Custodia de Accionista';
  let monedaRealCuenta = 'USD';
  let montoAplicadoEnCuenta = valorInput;
  let equivalenteUSD = valorInput;

  if (tipoEfectivo === 'ACCIONISTA') {
    monedaRealCuenta = 'USD';
    montoAplicadoEnCuenta = moneda === 'BS' ? Number((valorInput / tasa).toFixed(2)) : valorInput;
    equivalenteUSD = montoAplicadoEnCuenta;
    tesoreria.accionistas = (tesoreria.accionistas || []).map((acc) => {
      if (acc.id === idCuentaEfectiva) {
        nombreCuenta = `Custodia: ${acc.nombre}`;
        return {
          ...acc,
          saldoCustodiaUSD: Number(
            (Number(acc.saldoCustodiaUSD || 0) + factor * montoAplicadoEnCuenta).toFixed(2)
          ),
          ultimaOperacion: `${tipoMovimiento}: ${concepto}`
        };
      }
      return acc;
    });
  } else if (tipoEfectivo === 'PLATAFORMA_USD') {
    monedaRealCuenta = 'USD';
    montoAplicadoEnCuenta = moneda === 'BS' ? Number((valorInput / tasa).toFixed(2)) : valorInput;
    equivalenteUSD = montoAplicadoEnCuenta;
    tesoreria.plataformasUSD = (tesoreria.plataformasUSD || []).map((p) => {
      if (p.id === idCuentaEfectiva) {
        nombreCuenta = p.nombre;
        return {
          ...p,
          saldoUSD: Number(
            (Number(p.saldoUSD || 0) + factor * montoAplicadoEnCuenta).toFixed(2)
          )
        };
      }
      return p;
    });
  } else if (tipoEfectivo === 'BANCO_BS') {
    monedaRealCuenta = 'BS';
    // Si el usuario ingresó el monto en USD pero eligió pagar desde un Banco en Bs, convertir a Bs con tasa BCV
    montoAplicadoEnCuenta =
      moneda === 'USD' ? Number((valorInput * tasa).toFixed(2)) : valorInput;
    equivalenteUSD =
      moneda === 'USD' ? valorInput : Number((valorInput / tasa).toFixed(2));

    tesoreria.bancosNacionalesBs = (tesoreria.bancosNacionalesBs || []).map((b) => {
      if (b.id === idCuentaEfectiva) {
        nombreCuenta = b.nombre;
        const nuevosIngresos =
          Number(b.ingresosAcumuladosBs || 0) +
          (tipoMovimiento === 'INGRESO' ? montoAplicadoEnCuenta : 0);
        const nuevosEgresos =
          Number(b.egresosAcumuladosBs || 0) +
          (tipoMovimiento === 'EGRESO' ? montoAplicadoEnCuenta : 0);
        const nuevoSaldo =
          Number(b.saldoInicialBs || 0) + nuevosIngresos - nuevosEgresos;
        return {
          ...b,
          ingresosAcumuladosBs: Number(nuevosIngresos.toFixed(2)),
          egresosAcumuladosBs: Number(nuevosEgresos.toFixed(2)),
          saldoActualBs: Number(nuevoSaldo.toFixed(2))
        };
      }
      return b;
    });
  }

  const nuevoMovimiento = {
    id: 'mov-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    fecha: new Date().toISOString().slice(0, 10),
    origenTipo: tipoEfectivo,
    cuentaId: idCuentaEfectiva,
    cuentaNombre: nombreCuenta,
    tipoMovimiento,
    moneda: monedaRealCuenta,
    monto: montoAplicadoEnCuenta,
    equivalenteUSD,
    concepto:
      `${concepto || 'Operación de tesorería'}` +
      (referenciaFactura ? ` [Fact: ${referenciaFactura}]` : '') +
      (otFolio ? ` [OT: ${otFolio}]` : ''),
    responsable
  };

  tesoreria.bitacoraMovimientos = [
    nuevoMovimiento,
    ...(tesoreria.bitacoraMovimientos || [])
  ];

  const tesoreriaGuardada = await saveTreasuryData(tesoreria);
  return {
    tesoreria: tesoreriaGuardada,
    movimiento: nuevoMovimiento
  };
};

// Revertir y eliminar un movimiento de la bitácora de Tesorería (devolviendo el saldo a su cuenta real)
export const revertirMovimientoTesoreria = async (movimientoId) => {
  const tesoreria = await getTreasuryData();
  const mov = (tesoreria.bitacoraMovimientos || []).find((m) => m.id === movimientoId);
  if (!mov) return tesoreria;

  const valor = Math.abs(Number(mov.monto) || 0);
  // Si era INGRESO restamos; si era EGRESO devolvemos (+) el dinero a la cuenta
  const factorInverso = mov.tipoMovimiento === 'INGRESO' ? -1 : 1;

  if (mov.origenTipo === 'ACCIONISTA' || mov.origenTipo === 'CAJA_USD') {
    tesoreria.accionistas = (tesoreria.accionistas || []).map((acc) => {
      if (acc.id === mov.cuentaId || `Custodia: ${acc.nombre}` === mov.cuentaNombre) {
        return {
          ...acc,
          saldoCustodiaUSD: Number(
            (Number(acc.saldoCustodiaUSD || 0) + factorInverso * valor).toFixed(2)
          )
        };
      }
      return acc;
    });
  } else if (mov.origenTipo === 'PLATAFORMA_USD') {
    tesoreria.plataformasUSD = (tesoreria.plataformasUSD || []).map((p) => {
      if (p.id === mov.cuentaId || p.nombre === mov.cuentaNombre) {
        return {
          ...p,
          saldoUSD: Number((Number(p.saldoUSD || 0) + factorInverso * valor).toFixed(2))
        };
      }
      return p;
    });
  } else if (mov.origenTipo === 'BANCO_BS') {
    tesoreria.bancosNacionalesBs = (tesoreria.bancosNacionalesBs || []).map((b) => {
      if (b.id === mov.cuentaId || b.nombre === mov.cuentaNombre) {
        const nuevosIngresos =
          mov.tipoMovimiento === 'INGRESO'
            ? Math.max(0, Number(b.ingresosAcumuladosBs || 0) - valor)
            : Number(b.ingresosAcumuladosBs || 0);
        const nuevosEgresos =
          mov.tipoMovimiento === 'EGRESO'
            ? Math.max(0, Number(b.egresosAcumuladosBs || 0) - valor)
            : Number(b.egresosAcumuladosBs || 0);
        return {
          ...b,
          ingresosAcumuladosBs: Number(nuevosIngresos.toFixed(2)),
          egresosAcumuladosBs: Number(nuevosEgresos.toFixed(2)),
          saldoActualBs: Number(
            (Number(b.saldoInicialBs || 0) + nuevosIngresos - nuevosEgresos).toFixed(2)
          )
        };
      }
      return b;
    });
  }

  tesoreria.bitacoraMovimientos = (tesoreria.bitacoraMovimientos || []).filter(
    (m) => m.id !== movimientoId
  );

  return await saveTreasuryData(tesoreria);
};

export const conciliarCobroEnTesoreria = async ({
  destinoCategoria,
  cuentaId,
  monto,
  moneda,
  concepto,
  responsable = 'Administración Fiscal',
  referenciaFactura = ''
}) => {
  const res = await ejecutarMovimientoEnTesoreria({
    origenTipo: destinoCategoria === 'CAJA_USD' ? 'ACCIONISTA' : destinoCategoria,
    cuentaId,
    tipoMovimiento: 'INGRESO',
    monto,
    moneda: moneda || (destinoCategoria === 'BANCO_BS' ? 'BS' : 'USD'),
    concepto: concepto || 'Conciliación de factura cobrada',
    responsable,
    referenciaFactura
  });
  return res.tesoreria;
};

// ============================================================================
// 3. BASE DE DATOS PROPIA DE PARTIDAS (INVENTARIO MAESTRO APU DE IGC INTEGRA)
// ============================================================================
export const INITIAL_MASTER_CATALOG_SEED = [
  {
    id: 'apu-hcc-mat01',
    codigo: 'MAT-01',
    capitulo: 'CAPITULO I: SEÑALÉTICA E INFRAESTRUCTURA ARQUITECTÓNICA',
    subCapitulo: 'FABRICACION DE IDENTIFICACION NUMERICO DE PISOS EN ACERO INOXIDABLE',
    tituloPartida: 'SUMINISTRO DE MATERIAL',
    descripcion:
      'SUMINISTRO DE LÀMINAS DE ACERO INOXIDABLE CAL 20 PARA IDENTIFICACÒN NUMÈRICA DE PISO DEL 1 AL 10 , PB , S1 ,S2Y S3',
    incluye:
      'CORTE LASER , DOBLEZ Y ARMADO DE FAJAS PARA LETRAS DE DIMENSIONES DE 58 CM DE ALTO POR 05 CM DE ANCHO',
    unidad: 'UND',
    precioUnitarioUSD: 205.43
  },
  {
    id: 'apu-hvac-001',
    codigo: 'HVAC-01',
    capitulo: 'CAPITULO II: CLIMATIZACIÓN HOSPITALARIA Y AGUA HELADA',
    subCapitulo: 'MANTENIMIENTO MAYOR DE ENFRIADORES DE LÍQUIDO (CHILLERS)',
    tituloPartida: 'SERVICIO HIDROQUÍMICO Y MECÁNICO A CHILLER TORNILLO',
    descripcion:
      'DESINCRUSTACION CONTROLADA DE SERPENTINES CONDENSADORES, PRUEBA DE ACIDEZ DE ACEITE Y VERIFICACION DE SUBENFRIAMIENTO',
    incluye: 'QUÍMICOS BIODEGRADABLES, MANO DE OBRA ESPECIALIZADA Y PROTOCOLO DE PRUEBAS',
    unidad: 'SERV',
    precioUnitarioUSD: 850.0
  }
];

export const getMasterCatalog = async () => {
  const eliminados = obtenerSetEliminados(STORAGE_KEYS.DELETED_CATALOG_APU);
  const mapa = new Map();

  try {
    const snap = await getDocs(collection(db, 'masterCatalog'));
    snap.forEach((d) => {
      if (!eliminados.has(d.id)) {
        mapa.set(d.id, { ...d.data(), id: d.id });
      }
    });
  } catch (err) {
    console.warn('Leyendo base de datos de partidas desde almacenamiento local:', err);
  }

  const guardados = JSON.parse(localStorage.getItem(STORAGE_KEYS.CATALOGO_APU) || 'null');
  if (Array.isArray(guardados)) {
    guardados.forEach((loc) => {
      if (loc && loc.id && !eliminados.has(loc.id) && !mapa.has(loc.id)) {
        mapa.set(loc.id, loc);
      }
    });
  } else if (mapa.size === 0 && guardados === null) {
    INITIAL_MASTER_CATALOG_SEED.forEach((item) => {
      if (!eliminados.has(item.id)) mapa.set(item.id, item);
    });
  }

  const lista = Array.from(mapa.values());
  localStorage.setItem(STORAGE_KEYS.CATALOGO_APU, JSON.stringify(lista));
  return lista;
};

export const saveMasterCatalogItem = async (item) => {
  const actual = await getMasterCatalog();
  const idDoc = item.id || 'apu-' + Date.now();
  const payload = {
    ...item,
    id: idDoc,
    codigo: (item.codigo || `IGC-${String(actual.length + 1).padStart(2, '0')}`).toUpperCase(),
    capitulo: (item.capitulo || 'CAPITULO I: INGENIERÍA Y MANTENIMIENTO').toUpperCase(),
    subCapitulo: (item.subCapitulo || item.capitulo || 'ALCANCE TÉCNICO GENERAL').toUpperCase(),
    tituloPartida: (item.tituloPartida || '').toUpperCase(),
    descripcion: (item.descripcion || '').toUpperCase(),
    incluye: (item.incluye || '').toUpperCase(),
    unidad: (item.unidad || 'UND').toUpperCase(),
    precioUnitarioUSD: Number(item.precioUnitarioUSD) || 0,
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'masterCatalog', idDoc), payload, { merge: true });
  } catch (err) {
    console.warn('Partida guardada en base de datos local:', err);
  }

  const existe = actual.some((x) => x.id === idDoc || x.codigo === payload.codigo);
  const listaActualizada = existe
    ? actual.map((x) => (x.id === idDoc || x.codigo === payload.codigo ? payload : x))
    : [payload, ...actual];

  localStorage.setItem(STORAGE_KEYS.CATALOGO_APU, JSON.stringify(listaActualizada));
  return payload;
};

export const deleteMasterCatalogItem = async (id) => {
  if (!id) return false;
  agregarASetEliminados(STORAGE_KEYS.DELETED_CATALOG_APU, [id]);

  const actual = await getMasterCatalog();
  const lista = actual.filter((x) => x.id !== id);
  localStorage.setItem(STORAGE_KEYS.CATALOGO_APU, JSON.stringify(lista));

  try {
    await deleteDoc(doc(db, 'masterCatalog', id)).catch(() => {});
  } catch (err) {
    console.warn(err);
  }
  return true;
};

// ============================================================================
// 4. PRESUPUESTOS Y PROPUESTAS (CON ID DE FIREBASE PROTEGIDO)
// ============================================================================
export const INITIAL_BUDGETS_SEED = [];

export const getBudgets = async () => {
  const eliminados = obtenerSetEliminados(STORAGE_KEYS.DELETED_BUDGETS);
  const mapa = new Map();

  try {
    const [snapBudgets, snapPresupuestos] = await Promise.all([
      getDocs(collection(db, 'budgets')).catch(() => null),
      getDocs(collection(db, 'presupuestos')).catch(() => null)
    ]);

    if (snapBudgets) {
      snapBudgets.forEach((d) => {
        const data = d.data() || {};
        if (!eliminados.has(d.id) && !(data.id && eliminados.has(data.id))) {
          mapa.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
        }
      });
    }

    if (snapPresupuestos) {
      snapPresupuestos.forEach((d) => {
        const data = d.data() || {};
        if (
          !eliminados.has(d.id) &&
          !(data.id && eliminados.has(data.id)) &&
          !mapa.has(d.id)
        ) {
          mapa.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
        }
      });
    }
  } catch (err) {
    console.warn('Usando caché local de presupuestos:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRESUPUESTOS) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (loc && loc.id && !eliminados.has(loc.id) && !mapa.has(loc.id)) {
          mapa.set(loc.id, loc);
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const lista = Array.from(mapa.values());
  localStorage.setItem(STORAGE_KEYS.PRESUPUESTOS, JSON.stringify(lista));
  return lista;
};

export const createBudget = async (budgetData) => {
  const docId = budgetData.id || 'bud-' + Date.now();
  const nuevo = {
    ...budgetData,
    id: docId,
    facturasEmitidas: Array.isArray(budgetData.facturasEmitidas)
      ? budgetData.facturasEmitidas
      : [],
    conciliado: Boolean(budgetData.conciliado),
    createdAt: budgetData.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const eliminados = obtenerSetEliminados(STORAGE_KEYS.DELETED_BUDGETS);
  if (eliminados.has(docId)) {
    eliminados.delete(docId);
    localStorage.setItem(
      STORAGE_KEYS.DELETED_BUDGETS,
      JSON.stringify(Array.from(eliminados))
    );
  }

  try {
    await setDoc(doc(db, 'budgets', docId), nuevo);
  } catch (err) {
    console.warn('Presupuesto guardado en caché local:', err);
  }

  const actuales = await getBudgets();
  const actualizados = [nuevo, ...actuales.filter((b) => b.id !== docId)];
  localStorage.setItem(STORAGE_KEYS.PRESUPUESTOS, JSON.stringify(actualizados));
  return nuevo;
};

export const updateBudget = async (id, updates) => {
  const actuales = await getBudgets();
  const previo = actuales.find((b) => b.id === id) || {};
  const actualizado = {
    ...previo,
    ...updates,
    id,
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'budgets', id), actualizado);
  } catch (err) {
    console.warn('Actualizando presupuesto en caché local:', err);
  }

  const actualizados = actuales.map((b) => (b.id === id ? actualizado : b));
  localStorage.setItem(STORAGE_KEYS.PRESUPUESTOS, JSON.stringify(actualizados));
  return actualizado;
};

export const updateBudgetStatus = async (id, status, extra = {}) => {
  return await updateBudget(id, {
    status,
    estadoComercial: status,
    ...extra
  });
};

export const deleteBudget = async (id) => {
  if (!id) return false;
  agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [id]);

  const actuales = await getBudgets();
  const objetivo = actuales.find((b) => b.id === id);
  const filtrados = actuales.filter((b) => b.id !== id);
  localStorage.setItem(STORAGE_KEYS.PRESUPUESTOS, JSON.stringify(filtrados));

  try {
    await Promise.all([
      deleteDoc(doc(db, 'budgets', id)).catch(() => {}),
      deleteDoc(doc(db, 'presupuestos', id)).catch(() => {})
    ]);

    const [snapB, snapP] = await Promise.all([
      getDocs(collection(db, 'budgets')).catch(() => null),
      getDocs(collection(db, 'presupuestos')).catch(() => null)
    ]);
    const promesas = [];
    if (snapB) {
      snapB.forEach((d) => {
        const data = d.data() || {};
        if (
          d.id === id ||
          data.id === id ||
          (objetivo?.codigo && data.codigo === objetivo.codigo)
        ) {
          agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [d.id]);
          promesas.push(deleteDoc(doc(db, 'budgets', d.id)).catch(() => {}));
        }
      });
    }
    if (snapP) {
      snapP.forEach((d) => {
        const data = d.data() || {};
        if (
          d.id === id ||
          data.id === id ||
          (objetivo?.codigo && data.codigo === objetivo.codigo)
        ) {
          agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [d.id]);
          promesas.push(deleteDoc(doc(db, 'presupuestos', d.id)).catch(() => {}));
        }
      });
    }
    await Promise.all(promesas);
  } catch (err) {
    console.warn('Eliminando presupuesto en caché local:', err);
  }

  return true;
};

export const clearAllBudgetsToZero = async () => {
  const actuales = await getBudgets();
  const ids = actuales.map((b) => b.id);
  agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [
    ...ids,
    'bud-hcc-001',
    'bud-cmc-001',
    'bud-001',
    'bud-002'
  ]);
  localStorage.setItem(STORAGE_KEYS.PRESUPUESTOS, JSON.stringify([]));
  localStorage.removeItem('igc_budgets_cache_v2');

  try {
    const [snapB, snapP] = await Promise.all([
      getDocs(collection(db, 'budgets')).catch(() => null),
      getDocs(collection(db, 'presupuestos')).catch(() => null)
    ]);
    const promesas = [];
    if (snapB) {
      snapB.forEach((d) => {
        agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [d.id]);
        promesas.push(deleteDoc(doc(db, 'budgets', d.id)).catch(() => {}));
      });
    }
    if (snapP) {
      snapP.forEach((d) => {
        agregarASetEliminados(STORAGE_KEYS.DELETED_BUDGETS, [d.id]);
        promesas.push(deleteDoc(doc(db, 'presupuestos', d.id)).catch(() => {}));
      });
    }
    await Promise.all(promesas);
  } catch {
    // Ignorar
  }
  return true;
};

export const convertBudgetToWorkOrder = async (budget) => {
  const otsLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
  const numsExistentes = (Array.isArray(otsLocales) ? otsLocales : [])
    .map((o) => {
      const m = String(o?.folio || '').match(/^OT-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !isNaN(n) && n >= 100 && n < 10000);

  const siguienteNum = numsExistentes.length > 0 ? Math.max(...numsExistentes) + 1 : 100;
  const folioOT = `OT-${String(siguienteNum).padStart(5, '0')}`;
  const otId = 'ot-' + Date.now();

  const actividadesDesdePartidas = (budget.items || []).map((it, idx) => ({
    id: `act-bud-${Date.now()}-${idx}`,
    descripcion: `${it.codigo}: ${it.tituloPartida ? it.tituloPartida + ' - ' : ''}${
      it.descripcion
    } (Cant: ${it.cantidad})`,
    completada: false
  }));

  const nuevaOT = {
    id: otId,
    folio: folioOT,
    presupuestoOrigenId: budget.id,
    presupuestoCodigo: budget.codigo || budget.code || 'P-APU',
    titulo: budget.titulo || budget.title || 'Ejecución de Propuesta Aprobada',
    title: budget.titulo || budget.title || 'Ejecución de Propuesta Aprobada',
    equipoNombre: `Proyecto: ${budget.titulo || budget.title}`,
    equipmentName: `Proyecto: ${budget.titulo || budget.title}`,
    ubicacion: budget.clienteNombre || budget.clientName || 'Sede Cliente',
    clienteNombre: budget.clienteNombre || budget.clientName || 'Cliente Corporativo',
    sedeId: budget.sedeId || budget.zoneId || '',
    zoneId: budget.sedeId || budget.zoneId || '',
    estado: 'Por Hacer',
    status: 'Por Hacer',
    prioridad: 'Alta',
    priority: 'Alta',
    tipo: 'Proyecto / Presupuesto APU',
    tecnicoAsignado: 'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
    avancePct: 0,
    actividades: actividadesDesdePartidas,
    fotosEvidencia: [],
    diagnosticoIA: `Orden de Trabajo generada desde Oferta N° ${
      budget.codigo || budget.code
    } para ${budget.clienteNombre}. Tiempo de ejecución comprometido: ${
      budget.tiempoEjecucion || '7 días calendario'
    }.`,
    costoTotalUSD: 0,
    fechaProgramada: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'workOrders', otId), nuevaOT);
  } catch (err) {
    console.warn('OT guardada en caché local:', err);
  }

  const nuevaListaOTs = [nuevaOT, ...(Array.isArray(otsLocales) ? otsLocales : [])];
  localStorage.setItem('igc_workorders_cache', JSON.stringify(nuevaListaOTs));

  if (budget.id) {
    await updateBudget(budget.id, {
      workOrderId: otId,
      folioOTVinculada: folioOT,
      estadoOT: 'En Ejecución'
    });
  }

  return nuevaOT;
};

// ============================================================================
// 5. MOTOR DE INFORMES TÉCNICOS Y CARTAS CORPORATIVAS (CON BORRADO REAL)
// ============================================================================
export const INITIAL_CORP_DOCS_SEED = [];

export const getCorporateDocuments = async () => {
  const eliminados = obtenerSetEliminados(STORAGE_KEYS.DELETED_CORP_DOCS);
  const mapa = new Map();

  try {
    const snap = await getDocs(collection(db, 'corporateDocuments'));
    snap.forEach((d) => {
      if (!eliminados.has(d.id)) {
        mapa.set(d.id, { ...d.data(), id: d.id });
      }
    });
  } catch (err) {
    console.warn('Leyendo informes y cartas corporativas desde caché local:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.CORP_DOCS) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (loc && loc.id && !eliminados.has(loc.id) && !mapa.has(loc.id)) {
          mapa.set(loc.id, loc);
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const lista = Array.from(mapa.values());
  localStorage.setItem(STORAGE_KEYS.CORP_DOCS, JSON.stringify(lista));
  return lista;
};

export const saveCorporateDocument = async (docData) => {
  const idDoc = docData.id || 'doc-' + Date.now();
  const payload = {
    ...docData,
    id: idDoc,
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'corporateDocuments', idDoc), payload);
  } catch (err) {
    console.warn('Documento corporativo respaldado localmente:', err);
  }

  const actuales = await getCorporateDocuments();
  const existe = actuales.some((d) => d.id === idDoc);
  const actualizados = existe
    ? actuales.map((d) => (d.id === idDoc ? payload : d))
    : [payload, ...actuales];

  localStorage.setItem(STORAGE_KEYS.CORP_DOCS, JSON.stringify(actualizados));
  return payload;
};

export const deleteCorporateDocument = async (id) => {
  if (!id) return false;
  agregarASetEliminados(STORAGE_KEYS.DELETED_CORP_DOCS, [id]);

  const actuales = await getCorporateDocuments();
  const filtrados = actuales.filter((d) => d.id !== id);
  localStorage.setItem(STORAGE_KEYS.CORP_DOCS, JSON.stringify(filtrados));

  try {
    await deleteDoc(doc(db, 'corporateDocuments', id)).catch(() => {});
  } catch (err) {
    console.warn(err);
  }
  return true;
};

export const clearAllCorporateDocsToZero = async () => {
  const actuales = await getCorporateDocuments();
  const ids = actuales.map((d) => d.id);
  agregarASetEliminados(STORAGE_KEYS.DELETED_CORP_DOCS, [...ids, 'doc-hcc-001']);
  localStorage.setItem(STORAGE_KEYS.CORP_DOCS, JSON.stringify([]));

  for (const idBorrar of ids) {
    try {
      await deleteDoc(doc(db, 'corporateDocuments', idBorrar)).catch(() => {});
    } catch {
      // Ignorar
    }
  }
  return true;
};

// ============================================================================
// 6. TRANSACCIONES DE GASTOS, COMPRAS Y CXP (CONECTADAS A LAS 3 FUENTES REALES)
// ============================================================================
export const getTransactions = async () => {
  const eliminados = obtenerSetEliminados(STORAGE_KEYS.DELETED_TRANSACTIONS);
  const mapa = new Map();

  try {
    const snap = await getDocs(collection(db, 'transactions'));
    snap.forEach((d) => {
      const data = d.data() || {};
      if (!eliminados.has(d.id) && !(data.id && eliminados.has(data.id))) {
        mapa.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
      }
    });
  } catch (err) {
    console.warn('Usando transacciones locales:', err);
  }

  try {
    const locales = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRANSACCIONES) || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((t) => {
        if (t && t.id && !eliminados.has(t.id) && !mapa.has(t.id)) {
          mapa.set(t.id, t);
        }
      });
    }
  } catch {
    // Fallback vacío
  }

  const lista = Array.from(mapa.values());
  localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify(lista));
  return lista;
};

export const addTransaction = async (trxData) => {
  const idDoc = trxData.id || 'trx-' + Date.now();
  const tasaActual = Number(trxData.tasaBCV) || 45.5;
  const moneda = trxData.moneda || 'USD';
  const montoOriginal = Number(trxData.montoOriginal || trxData.montoUSD || trxData.amount || 0);
  const montoEquivalenteUSD =
    moneda === 'BS'
      ? Number((montoOriginal / tasaActual).toFixed(2))
      : Number(montoOriginal.toFixed(2));

  let movimientoTesoreriaId = trxData.movimientoTesoreriaId || '';
  let cuentaPagadoraNombre = trxData.cuentaPagadoraNombre || '';

  // Si es un EGRESO o INGRESO ya ejecutado, descontarlo/sumarlo directamente de la cuenta real elegida
  if (
    trxData.afectarTesoreria !== false &&
    trxData.estado !== 'PENDIENTE' &&
    trxData.tipo !== 'CXP' &&
    trxData.origenTipoCuenta
  ) {
    const resMov = await ejecutarMovimientoEnTesoreria({
      origenTipo: trxData.origenTipoCuenta === 'CAJA_USD' ? 'ACCIONISTA' : trxData.origenTipoCuenta,
      cuentaId: trxData.cuentaId || 'acc-deivy',
      tipoMovimiento: trxData.tipo === 'INGRESO' ? 'INGRESO' : 'EGRESO',
      monto: montoOriginal,
      moneda,
      concepto: `${trxData.categoria || 'Gasto Operativo'}: ${trxData.concepto || ''}`,
      responsable: trxData.responsable || 'Ing. Deivy Meléndez',
      referenciaFactura: trxData.tieneFacturaFiscal ? trxData.numeroFacturaFiscal : '',
      otFolio: trxData.otFolio || ''
    });
    movimientoTesoreriaId = resMov.movimiento.id;
    cuentaPagadoraNombre = resMov.movimiento.cuentaNombre;
  }

  const nueva = {
    ...trxData,
    id: idDoc,
    fecha: trxData.fecha || new Date().toISOString().slice(0, 10),
    moneda,
    montoOriginal,
    montoUSD: montoEquivalenteUSD,
    amount: montoEquivalenteUSD,
    movimientoTesoreriaId,
    cuentaPagadoraNombre,
    tieneFacturaFiscal: Boolean(trxData.tieneFacturaFiscal),
    numeroFacturaFiscal: trxData.numeroFacturaFiscal || '',
    numeroControlSENIAT: trxData.numeroControlSENIAT || '',
    rifProveedor: trxData.rifProveedor || '',
    ivaFacturaUSD: Number(trxData.ivaFacturaUSD || 0),
    createdAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'transactions', idDoc), nueva);
  } catch (err) {
    console.warn('Transacción guardada en local:', err);
  }

  const actuales = await getTransactions();
  const actualizadas = [nueva, ...actuales.filter((t) => t.id !== idDoc)];
  localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify(actualizadas));

  // Si está vinculada a una Orden de Trabajo (OT), sumar a su costo acumulado
  if (nueva.otId) {
    try {
      const ots = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      const otActualizada = ots.map((o) => {
        if (o.id === nueva.otId || o.folio === nueva.otFolio) {
          const gastosPrevios = Array.isArray(o.gastosAsociados) ? o.gastosAsociados : [];
          const nuevoCostoTotal =
            Number(o.costoTotalUSD || 0) + Number(nueva.montoUSD || 0);
          return {
            ...o,
            costoTotalUSD: Number(nuevoCostoTotal.toFixed(2)),
            gastosAsociados: [nueva, ...gastosPrevios]
          };
        }
        return o;
      });
      localStorage.setItem('igc_workorders_cache', JSON.stringify(otActualizada));
    } catch {
      // Ignorar
    }
  }

  return nueva;
};

export const updateTransaction = async (id, updates) => {
  const actuales = await getTransactions();
  const previo = actuales.find((t) => t.id === id) || {};
  const actualizada = { ...previo, ...updates, id };

  try {
    await setDoc(doc(db, 'transactions', id), actualizada);
  } catch {
    // Local
  }

  const actualizadas = actuales.map((t) => (t.id === id ? actualizada : t));
  localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify(actualizadas));
  return actualizada;
};

export const deleteTransaction = async (id) => {
  if (!id) return false;
  agregarASetEliminados(STORAGE_KEYS.DELETED_TRANSACTIONS, [id, 'trx-001', 'trx-002']);

  const actuales = await getTransactions();
  const objetivo = actuales.find((t) => t.id === id);

  if (objetivo && objetivo.movimientoTesoreriaId) {
    await revertirMovimientoTesoreria(objetivo.movimientoTesoreriaId);
  }

  const filtradas = actuales.filter((t) => t.id !== id);
  localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify(filtradas));

  try {
    await deleteDoc(doc(db, 'transactions', id)).catch(() => {});
    const snap = await getDocs(collection(db, 'transactions')).catch(() => null);
    if (snap) {
      const promesas = [];
      snap.forEach((d) => {
        const data = d.data() || {};
        if (
          d.id === id ||
          data.id === id ||
          (objetivo?.concepto && data.concepto === objetivo.concepto && data.montoUSD === objetivo.montoUSD)
        ) {
          agregarASetEliminados(STORAGE_KEYS.DELETED_TRANSACTIONS, [d.id]);
          promesas.push(deleteDoc(doc(db, 'transactions', d.id)).catch(() => {}));
        }
      });
      await Promise.all(promesas);
    }
  } catch {
    // Eliminado en local
  }
  return true;
};

export const clearAllTransactionsToZero = async () => {
  const actuales = await getTransactions();
  const ids = actuales.map((t) => t.id);
  agregarASetEliminados(STORAGE_KEYS.DELETED_TRANSACTIONS, [
    ...ids,
    'trx-001',
    'trx-002',
    'trx-seed-1',
    'trx-seed-2'
  ]);
  localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify([]));
  localStorage.removeItem('igc_transactions_cache');

  try {
    const snap = await getDocs(collection(db, 'transactions')).catch(() => null);
    if (snap) {
      const promesas = [];
      snap.forEach((d) => {
        agregarASetEliminados(STORAGE_KEYS.DELETED_TRANSACTIONS, [d.id]);
        promesas.push(deleteDoc(doc(db, 'transactions', d.id)).catch(() => {}));
      });
      await Promise.all(promesas);
    }
  } catch {
    // Ignorar
  }
  return true;
};

// ============================================================================
// 7. VALORIZACIÓN EN TIEMPO REAL DE MATERIALES, REPUESTOS Y HERRAMIENTAS (MÓDULO 8)
// ============================================================================
export const getKardexValuationSummary = async () => {
  const eliminadosKardex = obtenerSetEliminados(STORAGE_KEYS.DELETED_KARDEX);
  ['rep-001', 'rep-002', 'rep-003'].forEach((seedId) => eliminadosKardex.add(seedId));

  const mapaItems = new Map();

  try {
    const [snapKdx, snapInv] = await Promise.all([
      getDocs(collection(db, 'kardexItems')).catch(() => null),
      getDocs(collection(db, 'inventory')).catch(() => null)
    ]);

    if (snapKdx) {
      snapKdx.forEach((d) => {
        const data = d.data() || {};
        if (!eliminadosKardex.has(d.id) && !(data.id && eliminadosKardex.has(data.id))) {
          mapaItems.set(d.id, { ...data, id: d.id });
        }
      });
    }
    if (snapInv) {
      snapInv.forEach((d) => {
        const data = d.data() || {};
        if (
          !eliminadosKardex.has(d.id) &&
          !(data.id && eliminadosKardex.has(data.id)) &&
          !mapaItems.has(d.id)
        ) {
          mapaItems.set(d.id, { ...data, id: d.id });
        }
      });
    }
  } catch {
    // Fallback local
  }

  try {
    const localesV1 = JSON.parse(localStorage.getItem(STORAGE_KEYS.KARDEX) || '[]');
    const localesV2 = JSON.parse(localStorage.getItem(STORAGE_KEYS.KARDEX_V2) || '[]');
    [...(Array.isArray(localesV2) ? localesV2 : []), ...(Array.isArray(localesV1) ? localesV1 : [])].forEach(
      (loc) => {
        if (loc && loc.id && !eliminadosKardex.has(loc.id) && !mapaItems.has(loc.id)) {
          mapaItems.set(loc.id, loc);
        }
      }
    );
  } catch {
    // Fallback vacío
  }

  const items = Array.from(mapaItems.values());
  localStorage.setItem(STORAGE_KEYS.KARDEX, JSON.stringify(items));
  localStorage.setItem(STORAGE_KEYS.KARDEX_V2, JSON.stringify(items));

  const valorTotalAlmacenUSD = items.reduce(
    (acc, item) =>
      acc +
      (Number(item.stockActual ?? item.cantidad ?? 0) || 0) *
        (Number(item.costoUnitarioUSD ?? item.precioUnitarioUSD ?? 0) || 0),
    0
  );

  return {
    items,
    totalItemsCount: items.length,
    valorTotalAlmacenUSD: Number(valorTotalAlmacenUSD.toFixed(2))
  };
};

export const deleteKardexItem = async (id) => {
  if (!id) return false;
  agregarASetEliminados(STORAGE_KEYS.DELETED_KARDEX, [id]);

  const resumen = await getKardexValuationSummary();
  const filtrados = (resumen.items || []).filter((i) => i.id !== id);
  localStorage.setItem(STORAGE_KEYS.KARDEX, JSON.stringify(filtrados));
  localStorage.setItem(STORAGE_KEYS.KARDEX_V2, JSON.stringify(filtrados));

  try {
    await Promise.all([
      deleteDoc(doc(db, 'kardexItems', id)).catch(() => {}),
      deleteDoc(doc(db, 'inventory', id)).catch(() => {})
    ]);
  } catch {
    // Ignorar
  }
  return true;
};

export const clearAllKardexToZero = async () => {
  const resumen = await getKardexValuationSummary();
  const ids = (resumen.items || []).map((i) => i.id);
  agregarASetEliminados(STORAGE_KEYS.DELETED_KARDEX, [
    ...ids,
    'rep-001',
    'rep-002',
    'rep-003'
  ]);
  localStorage.setItem(STORAGE_KEYS.KARDEX, JSON.stringify([]));
  localStorage.setItem(STORAGE_KEYS.KARDEX_V2, JSON.stringify([]));

  try {
    const [snapKdx, snapInv] = await Promise.all([
      getDocs(collection(db, 'kardexItems')).catch(() => null),
      getDocs(collection(db, 'inventory')).catch(() => null)
    ]);
    const promesas = [];
    if (snapKdx) {
      snapKdx.forEach((d) => {
        agregarASetEliminados(STORAGE_KEYS.DELETED_KARDEX, [d.id]);
        promesas.push(deleteDoc(doc(db, 'kardexItems', d.id)).catch(() => {}));
      });
    }
    if (snapInv) {
      snapInv.forEach((d) => {
        agregarASetEliminados(STORAGE_KEYS.DELETED_KARDEX, [d.id]);
        promesas.push(deleteDoc(doc(db, 'inventory', d.id)).catch(() => {}));
      });
    }
    await Promise.all(promesas);
  } catch {
    // Ignorar
  }
  return true;
};

export const resetAllFinancialAndKardexToZero = async () => {
  await Promise.all([
    resetTreasuryToZero(),
    clearAllBudgetsToZero(),
    clearAllTransactionsToZero(),
    clearAllKardexToZero()
  ]);
  return await getTreasuryData();
};

export const getFinancialSummary = async () => {
  const [budgets, transactions, treasury, kardex] = await Promise.all([
    getBudgets(),
    getTransactions(),
    getTreasuryData(),
    getKardexValuationSummary()
  ]);
  return { budgets, transactions, treasury, kardex };
};

export const seedMasterCatalog = getMasterCatalog;

// Alias universales Español / Inglés
export const obtenerPresupuestos = getBudgets;
export const fetchBudgets = getBudgets;
export const crearPresupuesto = createBudget;
export const addBudget = createBudget;
export const saveBudget = createBudget;
export const guardarPresupuesto = createBudget;
export const actualizarPresupuesto = updateBudget;
export const actualizarEstadoPresupuesto = updateBudgetStatus;
export const eliminarPresupuesto = deleteBudget;
export const convertirPresupuestoAOT = convertBudgetToWorkOrder;
export const convertBudgetToOT = convertBudgetToWorkOrder;
export const generarOTDesdePresupuesto = convertBudgetToWorkOrder;
export const obtenerTransacciones = getTransactions;
export const getCashFlow = getTransactions;
export const obtenerFlujoCaja = getTransactions;
export const registrarTransaccion = addTransaction;
export const createTransaction = addTransaction;
export const crearTransaccion = addTransaction;
export const guardarTransaccion = addTransaction;
export const actualizarTransaccion = updateTransaction;
export const eliminarTransaccion = deleteTransaction;
export const obtenerResumenFinanciero = getFinancialSummary;
export const obtenerCatalogoMaestro = getMasterCatalog;
export const getCatalog = getMasterCatalog;
export const getCatalogItems = getMasterCatalog;
export const obtenerCatalogo = getMasterCatalog;
export const guardarItemCatalogo = saveMasterCatalogItem;
export const addMasterCatalogItem = saveMasterCatalogItem;
export const createMasterCatalogItem = saveMasterCatalogItem;
export const addCatalogItem = saveMasterCatalogItem;
export const crearItemCatalogo = saveMasterCatalogItem;
export const eliminarItemCatalogo = deleteMasterCatalogItem;
export const deleteCatalogItem = deleteMasterCatalogItem;
export const obtenerDocumentosCorporativos = getCorporateDocuments;
export const guardarDocumentoCorporativo = saveCorporateDocument;
export const eliminarDocumentoCorporativo = deleteCorporateDocument;

export default {
  getAuthorizedSigners,
  saveUserSignature,
  toggleUserSignaturePermission,
  INITIAL_TREASURY_STATE,
  calcularTotalesConsolidadosTesoreria,
  getTreasuryData,
  saveTreasuryData,
  resetTreasuryToZero,
  resetAllFinancialAndKardexToZero,
  ejecutarMovimientoEnTesoreria,
  revertirMovimientoTesoreria,
  conciliarCobroEnTesoreria,
  INITIAL_BUDGETS_SEED,
  getBudgets,
  obtenerPresupuestos,
  createBudget,
  crearPresupuesto,
  updateBudget,
  actualizarPresupuesto,
  updateBudgetStatus,
  deleteBudget,
  eliminarPresupuesto,
  clearAllBudgetsToZero,
  convertBudgetToWorkOrder,
  convertirPresupuestoAOT,
  convertBudgetToOT,
  INITIAL_CORP_DOCS_SEED,
  getCorporateDocuments,
  obtenerDocumentosCorporativos,
  saveCorporateDocument,
  guardarDocumentoCorporativo,
  deleteCorporateDocument,
  eliminarDocumentoCorporativo,
  clearAllCorporateDocsToZero,
  getTransactions,
  obtenerTransacciones,
  getCashFlow,
  obtenerFlujoCaja,
  addTransaction,
  registrarTransaccion,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  eliminarTransaccion,
  clearAllTransactionsToZero,
  getKardexValuationSummary,
  deleteKardexItem,
  clearAllKardexToZero,
  getFinancialSummary,
  INITIAL_MASTER_CATALOG_SEED,
  getMasterCatalog,
  obtenerCatalogoMaestro,
  saveMasterCatalogItem,
  guardarItemCatalogo,
  addCatalogItem: saveMasterCatalogItem,
  deleteMasterCatalogItem,
  eliminarItemCatalogo
};