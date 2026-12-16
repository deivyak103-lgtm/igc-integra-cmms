import { describe, expect, it } from 'vitest';
import {
  buildPortfolioExportSheets,
  canUserWriteBudget,
  canUserWriteFiscal,
  classifyBudgetOrigin,
  computeBudgetsKpis,
  computeSeniatInvoicePreview,
  filterBudgets,
  getBudgetLinkedMovements,
  type EnrichedMasterBudget,
  type LinkedTreasuryMovement
} from './budgetsViewModel';

function makeBudget(
  overrides: Partial<EnrichedMasterBudget> = {}
): EnrichedMasterBudget {
  return {
    id: 'pres-001',
    codigo: 'PRES-2026-001',
    fechaEmision: '2026-12-01',
    clienteNombre: 'Clínica El Ávila, C.A.',
    clienteRif: 'J-00011122-3',
    titulo: 'Overhaul Chiller Quirófano',
    origen: 'SERVICIOS_APU',
    subtotalUsd: 1000,
    ivaUsd: 160,
    totalUsd: 1160,
    estado: 'APROBADO',
    esHistorico: false,
    sinDesgloseHistorico: false,
    cobradoTesoreriaUsd: 400,
    cobradoTotalUsd: 400,
    totalNotasCreditoUsd: 0,
    totalRetencionesIvaUsd: 120,
    totalRetencionesIslrUsd: 20,
    totalRetencionesUsd: 140,
    saldoPendienteUsd: 620,
    sobrepagoUsd: 0,
    egresosTesoreriaUsd: 600,
    costoEstimadoBaseUsd: 0,
    costoTotalImputadoUsd: 600,
    origenCosto: 'REAL',
    baseIngresoSinIvaUsd: 1000,
    utilidadNetaUsd: 400,
    margenRealPct: 40,
    flujoCajaProyectoUsd: -200,
    totalFacturadoSeniatUsd: 1160,
    avanceCobroPct: 46.55,
    facturasSeniat: [],
    ...overrides
  };
}

