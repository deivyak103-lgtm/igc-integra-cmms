import { beforeEach, describe, expect, it, vi } from 'vitest';
import { roundMoney } from '../domain/finance/treasuryMath';

const mockStore = new Map();
const SERVER_TIMESTAMP_SENTINEL = Object.freeze({ __sentinel: 'SERVER_TIMESTAMP' });

vi.mock('../config/firebase', () => ({
  db: { __mockDb: true }
}));

vi.mock('firebase/firestore', () => {
  const collection = (_db, colName) => ({
    __type: 'colRef',
    collection: colName
  });

  const doc = (_db, colName, docId) => ({
    __type: 'docRef',
    collection: colName,
    id: String(docId),
    path: `${colName}/${docId}`
  });

  const where = (field, op, value) => ({
    __type: 'where',
    field,
    op,
    value
  });

  const query = (colRef, ...constraints) => ({
    __type: 'query',
    collection: colRef.collection,
    constraints
  });

  const serverTimestamp = () => SERVER_TIMESTAMP_SENTINEL;

  const makeDocSnap = (id, path) => {
    const exists = mockStore.has(path);
    const stored = exists ? structuredCloneSafe(mockStore.get(path)) : undefined;
    return {
      id,
      exists: () => exists,
      data: () => stored
    };
  };

  function structuredCloneSafe(obj) {
    if (obj === SERVER_TIMESTAMP_SENTINEL) return SERVER_TIMESTAMP_SENTINEL;
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(structuredCloneSafe);
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = structuredCloneSafe(v);
    }
    return out;
  }

  const getDoc = async (docRef) => {
    if (!docRef || docRef.__type !== 'docRef') {
      throw new Error('getDoc requiere un DocumentReference.');
    }
    return makeDocSnap(docRef.id, docRef.path);
  };

  const getDocs = async (target) => {
    const colName = target?.collection;
    const constraints = target?.__type === 'query' ? target.constraints : [];
    const docs = [];

    for (const [path, rawData] of mockStore.entries()) {
      const slashIdx = path.indexOf('/');
      const col = path.slice(0, slashIdx);
      const id = path.slice(slashIdx + 1);
      if (col !== colName) continue;

      const matches = constraints.every((c) => {
        if (c.__type !== 'where') return true;
        if (c.op === '==') return rawData?.[c.field] === c.value;
        return true;
      });

      if (matches) {
        const cloned = structuredCloneSafe(rawData);
        docs.push({
          id,
          exists: () => true,
          data: () => cloned
        });
      }
    }

    return {
      empty: docs.length === 0,
      size: docs.length,
      docs,
      forEach: (cb) => docs.forEach(cb)
    };
  };

  const setDoc = async (docRef, payload, options = {}) => {
    const prev = options?.merge && mockStore.has(docRef.path) ? mockStore.get(docRef.path) : {};
    mockStore.set(docRef.path, structuredCloneSafe({ ...prev, ...payload }));
  };

  const writeBatch = () => {
    const ops = [];
    return {
      set: (docRef, payload, options = {}) => {
        ops.push({ type: 'set', docRef, payload, options });
      },
      commit: async () => {
        for (const op of ops) {
          await setDoc(op.docRef, op.payload, op.options);
        }
      }
    };
  };

  const runTransaction = async (_db, updateFn) => {
    let hasWritten = false;
    const staged = new Map();

    const tx = {
      get: async (docRef) => {
        if (!docRef || docRef.__type !== 'docRef') {
          throw new Error('Firestore Web SDK: transaction.get solo acepta DocumentReference.');
        }
        if (hasWritten) {
          throw new Error(
            'Firestore Web SDK: todas las lecturas transaction.get deben ocurrir antes de escribir.'
          );
        }
        return makeDocSnap(docRef.id, docRef.path);
      },
      set: (docRef, payload, options = {}) => {
        hasWritten = true;
        const base =
          options?.merge
            ? staged.get(docRef.path) ?? mockStore.get(docRef.path) ?? {}
            : {};
        staged.set(docRef.path, structuredCloneSafe({ ...base, ...payload }));
      },
      update: (docRef, fields) => {
        hasWritten = true;
        const current = staged.get(docRef.path) ?? mockStore.get(docRef.path);
        if (!current) {
          throw new Error(`Documento no existe para tx.update: ${docRef.path}`);
        }
        staged.set(docRef.path, structuredCloneSafe({ ...current, ...fields }));
      }
    };

    const result = await updateFn(tx);
    for (const [path, val] of staged.entries()) {
      mockStore.set(path, val);
    }
    return result;
  };

  return {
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
  };
});

