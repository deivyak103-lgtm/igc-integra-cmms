import { describe, expect, it } from 'vitest';
import {
  buildLiquidityGroupSeries,
  buildMonthlyCashflowSeries,
  canUserWriteTreasury,
  computeMovementLivePreview,
  filterAccountsByTab,
  filterLedgerMovements,
  getAccountMovements,
  type TreasuryAccountComputed,
  type TreasuryMovementRecord,
  type TreasurySnapshotData
} from './treasuryViewModel';

const SAMPLE_ACCOUNTS: TreasuryAccountComputed[] = [
  {
    id: 'cta-usd',
    nombre: 'Caja Principal USD',
    tipo: 'CAJA_USD',
    moneda: 'USD',
    activa: true,
    baseMinimaUsd: 4000,
    saldoInicial: 5000,
    ingresos: 0,
    egresos: 0,
    saldoActual: 5000,
    equivalenteUsd: 5000
  },
  {
    id: 'cta-bs',
    nombre: 'Caja Efectivo Bs',
    tipo: 'CAJA_BS',
    moneda: 'BS',
    activa: true,
    saldoInicial: 0,
    ingresos: 0,
    egresos: 0,
    saldoActual: 0,
    equivalenteUsd: 0
  },
  {
    id: 'cta-bco',
    nombre: 'Banco de Venezuela',
    tipo: 'BANCO_BS',
    moneda: 'BS',
    activa: true,
    saldoInicial: 0,
    ingresos: 100000,
    egresos: 0,
    saldoActual: 100000,
    equivalenteUsd: 2000
  },
  {
    id: 'cta-soc',
    nombre: 'Custodia CEO',
    tipo: 'CUSTODIA_ACCIONISTA',
    moneda: 'USD',
    activa: true,
    saldoInicial: 3000,
    ingresos: 0,
    egresos: 0,
    saldoActual: 3000,
    equivalenteUsd: 3000
  },
  {
    id: 'cta-dig',
    nombre: 'Binance USDT',
    tipo: 'PLATAFORMA_DIGITAL',
    moneda: 'USD',
    activa: true,
    saldoInicial: 0,
    ingresos: 0,
    egresos: 500,
    saldoActual: -500,
    equivalenteUsd: -500
  }
];

function makeSnapshot(overrides: Partial<TreasurySnapshotData> = {}): TreasurySnapshotData {
  return {
    tasaBcvActual: 50,
    tasaBcvValida: true,
    cuentas: SAMPLE_ACCOUNTS,
    totalesGrupo: {
      cajaUsd: 5000,
      cajaBs: 0,
      cajaBsUsd: 0,
      bancosBs: 100000,
      bancosBsUsd: 2000,
      custodiaUsd: 3000,
      plataformasUsd: -500
    },
    liquidezTotalUsd: 9500,
    baseMinimaUsd: 4000,
    efectivoLibreCajaUsd: 1000,
    deficitReservaCajaUsd: 0,
    liquidezLibreConsolidadaUsd: 5500,
    deficitReservaConsolidadoUsd: 0,
    ingresosOperativosUsd: 2000,
    egresosOperativosUsd: 500,
    utilidadOperativaCajaUsd: 1500,
    saldosInicialesUsd: 8000,
    diferencialCambiarioRealizadoUsd: 0,
    variacionCambiariaNoRealizadaUsd: 0,
    movimientosCuentaHuerfana: [],
    saldoCuentasInactivasUsd: 0,
    alertasIntegridad: [],
    totalPorCobrarUsd: 0,
    presupuestosEnriquecidos: [],
    ...overrides
  };
}

