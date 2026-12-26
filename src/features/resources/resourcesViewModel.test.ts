import { describe, expect, it } from 'vitest';
import {
  buildResourcesExportSheets,
  calculateStockAdjustment,
  canUserDeleteResource,
  canUserManageHr,
  canUserManageKardex,
  canUserManageSuppliers,
  classifyStockStatus,
  computeKardexValuationUsd,
  computeResourcesKpis,
  enrichKardexItems,
  enrichStaffRecords,
  enrichSuppliers,
  filterKardexItems,
  filterStaffRecords,
  filterSuppliers,
  generateNextKardexSku,
  generateNextSupplierCode,
  mergeCanonicalKardexAndLegacyInventory
} from './resourcesViewModel';

describe('resourcesViewModel', () => {
  it('clasifica nivel de stock en AGOTADO (<= 0), CRITICO (en o bajo el mínimo) y SALUDABLE (> mínimo)', () => {
    expect(classifyStockStatus({ stockActual: 0, stockMinimo: 3 })).toBe('AGOTADO');
    expect(classifyStockStatus({ stockActual: -2, stockMinimo: 3 })).toBe('AGOTADO');
    expect(classifyStockStatus({ stockActual: 3, stockMinimo: 3 })).toBe('CRITICO');
    expect(classifyStockStatus({ stockActual: 1, stockMinimo: 3 })).toBe('CRITICO');
    expect(classifyStockStatus({ stockActual: 4, stockMinimo: 3 })).toBe('SALUDABLE');
  });

  it('calcula valorización USD en centavos exactos sin errores de coma flotante (0.1 + 0.2 y cantidades decimales)', () => {
    const summary = computeKardexValuationUsd([
      { id: 'item_a', stockActual: 1, costoUnitarioUSD: 0.1 },
      { id: 'item_b', stockActual: 1, costoUnitarioUSD: 0.2 },
      { id: 'item_c', stockActual: 2.5, costoUnitarioUSD: 19.99 },
      { id: 'item_neg', stockActual: -5, costoUnitarioUSD: 50 }
    ]);

    // 0.10 (10c) + 0.20 (20c) + 2.5 * 19.99 (4997.5c -> half-up 4998c = $49.98) + 0 = 5028c = $50.28
    expect(summary.byItemIdCents.item_a).toBe(10);
    expect(summary.byItemIdCents.item_b).toBe(20);
    expect(summary.byItemIdCents.item_c).toBe(4998);
    expect(summary.byItemIdCents.item_neg).toBe(0);
    expect(summary.totalValuationCents).toBe(5028);
    expect(summary.totalValuationUsd).toBe(50.28);
  });

  it('valida movimientos ENTRADA, SALIDA (bloqueando salidas superiores al stock) y AJUSTE directo', () => {
    const entrada = calculateStockAdjustment(10, 'ENTRADA', 5);
    expect(entrada).toEqual({ valid: true, nextStock: 15, delta: 5 });

    const salidaOk = calculateStockAdjustment(10, 'SALIDA', 3.5);
    expect(salidaOk).toEqual({ valid: true, nextStock: 6.5, delta: -3.5 });

    const salidaExcedida = calculateStockAdjustment(4, 'SALIDA', 5);
    expect(salidaExcedida.valid).toBe(false);
    expect(salidaExcedida.nextStock).toBe(4);
    expect(salidaExcedida.error).toContain('Stock insuficiente');

    const ajuste = calculateStockAdjustment(10, 'AJUSTE', 0);
    expect(ajuste).toEqual({ valid: true, nextStock: 0, delta: -10 });

    const ajusteNegativo = calculateStockAdjustment(10, 'AJUSTE', -1);
    expect(ajusteNegativo.valid).toBe(false);
  });

  it('aplica segregación RBAC estricta alineada con firestore.rules (solo isManagementRole muta o elimina)', () => {
    const ceo = { uid: 'u1', rol: 'CEO', aprobado: true, estado: 'ACTIVO' };
    const director = { uid: 'u2', rol: 'DIRECTOR_OPERACIONES', aprobado: true, estado: 'ACTIVO' };
    const coord = { uid: 'u3', rol: 'COORDINADOR_SEDE', aprobado: true, estado: 'ACTIVO' };
    const tech = { uid: 'u4', rol: 'TECNICO_CAMPO', aprobado: true, estado: 'ACTIVO' };
    const finanzas = { uid: 'u5', rol: 'ADMINISTRACION_FINANZAS', aprobado: true, estado: 'ACTIVO' };
    const auditor = { uid: 'u6', rol: 'AUDITOR_CLIENTE', aprobado: true, estado: 'ACTIVO' };
    const suspendido = { uid: 'u7', rol: 'CEO', aprobado: true, estado: 'SUSPENDIDO' };

    for (const allowed of [ceo, director, coord]) {
      expect(canUserManageKardex(allowed)).toBe(true);
      expect(canUserManageSuppliers(allowed)).toBe(true);
      expect(canUserManageHr(allowed)).toBe(true);
      expect(canUserDeleteResource(allowed)).toBe(true);
    }

    for (const readonly of [tech, finanzas, auditor, suspendido, null]) {
      expect(canUserManageKardex(readonly)).toBe(false);
      expect(canUserManageSuppliers(readonly)).toBe(false);
      expect(canUserManageHr(readonly)).toBe(false);
      expect(canUserDeleteResource(readonly)).toBe(false);
    }
  });

  it('enriquece Kardex cruzando proveedores e imputaciones de repuestos desde Órdenes de Trabajo', () => {
    const suppliers = [
      { id: 'prov_1', razonSocial: 'CLIMA HOSPITALARIO C.A.', rif: 'J-40112233-4' }
    ];
    const items = [
      {
        id: 'kdx_1',
        codigo: 'KDX-001',
        nombre: 'Filtro HEPA H14 24x24',
        categoria: 'Filtros Absolutos HEPA / Prefiltros',
        stockActual: 2,
        stockMinimo: 4,
        costoUnitarioUSD: 120,
        proveedorId: 'prov_1'
      }
    ];
    const workOrders = [
      {
        id: 'wo_1',
        folio: 'OT-00120',
        tecnicoAsignado: 'Ing. Ruiz',
        recursosCampo: [
          {
            id: 'part_1',
            kardexItemId: 'kdx_1',
            codigoKardex: 'KDX-001',
            cantidad: 1,
            costoTotalUSD: 120,
            fecha: '2026-06-10'
          }
        ]
      }
    ];

    const [enriched] = enrichKardexItems(items, suppliers, [], workOrders);
    expect(enriched.stockStatus).toBe('CRITICO');
    expect(enriched.proveedorNombre).toBe('CLIMA HOSPITALARIO C.A.');
    expect(enriched.valorizacionUsd).toBe(240);
    expect(enriched.movimientos).toHaveLength(1);
    expect(enriched.movimientos[0].referenciaOt).toBe('OT-00120');
  });

  it('filtra ítems de Kardex por búsqueda, categoría y estado de stock', () => {
    const enriched = enrichKardexItems([
      {
        id: 'k1',
        codigo: 'KDX-001',
        nombre: 'Sensor O2 Biomédico',
        categoria: 'Componentes Electromédicos',
        ubicacionAlmacen: 'Gaveta B-02',
        stockActual: 0,
        stockMinimo: 2,
        costoUnitarioUSD: 85
      },
      {
        id: 'k2',
        codigo: 'KDX-002',
        nombre: 'Correa Trapecial B-68',
        categoria: 'Sellos Mecánicos, Rodamientos y Correas',
        ubicacionAlmacen: 'Estante A-01',
        stockActual: 12,
        stockMinimo: 3,
        costoUnitarioUSD: 18
      }
    ]);

    expect(filterKardexItems(enriched, { stockStatus: 'AGOTADO' })).toHaveLength(1);
    expect(filterKardexItems(enriched, { lowOrOutOnly: true })).toHaveLength(1);
    expect(filterKardexItems(enriched, { search: 'gaveta b-02' })).toHaveLength(1);
    expect(
      filterKardexItems(enriched, { category: 'Sellos Mecánicos, Rodamientos y Correas' })
    ).toHaveLength(1);
  });

  it('filtra proveedores por texto (razón social, RIF, contacto), especialidad y estado activo', () => {
    const suppliers = enrichSuppliers([
      {
        id: 's1',
        codigo: 'PROV-001',
        razonSocial: 'OXIGENO MEDICO VENEZUELA',
        rif: 'J-30998877-1',
        especialidad: 'Gases Medicinales',
        atencionContacto: 'Laura Gómez',
        activo: true
      },
      {
        id: 's2',
        codigo: 'PROV-002',
        razonSocial: 'SUMINISTROS INACTIVOS',
        rif: 'J-20111222-3',
        especialidad: 'Ferretería Industrial',
        activo: false
      }
    ]);

    expect(filterSuppliers(suppliers, { onlyActive: true })).toHaveLength(1);
    expect(filterSuppliers(suppliers, { search: '30998877' })).toHaveLength(1);
    expect(filterSuppliers(suppliers, { category: 'Ferretería Industrial' })).toHaveLength(1);
  });

  it('enriquece RRHH detectando certificaciones por vencer o vencidas y filtra por estado y especialidad', () => {
    const staff = enrichStaffRecords(
      [
        {
          id: 'p1',
          nombre: 'Miguel Torres',
          cedula: 'V-18222333',
          cargo: 'Especialista Gases',
          especialidad: 'Gases Medicinales',
          certificaciones: 'ASSE 6030 Verificador NFPA 99',
          fechaVencimientoCertificacion: '2026-06-25',
          estado: 'Activo'
        },
        {
          id: 'p2',
          nombre: 'Ana Rivas',
          cedula: 'V-20444555',
          cargo: 'Técnico HVAC',
          especialidad: 'HVAC',
          certificaciones: 'Manejo Refrigerantes',
          fechaVencimientoCertificacion: '2026-05-01',
          estado: 'Inactivo'
        }
      ],
      [],
      '2026-06-15'
    );

    const miguel = staff.find((s) => s.id === 'p1')!;
    const ana = staff.find((s) => s.id === 'p2')!;

    expect(miguel.certStatus).toBe('POR_VENCER');
    expect(miguel.certDaysRemaining).toBe(10);
    expect(ana.certStatus).toBe('VENCIDA');

    expect(filterStaffRecords(staff, { status: 'ACTIVO' })).toHaveLength(1);
    expect(filterStaffRecords(staff, { specialty: 'HVAC' })).toHaveLength(1);
    expect(filterStaffRecords(staff, { search: '18222333' })).toHaveLength(1);
  });

  it('consolida KPIs ejecutivos de Kardex, Proveedores y Personal', () => {
    const kardex = enrichKardexItems([
      { id: 'k1', stockActual: 0, stockMinimo: 2, costoUnitarioUSD: 50 },
      { id: 'k2', stockActual: 2, stockMinimo: 5, costoUnitarioUSD: 30 },
      { id: 'k3', stockActual: 10, stockMinimo: 3, costoUnitarioUSD: 12.5 }
    ]);
    const suppliers = enrichSuppliers([
      { id: 's1', razonSocial: 'Prov A', activo: true },
      { id: 's2', razonSocial: 'Prov B', activo: false }
    ]);
    const staff = enrichStaffRecords(
      [{ id: 'p1', nombre: 'Colab A', estado: 'Activo' }],
      [],
      '2026-06-15'
    );

    const kpis = computeResourcesKpis(kardex, suppliers, staff);
    expect(kpis.totalSkus).toBe(3);
    expect(kpis.outOfStockCount).toBe(1);
    expect(kpis.lowOrOutStockCount).toBe(2);
    // 0*50 + 2*30 (60) + 10*12.5 (125) = $185.00
    expect(kpis.inventoryValueUsd).toBe(185);
    expect(kpis.activeSuppliersCount).toBe(1);
    expect(kpis.activeStaffCount).toBe(1);
  });

  it('genera las 3 hojas Excel omitiendo tarifas y cédula en RRHH cuando el usuario no tiene permiso gerencial', () => {
    const kardex = enrichKardexItems([
      { id: 'k1', codigo: 'KDX-001', nombre: ' Válvula', stockActual: 3, costoUnitarioUSD: 40 }
    ]);
    const suppliers = enrichSuppliers([
      { id: 's1', codigo: 'PROV-001', razonSocial: 'Valvulería CA', rif: 'J-123' }
    ]);
    const staff = enrichStaffRecords([
      {
        id: 'p1',
        nombre: 'Pedro Pérez',
        cedula: 'V-15000111',
        cargo: 'Técnico',
        costoHoraUSD: 18,
        tarifaVentaHoraUSD: 42
      }
    ]);

    const restrictedSheets = buildResourcesExportSheets(kardex, suppliers, staff, {
      includeSensitiveHr: false
    });
    expect(restrictedSheets).toHaveLength(3);
    expect(restrictedSheets[0].name).toBe('Kardex e Inventario');
    expect(restrictedSheets[1].name).toBe('Proveedores');
    expect(restrictedSheets[2].name).toBe('Personal y RRHH');
    expect(restrictedSheets[2].rows[0]).not.toHaveProperty('costoHoraUsd');
    expect(restrictedSheets[2].rows[0]).not.toHaveProperty('cedula');

    const fullSheets = buildResourcesExportSheets(kardex, suppliers, staff, {
      includeSensitiveHr: true
    });
    expect(fullSheets[2].rows[0]).toHaveProperty('costoHoraUsd', 18);
    expect(fullSheets[2].rows[0]).toHaveProperty('cedula', 'V-15000111');
  });

  it('genera códigos correlativos KDX-001+ y PROV-001+ sin colisiones', () => {
    expect(generateNextKardexSku([])).toBe('KDX-001');
    expect(generateNextKardexSku([{ codigo: 'KDX-009' }, { codigo: 'KDX-003' }])).toBe('KDX-010');

    expect(generateNextSupplierCode([])).toBe('PROV-001');
    expect(generateNextSupplierCode([{ codigo: 'PROV-014' }])).toBe('PROV-015');
  });

  it('consolida fuente única kardexItems priorizando kardexItems sobre inventory histórico y filtrando semillas legacy', () => {
    const primaryKardex = [
      { id: 'kdx_shared', codigo: 'KDX-001', nombre: 'Filtro HEPA (Canónico)', stockActual: 9 },
      { id: 'rep-001', codigo: 'SEED-1', nombre: 'Semilla descartada', stockActual: 99 }
    ];
    const historicalInventory = [
      { id: 'kdx_shared', codigo: 'KDX-001', nombre: 'Filtro HEPA (Obsoleto)', stockActual: 2 },
      { id: 'inv_legacy_only', codigo: 'KDX-055', nombre: 'Válvula Check Cobre 1"', stockActual: 4 },
      { id: 'rep-002', codigo: 'SEED-2', nombre: 'Semilla inventario descartada', stockActual: 10 }
    ];

    const merged = mergeCanonicalKardexAndLegacyInventory(primaryKardex, historicalInventory);
    expect(merged).toHaveLength(2);

    const shared = merged.find((item) => item.id === 'kdx_shared');
    expect(shared?.stockActual).toBe(9);
    expect(shared?.nombre).toBe('Filtro HEPA (Canónico)');

    const legacyPreserved = merged.find((item) => item.id === 'inv_legacy_only');
    expect(legacyPreserved?.stockActual).toBe(4);
    expect(legacyPreserved?.codigo).toBe('KDX-055');
  });
});