describe('budgetsViewModel — Modelo puro de Cartera Maestra 360° y SENIAT', () => {
  it('classifyBudgetOrigin distingue SERVICIOS_APU, VENTA_EQUIPOS e HISTORICO desde origen, colección legacy y prefijos', () => {
    expect(classifyBudgetOrigin({ id: 'm12-abc' })).toBe('VENTA_EQUIPOS');
    expect(
      classifyBudgetOrigin({ id: 'pres-10', legacySourceCollection: 'salesQuotes' })
    ).toBe('VENTA_EQUIPOS');
    expect(classifyBudgetOrigin({ origen: 'VENTA_EQUIPOS' })).toBe('VENTA_EQUIPOS');

    expect(classifyBudgetOrigin({ esHistorico: true, origen: 'SERVICIOS_APU' })).toBe(
      'HISTORICO'
    );
    expect(classifyBudgetOrigin({ origen: 'HISTORICO' })).toBe('HISTORICO');

    expect(classifyBudgetOrigin({ id: 'm6-xyz' })).toBe('SERVICIOS_APU');
    expect(
      classifyBudgetOrigin({ id: 'pres-20', legacySourceCollection: 'budgets' })
    ).toBe('SERVICIOS_APU');
    expect(classifyBudgetOrigin({})).toBe('SERVICIOS_APU');
  });

  it('canUserWriteBudget y canUserWriteFiscal respetan estrictamente la segregación RBAC de firestore.rules', () => {
    expect(canUserWriteBudget('CEO', true)).toBe(true);
    expect(canUserWriteFiscal('CEO', true)).toBe(true);

    expect(canUserWriteBudget('CONTADORA_SENIAT', false)).toBe(true);
    expect(canUserWriteFiscal('CONTADORA_SENIAT', false)).toBe(true);

    expect(canUserWriteBudget('ADMINISTRACION_FINANZAS', false)).toBe(true);
    expect(canUserWriteFiscal('ADMINISTRACION_FINANZAS', false)).toBe(true);

    // Director y Coordinador gestionan presupuestos pero NO emiten en facturas_seniat
    expect(canUserWriteBudget('DIRECTOR_OPERACIONES', false)).toBe(true);
    expect(canUserWriteFiscal('DIRECTOR_OPERACIONES', false)).toBe(false);

    expect(canUserWriteBudget('COORDINADOR_SEDE', false)).toBe(true);
    expect(canUserWriteFiscal('COORDINADOR_SEDE', false)).toBe(false);

    expect(canUserWriteBudget('TECNICO_CAMPO', false)).toBe(false);
    expect(canUserWriteFiscal('TECNICO_CAMPO', false)).toBe(false);
  });

  it('filterBudgets aplica filtros combinados de origen, estado, saldo CxC, facturas y búsqueda por N° Control SENIAT', () => {
    const cartera: EnrichedMasterBudget[] = [
      makeBudget({
        id: 'p-apu',
        codigo: 'PRES-APU-01',
        origen: 'SERVICIOS_APU',
        estado: 'FACTURADO',
        saldoPendienteUsd: 500,
        facturasSeniat: [
          {
            id: 'f1',
            fechaEmision: '2026-12-10',
            numeroFactura: '000458',
            numeroControl: '00-009812',
            tasaBcv: 64.25,
            baseImponibleUsd: 1000,
            ivaUsd: 160,
            totalFacturadoUsd: 1160,
            netoACobrarUsd: 1020,
            totalFacturadoBs: 74530
          }
        ]
      }),
      makeBudget({
        id: 'm12-eq',
        codigo: 'COT-EQ-02',
        origen: 'VENTA_EQUIPOS',
        estado: 'COBRADO_TOTAL',
        saldoPendienteUsd: 0,
        facturasSeniat: []
      }),
      makeBudget({
        id: 'p-anul',
        codigo: 'PRES-ANUL-03',
        origen: 'HISTORICO',
        esHistorico: true,
        estado: 'ANULADO',
        saldoPendienteUsd: 300
      })
    ];

    expect(filterBudgets(cartera, { origin: 'VENTA_EQUIPOS' }).map((b) => b.id)).toEqual([
      'm12-eq'
    ]);
    expect(filterBudgets(cartera, { state: 'FACTURADO' }).map((b) => b.id)).toEqual([
      'p-apu'
    ]);
    // onlyWithBalance excluye ANULADO aunque tenga saldoPendienteUsd > 0
    expect(filterBudgets(cartera, { onlyWithBalance: true }).map((b) => b.id)).toEqual([
      'p-apu'
    ]);
    expect(filterBudgets(cartera, { onlyWithInvoices: true }).map((b) => b.id)).toEqual([
      'p-apu'
    ]);
    // Búsqueda por N° Control dentro de facturasSeniat
    expect(filterBudgets(cartera, { search: '00-009812' }).map((b) => b.id)).toEqual([
      'p-apu'
    ]);
  });

  it('computeBudgetsKpis excluye ANULADO/RECHAZADO y no contamina utilidad ni margen con históricos sin desglose', () => {
    const cartera: EnrichedMasterBudget[] = [
      // Activo medido #1: Base 1000, Utilidad 400 (40%), APROBADO sin factura
      makeBudget({
        id: 'b1',
        estado: 'APROBADO',
        totalUsd: 1160,
        baseIngresoSinIvaUsd: 1000,
        cobradoTotalUsd: 500,
        totalRetencionesIvaUsd: 0,
        totalRetencionesIslrUsd: 0,
        totalRetencionesUsd: 0,
        saldoPendienteUsd: 660,
        utilidadNetaUsd: 400,
        sinDesgloseHistorico: false,
        totalFacturadoSeniatUsd: 0,
        facturasSeniat: []
      }),
      // Activo medido #2: Base 3000, Utilidad 600 (20%), FACTURADO con 1 factura
      makeBudget({
        id: 'b2',
        estado: 'FACTURADO',
        totalUsd: 3480,
        baseIngresoSinIvaUsd: 3000,
        cobradoTotalUsd: 2000,
        totalRetencionesIvaUsd: 360,
        totalRetencionesIslrUsd: 60,
        totalRetencionesUsd: 420,
        saldoPendienteUsd: 1060,
        utilidadNetaUsd: 600,
        sinDesgloseHistorico: false,
        totalFacturadoSeniatUsd: 3480,
        facturasSeniat: [
          {
            id: 'f2',
            fechaEmision: '2026-12-12',
            numeroFactura: '000500',
            numeroControl: '00-000500',
            tasaBcv: 62,
            baseImponibleUsd: 3000,
            ivaUsd: 480,
            totalFacturadoUsd: 3480,
            netoACobrarUsd: 3060,
            totalFacturadoBs: 215760
          }
        ]
      }),
      // Histórico sin desglose: suma a cartera pero NO a utilidad/margen
      makeBudget({
        id: 'b-hist',
        origen: 'HISTORICO',
        esHistorico: true,
        sinDesgloseHistorico: true,
        estado: 'COBRADO_TOTAL',
        totalUsd: 2000,
        baseIngresoSinIvaUsd: 2000,
        cobradoTotalUsd: 2000,
        totalRetencionesIvaUsd: 0,
        totalRetencionesIslrUsd: 0,
        totalRetencionesUsd: 0,
        saldoPendienteUsd: 0,
        utilidadNetaUsd: null,
        margenRealPct: null,
        totalFacturadoSeniatUsd: 0,
        facturasSeniat: []
      }),
      // Anulado: ignorado por completo
      makeBudget({
        id: 'b-anul',
        estado: 'ANULADO',
        totalUsd: 9999,
        saldoPendienteUsd: 9999,
        utilidadNetaUsd: 5000
      })
    ];

    const kpis = computeBudgetsKpis(cartera);
    expect(kpis.activeCount).toBe(3);
    expect(kpis.totalPortfolioUsd).toBe(6640); // 1160 + 3480 + 2000
    expect(kpis.totalBaseSinIvaUsd).toBe(6000);
    expect(kpis.totalCollectedPlusRetUsd).toBe(4920); // 500 + (2000+420) + 2000
    expect(kpis.totalPendingUsd).toBe(1720); // 660 + 1060
    expect(kpis.pendingCount).toBe(2);

    // Utilidad ponderada solo sobre b1 + b2: (400 + 600) / (1000 + 3000) = 1000 / 4000 = 25%
    expect(kpis.measuredUtilityCount).toBe(2);
    expect(kpis.totalUtilityUsd).toBe(1000);
    expect(kpis.weightedMarginPct).toBe(25);

    // Fiscal SENIAT
    expect(kpis.totalFacturadoSeniatUsd).toBe(3480);
    expect(kpis.totalInvoicesCount).toBe(1);
    expect(kpis.totalRetencionesIvaUsd).toBe(360);
    expect(kpis.totalRetencionesIslrUsd).toBe(60);
    expect(kpis.totalRetencionesUsd).toBe(420);
    expect(kpis.approvedPendingInvoiceCount).toBe(1);
  });

  it('getBudgetLinkedMovements conserva todos los asientos tras promover m6-abc / m12-xyz a presupuestos_maestro', () => {
    const movs: LinkedTreasuryMovement[] = [
      {
        id: 'mov-1',
        tipo: 'INGRESO',
        fecha: '2026-11-10',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 300,
        equivalenteUsd: 300,
        concepto: 'Anticipo inicial en M6',
        presupuestoId: 'm6-leg123'
      },
      {
        id: 'mov-2',
        tipo: 'EGRESO',
        fecha: '2026-12-02',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 120,
        equivalenteUsd: 120,
        concepto: 'Compra válvula tras promoción',
        presupuestoId: 'pres-master-99'
      },
      {
        id: 'mov-3',
        tipo: 'INGRESO',
        fecha: '2026-12-05',
        cuentaId: 'cta-usd',
        moneda: 'USD',
        montoOriginal: 50,
        equivalenteUsd: 50,
        concepto: 'Otro proyecto',
        presupuestoId: 'pres-otro'
      }
    ];

    const linked = getBudgetLinkedMovements(movs, {
      id: 'pres-master-99',
      legacySourceId: 'leg123'
    });

    expect(linked.map((m) => m.id)).toEqual(['mov-2', 'mov-1']);
  });

  it('computeSeniatInvoicePreview calcula IVA 16% automático cuando ivaUsd viene vacío ("")', () => {
    const preview = computeSeniatInvoicePreview({
      baseImponibleUsd: '1000',
      montoExentoUsd: '200',
      ivaUsd: '',
      tasaBcv: '60'
    });
    expect(preview.ivaUsd).toBe(160);
    expect(preview.totalFacturadoUsd).toBe(1360);
    expect(preview.totalFacturadoBs).toBe(81600);
  });

  it('computeSeniatInvoicePreview calcula Ret. IVA 75%, Ret. ISLR con sustraendo (piso 0) e IGTF 3%', () => {
    const preview = computeSeniatInvoicePreview({
      baseImponibleUsd: '2000',
      montoExentoUsd: '0',
      ivaUsd: '', // 320
      retencionIvaPct: '75', // 240
      retencionIslrPct: '2', // 40 bruto
      sustraendoIslrUsd: '15', // 40 - 15 = 25 neto
      baseIgtfUsd: '1000', // IGTF 3% = 30
      igtfUsd: '',
      tasaBcv: '50.25'
    });

    expect(preview.ivaUsd).toBe(320);
    expect(preview.retencionIvaUsd).toBe(240);
    expect(preview.retencionIslrUsd).toBe(25);
    expect(preview.totalRetencionesUsd).toBe(265);
    expect(preview.igtfUsd).toBe(30);
    // Total facturado: 2000 + 320 + 30 = 2350
    expect(preview.totalFacturadoUsd).toBe(2350);
    // Neto a cobrar: 2350 - 265 = 2085
    expect(preview.netoACobrarUsd).toBe(2085);
    // Bs: 2350 * 50.25 = 118087.50
    expect(preview.totalFacturadoBs).toBe(118087.5);
  });

  it('computeSeniatInvoicePreview aplica piso 0 cuando el sustraendo ISLR supera la retención bruta', () => {
    const preview = computeSeniatInvoicePreview({
      baseImponibleUsd: '500',
      retencionIslrPct: '1', // 5
      sustraendoIslrUsd: '20',
      tasaBcv: '55'
    });
    expect(preview.retencionIslrUsd).toBe(0);
  });

  it('computeSeniatInvoicePreview devuelve totalFacturadoBs = null cuando tasaBcv es null o vacía (sin inventar tasa)', () => {
    const preview = computeSeniatInvoicePreview({
      baseImponibleUsd: '1000',
      ivaUsd: '',
      tasaBcv: null
    });
    expect(preview.validRate).toBe(false);
    expect(preview.totalFacturadoUsd).toBe(1160);
    expect(preview.totalFacturadoBs).toBeNull();
  });

  it('buildPortfolioExportSheets genera las 2 hojas corporativas (Cartera Maestra y Libro Facturas SENIAT)', () => {
    const sheets = buildPortfolioExportSheets([
      makeBudget({
        codigo: 'PRES-EXP-01',
        facturasSeniat: [
          {
            id: 'fac-exp-1',
            tipoDocumento: 'FACTURA',
            fechaEmision: '2026-12-15',
            numeroFactura: '000901',
            numeroControl: '00-000901',
            tasaBcv: 64.12,
            baseImponibleUsd: 1000,
            ivaUsd: 160,
            totalFacturadoUsd: 1160,
            netoACobrarUsd: 1020,
            totalFacturadoBs: 74379.2
          }
        ]
      })
    ]);

    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Cartera Maestra');
    expect(sheets[0].rows).toHaveLength(1);
    expect(sheets[1].name).toBe('Libro Facturas SENIAT');
    expect(sheets[1].rows).toHaveLength(1);
    expect(sheets[1].rows[0].numeroControl).toBe('00-000901');
  });
});