import {
  addSeniatInvoiceToBudgetV3,
  annulTreasuryMovementV3,
  computeTreasurySnapshotV3,
  enrichBudgetsWithTreasury,
  getTasaBcvActual,
  registerTreasuryMovementV3,
  saveMasterBudgetV3,
  seedDefaultTreasuryAccountsV3
} from './treasuryV3Service';

function containsServerTimestampSentinel(value) {
  if (value === SERVER_TIMESTAMP_SENTINEL) return true;
  if (value && typeof value === 'object') {
    if (value.__sentinel === 'SERVER_TIMESTAMP') return true;
    if (Array.isArray(value)) return value.some(containsServerTimestampSentinel);
    return Object.values(value).some(containsServerTimestampSentinel);
  }
  return false;
}

describe('treasuryV3Service — Motor contable bimonetario y fiscal SENIAT', () => {
  const cuentasBase = [
    {
      id: 'cta-caja-usd',
      nombre: 'Caja Principal USD',
      tipo: 'CAJA_USD',
      moneda: 'USD',
      baseMinimaUsd: 4000,
      activa: true
    },
    {
      id: 'cta-bco-vzla',
      nombre: 'Banco de Venezuela',
      tipo: 'BANCO_BS',
      moneda: 'BS',
      activa: true
    },
    {
      id: 'cta-custodia',
      nombre: 'Custodia CEO',
      tipo: 'CUSTODIA_ACCIONISTA',
      moneda: 'USD',
      activa: true
    }
  ];

  beforeEach(() => {
    mockStore.clear();
    for (const c of cuentasBase) {
      mockStore.set(`tesoreria_cuentas/${c.id}`, { ...c });
    }
  });

  describe('computeTreasurySnapshotV3', () => {
    it('cumple la identidad contable exacta al centavo con tasas históricas congeladas y transferencia multimoneda', () => {
      const movimientos = [
        {
          id: 'm1',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 5000,
          tasaBcvAplicada: 1,
          equivalenteUsd: 5000,
          anulado: false
        },
        {
          id: 'm2',
          tipo: 'INGRESO',
          cuentaId: 'cta-bco-vzla',
          moneda: 'BS',
          montoOriginal: 50000, // Cobrado a tasa 50.00 -> $1,000.00
          tasaBcvAplicada: 50,
          equivalenteUsd: 1000,
          anulado: false
        },
        {
          id: 'm3',
          tipo: 'EGRESO',
          cuentaId: 'cta-bco-vzla',
          moneda: 'BS',
          montoOriginal: 11000, // Pagado a tasa 55.00 -> $200.00
          tasaBcvAplicada: 55,
          equivalenteUsd: 200,
          anulado: false
        },
        {
          id: 'm4',
          tipo: 'TRANSFERENCIA',
          cuentaId: 'cta-caja-usd',
          cuentaDestinoId: 'cta-bco-vzla',
          moneda: 'USD',
          monedaDestino: 'BS',
          montoOriginal: 300, // Salen $300 USD
          montoDestino: 18600, // Entran Bs. 18,600 (cambio negociado 62, con BCV del día 60 -> eq destino $310 -> +$10 diff realizado)
          tasaBcvAplicada: 60,
          equivalenteUsd: 300,
          equivalenteUsdDestino: 310,
          diferencialCambiarioRealizadoUsd: 10,
          anulado: false
        }
      ];

      // Evaluamos el snapshot hoy con tasa BCV = 64.00 Bs/USD
      const snap = computeTreasurySnapshotV3(cuentasBase, movimientos, 64.0, []);

      expect(snap.tasaBcvValida).toBe(true);
      expect(snap.tasaBcvActual).toBe(64);
      expect(snap.diferencialCambiarioRealizadoUsd).toBe(10);
      expect(snap.variacionCambiariaNoRealizadaUsd).not.toBeNull();

      const identidadIzquierda = roundMoney(
        snap.saldosInicialesUsd +
          snap.ingresosOperativosUsd -
          snap.egresosOperativosUsd +
          snap.diferencialCambiarioRealizadoUsd +
          snap.variacionCambiariaNoRealizadaUsd
      );

      expect(identidadIzquierda).toBe(snap.liquidezTotalUsd);
    });

    it('mantiene compatibilidad con movimientos legacy sin equivalenteUsdDestino ni createdAtServer', () => {
      const movsLegacy = [
        {
          id: 'mov-leg-1',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 1000,
          tasaBcvAplicada: 1,
          equivalenteUsd: 1000,
          anulado: false
        },
        {
          id: 'mov-leg-2',
          tipo: 'TRANSFERENCIA',
          cuentaId: 'cta-caja-usd',
          cuentaDestinoId: 'cta-bco-vzla',
          moneda: 'USD',
          monedaDestino: 'BS',
          montoOriginal: 200,
          montoDestino: 10000, // Sin equivalenteUsdDestino; a tasaBcvAplicada 50 -> $200
          tasaBcvAplicada: 50,
          equivalenteUsd: 200,
          anulado: false
        }
      ];

      const snap = computeTreasurySnapshotV3(cuentasBase, movsLegacy, 50, []);
      expect(snap.diferencialCambiarioRealizadoUsd).toBe(0);
      expect(snap.liquidezTotalUsd).toBe(1000);
    });

    it('soporta tasaBcvActual = null sin inventar tasa fija por defecto', async () => {
      const tasaDb = await getTasaBcvActual();
      expect(tasaDb).toBeNull();

      const snap = computeTreasurySnapshotV3(
        cuentasBase,
        [
          {
            id: 'm-bs',
            tipo: 'INGRESO',
            cuentaId: 'cta-bco-vzla',
            moneda: 'BS',
            montoOriginal: 4550,
            tasaBcvAplicada: 50,
            equivalenteUsd: 91,
            anulado: false
          }
        ],
        null,
        []
      );

      expect(snap.tasaBcvValida).toBe(false);
      expect(snap.tasaBcvActual).toBeNull();
      expect(snap.variacionCambiariaNoRealizadaUsd).toBeNull();
      expect(snap.totalesGrupo.bancosBs).toBe(4550);
      expect(snap.totalesGrupo.bancosBsUsd).toBe(0); // Nunca convierte usando una tasa fija quemada
      expect(snap.alertasIntegridad).toContain('TASA_BCV_NO_CONFIGURADA');
    });

    it('separa reserva física CAJA_USD frente a liquidez en BANCO_BS', () => {
      const movs = [
        {
          id: 'm-caja',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 1200, // Base mínima CAJA_USD = 4000 -> déficit físico 2800
          tasaBcvAplicada: 1,
          equivalenteUsd: 1200,
          anulado: false
        },
        {
          id: 'm-bco',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-bco-vzla',
          moneda: 'BS',
          montoOriginal: 500000, // A tasa 50 -> $10,000 en banco
          tasaBcvAplicada: 50,
          equivalenteUsd: 10000,
          anulado: false
        }
      ];

      const snap = computeTreasurySnapshotV3(cuentasBase, movs, 50, []);
      expect(snap.baseMinimaUsd).toBe(4000);
      expect(snap.efectivoLibreCajaUsd).toBe(0);
      expect(snap.deficitReservaCajaUsd).toBe(2800);
      expect(snap.deficitReservaUsd).toBe(2800);
      expect(snap.liquidezTotalUsd).toBe(11200);
      expect(snap.liquidezLibreConsolidadaUsd).toBe(7200);
      expect(snap.deficitReservaConsolidadoUsd).toBe(0);
    });

    it('detecta cuentas huérfanas sin evaporar saldos, cuentas inactivas con saldo y transferencias multimoneda sin destino', () => {
      const cuentasConInactiva = [
        ...cuentasBase,
        {
          id: 'cta-inactiva-usd',
          nombre: 'Caja Cerrada',
          tipo: 'PLATAFORMA_DIGITAL',
          moneda: 'USD',
          activa: false
        }
      ];

      const movs = [
        {
          id: 'm-init',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 2000,
          tasaBcvAplicada: 1,
          equivalenteUsd: 2000,
          anulado: false
        },
        {
          id: 'm-transf-huerfana',
          tipo: 'TRANSFERENCIA',
          cuentaId: 'cta-caja-usd',
          cuentaDestinoId: 'cta-inexistente',
          moneda: 'USD',
          monedaDestino: 'USD',
          montoOriginal: 500,
          montoDestino: 500,
          tasaBcvAplicada: 1,
          equivalenteUsd: 500,
          anulado: false
        },
        {
          id: 'm-inactiva',
          tipo: 'SALDO_INICIAL',
          cuentaId: 'cta-inactiva-usd',
          moneda: 'USD',
          montoOriginal: 350,
          tasaBcvAplicada: 1,
          equivalenteUsd: 350,
          anulado: false
        },
        {
          id: 'm-multimoneda-rota',
          tipo: 'TRANSFERENCIA',
          cuentaId: 'cta-caja-usd',
          cuentaDestinoId: 'cta-bco-vzla',
          moneda: 'USD',
          monedaDestino: 'BS',
          montoOriginal: 100,
          montoDestino: 0, // Falta montoDestino en multimoneda
          tasaBcvAplicada: 60,
          equivalenteUsd: 100,
          anulado: false
        }
      ];

      const snap = computeTreasurySnapshotV3(cuentasConInactiva, movs, 60, []);

      // Ninguna de las 2 transferencias inválidas evaporó los $2,000 de cta-caja-usd
      const cajaUsd = snap.cuentas.find((c) => c.id === 'cta-caja-usd');
      expect(cajaUsd.saldoActual).toBe(2000);
      expect(snap.movimientosCuentaHuerfana).toHaveLength(1);
      expect(snap.movimientosCuentaHuerfana[0].id).toBe('m-transf-huerfana');
      expect(snap.saldoCuentasInactivasUsd).toBe(350);
      expect(snap.liquidezTotalUsd).toBe(2000);
      expect(snap.alertasIntegridad).toContain('MOVIMIENTO_CUENTA_HUERFANA');
      expect(snap.alertasIntegridad).toContain('CUENTA_INACTIVA_CON_SALDO');
      expect(snap.alertasIntegridad).toContain('TRANSFERENCIA_MULTIMONEDA_SIN_DESTINO');
    });
  });

  describe('enrichBudgetsWithTreasury', () => {
    it('preserva enlaces tras promover m6-abc y m12-xyz a pres-nuevo', () => {
      const presupuestos = [
        {
          id: 'pres-nuevo-1',
          legacySourceId: 'abc',
          origen: 'SERVICIOS_APU',
          codigo: 'APU-001',
          subtotalUsd: 1000,
          ivaUsd: 160,
          totalUsd: 1160,
          estado: 'APROBADO',
          esHistorico: false,
          sinDesgloseHistorico: false
        },
        {
          id: 'pres-nuevo-2',
          legacySourceId: 'xyz',
          origen: 'VENTA_EQUIPOS',
          codigo: 'COT-002',
          subtotalUsd: 2000,
          ivaUsd: 0,
          totalUsd: 2000,
          estado: 'EN_EJECUCION',
          esHistorico: false,
          sinDesgloseHistorico: false
        }
      ];

      const movs = [
        { id: '1', tipo: 'INGRESO', presupuestoId: 'm6-abc', equivalenteUsd: 300, anulado: false },
        { id: '2', tipo: 'INGRESO', presupuestoId: 'abc', equivalenteUsd: 200, anulado: false },
        { id: '3', tipo: 'INGRESO', presupuestoId: 'pres-nuevo-1', equivalenteUsd: 160, anulado: false },
        { id: '4', tipo: 'INGRESO', presupuestoId: 'm12-xyz', equivalenteUsd: 800, anulado: false }
      ];

      const [p1, p2] = enrichBudgetsWithTreasury(presupuestos, movs);
      expect(p1.cobradoTotalUsd).toBe(660);
      expect(p1.saldoPendienteUsd).toBe(500);
      expect(p2.cobradoTotalUsd).toBe(800);
      expect(p2.saldoPendienteUsd).toBe(1200);
    });

    it('evita doble conteo de costos en VENTA_EQUIPOS (ESTIMADO -> REAL)', () => {
      const cotizacionM12 = {
        id: 'm12-cot1',
        legacySourceId: 'cot1',
        origen: 'VENTA_EQUIPOS',
        subtotalUsd: 1000,
        ivaUsd: 160,
        totalUsd: 1160,
        costoHistoricoEstimadoUsd: 650,
        esHistorico: false,
        sinDesgloseHistorico: false
      };

      const [sinEgresos] = enrichBudgetsWithTreasury([cotizacionM12], []);
      expect(sinEgresos.origenCosto).toBe('ESTIMADO');
      expect(sinEgresos.costoTotalImputadoUsd).toBe(650);

      const [conEgresoReal] = enrichBudgetsWithTreasury(
        [cotizacionM12],
        [{ id: 'eg-1', tipo: 'EGRESO', presupuestoId: 'm12-cot1', equivalenteUsd: 620, anulado: false }]
      );
      expect(conEgresoReal.origenCosto).toBe('REAL');
      expect(conEgresoReal.costoTotalImputadoUsd).toBe(620); // No 650 + 620 = 1270
      expect(conEgresoReal.utilidadNetaUsd).toBe(380); // 1000 (sin IVA) - 620
    });

    it('descuenta retenciones IVA/ISLR y NOTA_CREDITO en saldoPendienteUsd', () => {
      const presupuesto = {
        id: 'pres-fiscal',
        codigo: 'PRES-FIS-01',
        subtotalUsd: 1000,
        ivaUsd: 160,
        totalUsd: 1160,
        estado: 'FACTURADO',
        esHistorico: false,
        sinDesgloseHistorico: false,
        facturasSeniat: [
          {
            id: 'f1',
            tipoDocumento: 'FACTURA',
            totalFacturadoUsd: 1160,
            retencionIvaUsd: 120, // 75% de 160
            retencionIslrUsd: 20 // 2% de 1000
          },
          {
            id: 'nc1',
            tipoDocumento: 'NOTA_CREDITO',
            totalFacturadoUsd: 116, // 10% devuelto
            retencionIvaUsd: 12,
            retencionIslrUsd: 2
          }
        ]
      };

      const movs = [
        { id: 'ab-1', tipo: 'INGRESO', presupuestoId: 'pres-fiscal', equivalenteUsd: 400, anulado: false }
      ];

      const [enriq] = enrichBudgetsWithTreasury([presupuesto], movs);
      // Total facturado neto = 1160 - 116 = 1044
      // Retenciones netas = (120 - 12) + (20 - 2) = 108 + 18 = 126
      // Saldo pendiente = (1160 - 116) - 400 - 126 = 518
      expect(enriq.totalFacturadoSeniatUsd).toBe(1044);
      expect(enriq.totalRetencionesIvaUsd).toBe(108);
      expect(enriq.totalRetencionesIslrUsd).toBe(18);
      expect(enriq.totalRetencionesUsd).toBe(126);
      expect(enriq.saldoPendienteUsd).toBe(518);
    });

    it('calcula utilidad y margen sobre subtotalUsd sin IVA 16% y sin pérdida ficticia ante anticipo parcial', () => {
      const presupuesto = {
        id: 'pres-obra',
        codigo: 'OBRA-100',
        subtotalUsd: 1000,
        ivaUsd: 160,
        totalUsd: 1160,
        estado: 'EN_EJECUCION',
        esHistorico: false,
        sinDesgloseHistorico: false
      };

      // Anticipo del 30% sobre total ($348) y compras de materiales del 50% del subtotal ($500)
      const movs = [
        { id: 'ing-30', tipo: 'INGRESO', presupuestoId: 'pres-obra', equivalenteUsd: 348, anulado: false },
        { id: 'egr-50', tipo: 'EGRESO', presupuestoId: 'pres-obra', equivalenteUsd: 500, anulado: false }
      ];

      const [obra] = enrichBudgetsWithTreasury([presupuesto], movs);
      expect(obra.baseIngresoSinIvaUsd).toBe(1000);
      expect(obra.utilidadNetaUsd).toBe(500);
      expect(obra.margenRealPct).toBe(50);
      expect(obra.flujoCajaProyectoUsd).toBe(-152);
    });
  });

  describe('registerTreasuryMovementV3', () => {
    it('rechaza BS sin tasa, moneda cruzada, tipo inválido y fecha en período cerrado (<= lockedBeforeDate)', async () => {
      mockStore.set('igc_config/tesoreria_general', {
        tasaBCV: 60,
        lockedBeforeDate: '2026-11-30'
      });

      // 1. BS sin tasa
      await expect(
        registerTreasuryMovementV3({
          tipo: 'INGRESO',
          fecha: '2026-12-05',
          cuentaId: 'cta-bco-vzla',
          moneda: 'BS',
          montoOriginal: 1000,
          tasaBcvAplicada: null,
          concepto: 'Cobro en bolívares sin tasa'
        })
      ).rejects.toThrow(/tasa BCV/i);

      // 2. Moneda cruzada (USD sobre cuenta BS)
      await expect(
        registerTreasuryMovementV3({
          tipo: 'INGRESO',
          fecha: '2026-12-05',
          cuentaId: 'cta-bco-vzla',
          moneda: 'USD',
          montoOriginal: 100,
          concepto: 'Moneda incorrecta'
        })
      ).rejects.toThrow(/moneda/i);

      // 3. Tipo inválido
      await expect(
        registerTreasuryMovementV3({
          tipo: 'RETIRO_FANTASMA',
          fecha: '2026-12-05',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 100,
          concepto: 'Tipo no permitido'
        })
      ).rejects.toThrow(/Tipo de movimiento inválido/i);

      // 4. Fecha en período fiscal cerrado (<= 2026-11-30)
      await expect(
        registerTreasuryMovementV3({
          tipo: 'INGRESO',
          fecha: '2026-11-30',
          cuentaId: 'cta-caja-usd',
          moneda: 'USD',
          montoOriginal: 250,
          concepto: 'Asiento retroactivo bloqueado'
        })
      ).rejects.toThrow(/cerrado/i);
    });

    it('retorna replay idempotente cuando idempotencyKey ya existe', async () => {
      const primero = await registerTreasuryMovementV3({
        tipo: 'INGRESO',
        fecha: '2026-12-10',
        cuentaId: 'cta-caja-usd',
        moneda: 'USD',
        montoOriginal: 450.25,
        concepto: 'Cobro único idempotente',
        idempotencyKey: 'idem_key_cobro_0001'
      });

      expect(primero.id).toBe('mov-idem-idem_key_cobro_0001');
      expect(primero._idempotentReplay).toBeUndefined();

      const segundo = await registerTreasuryMovementV3({
        tipo: 'INGRESO',
        fecha: '2026-12-10',
        cuentaId: 'cta-caja-usd',
        moneda: 'USD',
        montoOriginal: 9999, // No debe sobrescribir el original
        concepto: 'Reintento duplicado',
        idempotencyKey: 'idem_key_cobro_0001'
      });

      expect(segundo._idempotentReplay).toBe(true);
      expect(segundo.montoOriginal).toBe(450.25);
    });
  });

  describe('annulTreasuryMovementV3', () => {
    it('rechaza motivo < 10 caracteres, doble anulación y fecha en período cerrado', async () => {
      mockStore.set('igc_config/tesoreria_general', {
        lockedBeforeDate: '2026-10-31'
      });

      mockStore.set('tesoreria_movimientos/mov-abierto', {
        id: 'mov-abierto',
        tipo: 'EGRESO',
        fecha: '2026-12-01',
        cuentaId: 'cta-caja-usd',
        moneda: 'USD',
        montoOriginal: 120,
        concepto: 'Compra repuesto',
        anulado: false
      });

      mockStore.set('tesoreria_movimientos/mov-cerrado', {
        id: 'mov-cerrado',
        tipo: 'EGRESO',
        fecha: '2026-10-15',
        cuentaId: 'cta-caja-usd',
        moneda: 'USD',
        montoOriginal: 80,
        concepto: 'Gasto mes cerrado',
        anulado: false
      });

      // Motivo < 10 chars
      await expect(
        annulTreasuryMovementV3('mov-abierto', { uid: 'u1', email: 'ceo@igc.com' }, 'error')
      ).rejects.toThrow(/10 caracteres/i);

      // Fecha en período cerrado
      await expect(
        annulTreasuryMovementV3(
          'mov-cerrado',
          { uid: 'u1', email: 'ceo@igc.com' },
          'Intento de anular período cerrado'
        )
      ).rejects.toThrow(/cerrado/i);

      // Primera anulación válida
      const anulado = await annulTreasuryMovementV3(
        'mov-abierto',
        { uid: 'u1', email: 'ceo@igc.com' },
        'Error de monto en factura de proveedor'
      );
      expect(anulado.anulado).toBe(true);

      // Doble anulación bloqueada
      await expect(
        annulTreasuryMovementV3(
          'mov-abierto',
          { uid: 'u1', email: 'ceo@igc.com' },
          'Segundo intento sobre movimiento ya anulado'
        )
      ).rejects.toThrow(/ya se encuentra anulado/i);
    });
  });

  describe('addSeniatInvoiceToBudgetV3 & seedDefaultTreasuryAccountsV3', () => {
    it('rechaza falta de numeroControl, tasa inválida y presupuestos ANULADO/RECHAZADO', async () => {
      const presActivo = await saveMasterBudgetV3({
        codigo: 'PRES-SENIAT-01',
        fechaEmision: '2026-12-01',
        clienteNombre: 'Clínica Metropolitana',
        subtotalUsd: 1000,
        aplicaIva: true,
        estado: 'APROBADO'
      });

      // Sin numeroControl
      await expect(
        addSeniatInvoiceToBudgetV3(presActivo, {
          numeroFactura: '000100',
          numeroControl: '   ',
          tasaBcv: 62.5,
          baseImponibleUsd: 1000
        })
      ).rejects.toThrow(/Control SENIAT/i);

      // Tasa inválida / ausente
      await expect(
        addSeniatInvoiceToBudgetV3(presActivo, {
          numeroFactura: '000100',
          numeroControl: '00-000100',
          tasaBcv: '',
          baseImponibleUsd: 1000
        })
      ).rejects.toThrow(/tasa BCV/i);

      // Presupuesto ANULADO o RECHAZADO
      await expect(
        addSeniatInvoiceToBudgetV3(
          { ...presActivo, estado: 'ANULADO' },
          {
            numeroFactura: '000101',
            numeroControl: '00-000101',
            tasaBcv: 62.5,
            baseImponibleUsd: 1000
          }
        )
      ).rejects.toThrow(/ANULADO/i);

      await expect(
        addSeniatInvoiceToBudgetV3(
          { ...presActivo, estado: 'RECHAZADO' },
          {
            numeroFactura: '000102',
            numeroControl: '00-000102',
            tasaBcv: 62.5,
            baseImponibleUsd: 1000
          }
        )
      ).rejects.toThrow(/RECHAZADO/i);
    });

    it('con ivaUsd: "" calcula el 16% (no 0) y no inserta serverTimestamp() dentro del array facturasSeniat', async () => {
      const pres = await saveMasterBudgetV3({
        codigo: 'PRES-SENIAT-02',
        fechaEmision: '2026-12-10',
        clienteNombre: 'Hospital San Juan',
        subtotalUsd: 1000,
        aplicaIva: true,
        estado: 'EJECUTADO'
      });

      const factura = await addSeniatInvoiceToBudgetV3(
        pres,
        {
          fechaEmision: '2026-12-12',
          numeroFactura: '000250',
          numeroControl: '00-000250',
          tasaBcv: '64.00',
          baseImponibleUsd: '1000',
          ivaUsd: '', // Vacío -> debe calcular 160.00 (16%), nunca 0
          retencionIvaPct: '75',
          retencionIslrPct: '2',
          sustraendoIslrUsd: '5',
          baseIgtfUsd: '200',
          igtfUsd: '' // Vacío -> debe calcular 3% de 200 = 6.00
        },
        { uid: 'uid-fiscal', email: 'contadora@igcintegra.com' }
      );

      expect(factura.ivaUsd).toBe(160);
      expect(factura.retencionIvaUsd).toBe(120);
      expect(factura.retencionIslrUsd).toBe(15); // 2% de 1000 (20) - sustraendo 5 = 15
      expect(factura.igtfUsd).toBe(6);
      expect(factura.totalFacturadoUsd).toBe(1166);
      expect(factura.netoACobrarUsd).toBe(1031); // 1166 - 120 - 15
      expect(factura.totalFacturadoBs).toBe(74624); // 1166 * 64

      // Verificar en colección facturas_seniat que SÍ tiene createdAtServer sentinel
      const storedFac = mockStore.get(`facturas_seniat/${factura.id}`);
      expect(storedFac.createdAtServer).toEqual(SERVER_TIMESTAMP_SENTINEL);

      // Verificar en presupuestos_maestro que el array facturasSeniat NO contiene ningún serverTimestamp()
      const storedPres = mockStore.get(`presupuestos_maestro/${pres.id}`);
      expect(Array.isArray(storedPres.facturasSeniat)).toBe(true);
      expect(storedPres.facturasSeniat).toHaveLength(1);
      expect(containsServerTimestampSentinel(storedPres.facturasSeniat)).toBe(false);
    });

    it('seedDefaultTreasuryAccountsV3 no pisa cuentas existentes y siembra cuando está vacío', async () => {
      const yaExistentes = await seedDefaultTreasuryAccountsV3();
      expect(yaExistentes).toHaveLength(3);

      mockStore.clear();
      const sembradas = await seedDefaultTreasuryAccountsV3();
      expect(sembradas).toHaveLength(9);
      const bco = mockStore.get('tesoreria_cuentas/cta-bco-venezuela');
      expect('baseMinimaUsd' in bco).toBe(false);
    });
  });
});