describe('treasuryViewModel — Modelo puro de Tesorería Multi-Caja', () => {
  it('buildLiquidityGroupSeries calcula porcentajes seguros con saldos en 0 y negativos', () => {
    const series = buildLiquidityGroupSeries(makeSnapshot());
    expect(series).toHaveLength(5);

    // Pool positivo = 5000 + 0 + 2000 + 3000 = 10000
    const cajaUsd = series.find((s) => s.key === 'CAJA_USD')!;
    const cajaBs = series.find((s) => s.key === 'CAJA_BS')!;
    const bancos = series.find((s) => s.key === 'BANCO_BS')!;
    const digital = series.find((s) => s.key === 'PLATAFORMA_DIGITAL')!;

    expect(cajaUsd.sharePct).toBe(50);
    expect(cajaBs.sharePct).toBe(0);
    expect(bancos.sharePct).toBe(20);
    expect(bancos.nativeBsValue).toBe(100000);
    expect(digital.usdValue).toBe(-500);
    expect(digital.sharePct).toBe(0);
  });

  it('buildLiquidityGroupSeries no divide por cero cuando toda la liquidez es 0', () => {
    const zeroSnap = makeSnapshot({
      totalesGrupo: {
        cajaUsd: 0,
        cajaBs: 0,
        cajaBsUsd: 0,
        bancosBs: 0,
        bancosBsUsd: 0,
        custodiaUsd: 0,
        plataformasUsd: 0
      },
      liquidezTotalUsd: 0
    });
    const series = buildLiquidityGroupSeries(zeroSnap);
    expect(series.every((s) => s.sharePct === 0)).toBe(true);
  });

  it('buildMonthlyCashflowSeries agrupa últimos 6 meses excluyendo anulados, saldos iniciales y transferencias', () => {
    const movs: TreasuryMovementRecord[] = [
      {
        id: '1',
        tipo: 'SALDO_INICIAL',
        fecha: '2026-10-01',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 9000,
        equivalenteUsd: 9000,
        concepto: 'Apertura'
      },
      {
        id: '2',
        tipo: 'INGRESO',
        fecha: '2026-11-12',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 1200.5,
        equivalenteUsd: 1200.5,
        concepto: 'Abono obra'
      },
      {
        id: '3',
        tipo: 'EGRESO',
        fecha: '2026-11-20',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 200.25,
        equivalenteUsd: 200.25,
        concepto: 'Compra repuesto'
      },
      {
        id: '4',
        tipo: 'INGRESO',
        fecha: '2026-11-25',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 5000,
        equivalenteUsd: 5000,
        concepto: 'Ingreso anulado',
        anulado: true
      },
      {
        id: '5',
        tipo: 'TRANSFERENCIA',
        fecha: '2026-12-05',
        cuentaId: 'cta-usd',
        cuentaDestinoId: 'cta-bco',
        moneda: 'USD',
        monedaDestino: 'BS',
        montoOriginal: 300,
        montoDestino: 18000,
        equivalenteUsd: 300,
        concepto: 'Cambio divisas'
      }
    ];

    const series = buildMonthlyCashflowSeries(movs, 6, '2026-12-16');
    expect(series).toHaveLength(6);
    expect(series.map((s) => s.monthKey)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12'
    ]);

    const oct = series.find((s) => s.monthKey === '2026-10')!;
    expect(oct.ingresosUsd).toBe(0);

    const nov = series.find((s) => s.monthKey === '2026-11')!;
    expect(nov.ingresosUsd).toBe(1200.5);
    expect(nov.egresosUsd).toBe(200.25);
    expect(nov.netoUsd).toBe(1000.25);

    const dic = series.find((s) => s.monthKey === '2026-12')!;
    expect(dic.ingresosUsd).toBe(0);
    expect(dic.egresosUsd).toBe(0);
  });

  it('filterLedgerMovements filtra por período Caracas, cuenta origen/destino, anulados y búsqueda', () => {
    const movs: TreasuryMovementRecord[] = [
      {
        id: 'm-dic-ing',
        tipo: 'INGRESO',
        fecha: '2026-12-10',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 800,
        equivalenteUsd: 800,
        concepto: 'Anticipo Chiller Clínica Ávila',
        presupuestoCodigo: 'PRES-2026-019'
      },
      {
        id: 'm-dic-trf',
        tipo: 'TRANSFERENCIA',
        fecha: '2026-12-14',
        cuentaId: 'cta-usd',
        cuentaDestinoId: 'cta-bco',
        moneda: 'USD',
        monedaDestino: 'BS',
        montoOriginal: 100,
        montoDestino: 6400,
        equivalenteUsd: 100,
        concepto: 'Fondeo cuenta corriente'
      },
      {
        id: 'm-nov-egr',
        tipo: 'EGRESO',
        fecha: '2026-11-25',
        cuentaId: 'cta-bco',
        moneda: 'BS',
        montoOriginal: 3200,
        equivalenteUsd: 50,
        concepto: 'Comisión bancaria',
        anulado: true
      },
      {
        id: 'm-ago-old',
        tipo: 'EGRESO',
        fecha: '2026-08-01',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 40,
        equivalenteUsd: 40,
        concepto: 'Gasto antiguo'
      }
    ];

    // Mes en curso (2026-12)
    expect(
      filterLedgerMovements(movs, { period: 'CURRENT_MONTH' }, '2026-12-16').map((m) => m.id)
    ).toEqual(['m-dic-ing', 'm-dic-trf']);

    // Últimos 30 días incluye 2026-11-25; ocultando anulados lo excluye
    expect(
      filterLedgerMovements(
        movs,
        { period: 'LAST_30_DAYS', includeAnnulled: true },
        '2026-12-16'
      ).map((m) => m.id)
    ).toEqual(['m-dic-ing', 'm-dic-trf', 'm-nov-egr']);

    expect(
      filterLedgerMovements(
        movs,
        { period: 'LAST_30_DAYS', includeAnnulled: false },
        '2026-12-16'
      ).map((m) => m.id)
    ).toEqual(['m-dic-ing', 'm-dic-trf']);

    // Filtro por cuenta destino en transferencia (cta-bco)
    expect(
      filterLedgerMovements(
        movs,
        { period: 'CURRENT_MONTH', accountId: 'cta-bco' },
        '2026-12-16'
      ).map((m) => m.id)
    ).toEqual(['m-dic-trf']);

    // Búsqueda por código de presupuesto
    expect(
      filterLedgerMovements(
        movs,
        { period: 'ALL', search: 'pres-2026-019' },
        '2026-12-16'
      ).map((m) => m.id)
    ).toEqual(['m-dic-ing']);
  });

  it('filterLedgerMovements soporta filtro trimestral (QUARTER = últimos 90 días)', () => {
    const movs: TreasuryMovementRecord[] = [
      {
        id: 'm-oct',
        tipo: 'INGRESO',
        fecha: '2026-10-05',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 150,
        equivalenteUsd: 150,
        concepto: 'Servicio octubre'
      },
      {
        id: 'm-jul',
        tipo: 'INGRESO',
        fecha: '2026-07-10',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 90,
        equivalenteUsd: 90,
        concepto: 'Servicio julio fuera de trimestre'
      }
    ];

    expect(
      filterLedgerMovements(movs, { period: 'QUARTER' }, '2026-12-16').map((m) => m.id)
    ).toEqual(['m-oct']);
  });

  it('computeMovementLivePreview retorna valores nulos cuando falta tasa BCV requerida en BS', () => {
    const sinTasa = computeMovementLivePreview({
      tipo: 'INGRESO',
      monedaOrigen: 'BS',
      montoOriginalInput: '5000',
      tasaBcvInput: ''
    });
    expect(sinTasa.requiresRate).toBe(true);
    expect(sinTasa.validRate).toBe(false);
    expect(sinTasa.equivalenteUsd).toBeNull();
  });

  it('filterAccountsByTab y getAccountMovements agrupan correctamente EFECTIVO y movimientos por cuenta', () => {
    expect(filterAccountsByTab(SAMPLE_ACCOUNTS, 'ALL')).toHaveLength(5);
    expect(filterAccountsByTab(SAMPLE_ACCOUNTS, 'EFECTIVO').map((c) => c.tipo)).toEqual([
      'CAJA_USD',
      'CAJA_BS'
    ]);
    expect(filterAccountsByTab(SAMPLE_ACCOUNTS, 'BANCOS_BS').map((c) => c.id)).toEqual([
      'cta-bco'
    ]);
    expect(filterAccountsByTab(SAMPLE_ACCOUNTS, 'CUSTODIA').map((c) => c.id)).toEqual([
      'cta-soc'
    ]);
    expect(filterAccountsByTab(SAMPLE_ACCOUNTS, 'DIGITAL').map((c) => c.id)).toEqual([
      'cta-dig'
    ]);

    const movs: TreasuryMovementRecord[] = [
      {
        id: 't1',
        tipo: 'TRANSFERENCIA',
        fecha: '2026-12-15',
        cuentaId: 'cta-usd',
        cuentaDestinoId: 'cta-bco',
        moneda: 'USD',
        montoOriginal: 100,
        equivalenteUsd: 100,
        concepto: 'Traspaso'
      }
    ];
    expect(getAccountMovements(movs, 'cta-bco')).toHaveLength(1);
    expect(getAccountMovements(movs, 'cta-soc')).toHaveLength(0);
  });

  it('canUserWriteTreasury respeta estrictamente isTreasuryRole de firestore.rules', () => {
    expect(canUserWriteTreasury('CEO', true)).toBe(true);
    expect(canUserWriteTreasury('DIRECTOR_OPERACIONES', false)).toBe(true);
    expect(canUserWriteTreasury('ADMINISTRACION_FINANZAS', false)).toBe(true);
    expect(canUserWriteTreasury('CONTADORA_SENIAT', false)).toBe(false);
    expect(canUserWriteTreasury('COORDINADOR_SEDE', false)).toBe(false);
    expect(canUserWriteTreasury('TECNICO_CAMPO', false)).toBe(false);
  });

  it('computeMovementLivePreview calcula equivalente USD y diferencial cambiario en transferencia multimoneda', () => {
    const preview = computeMovementLivePreview({
      tipo: 'TRANSFERENCIA',
      monedaOrigen: 'USD',
      monedaDestino: 'BS',
      montoOriginalInput: '100',
      montoDestinoInput: '6500',
      tasaBcvInput: '64.00'
    });
    expect(preview.isMultiCurrencyTransfer).toBe(true);
    expect(preview.equivalenteUsd).toBe(100);
    // 6500 / 64 = 101.5625 -> 101.56 -> diff +1.56
    expect(preview.equivalenteUsdDestino).toBe(101.56);
    expect(preview.diferencialCambiarioUsd).toBe(1.56);
  });
});
