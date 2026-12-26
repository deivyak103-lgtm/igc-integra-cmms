import { describe, expect, it } from 'vitest';
import {
  buildZonesExportSheets,
  canUserManageZones,
  computeZonesKpis,
  enrichZonesWithOperationalStats,
  filterZones,
  isZoneSelectedInGlobalHeader
} from './zonesViewModel';

const SAMPLE_ZONES = [
  {
    id: 'sede-hcc',
    codigo: 'HCC-01',
    nombre: 'Hospital de Clínicas Caracas',
    rifCliente: 'J-00012345-6',
    tipo: 'SEDE',
    parentId: null,
    sectorCliente: 'Clínico / Hospitalario (NFPA 99)',
    ciudadEstado: 'Caracas, Distrito Capital',
    direccionFiscal: 'Av. Panteón, San Bernardino',
    atencionContacto: 'Ing. Roberto Salazar',
    telefonoCliente: '0212-5551234',
    areas: [
      {
        id: 'area-qx-1',
        codigo: 'HCC-QX01',
        nombre: 'Quirófano Cardiovascular',
        pisoNivel: 'Piso 2',
        nfpaCategory: 'CAT_1',
        criticalSystems: {
          gasesMedicinales: true,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'POSITIVA'
        },
        gasesList: ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
      },
      {
        id: 'area-cons-1',
        codigo: 'HCC-CON01',
        nombre: 'Consultorios Externos',
        pisoNivel: 'Piso 1',
        nfpaCategory: 'CAT_3'
      }
    ]
  },
  {
    id: 'child-uci-hcc',
    codigo: 'HCC-UCI',
    nombre: 'UCI Neonatal',
    tipo: 'AREA_CLINICA',
    parentId: 'sede-hcc',
    categoriaNFPA99: 'Cat. 1 - Cuidados Críticos'
  },
  {
    id: 'sede-planta-polar',
    codigo: 'PLT-02',
    nombre: 'Planta Industrial Valencia',
    rifCliente: 'J-30112233-9',
    tipo: 'SEDE',
    parentId: null,
    facilityType: 'INDUSTRIA_PLANTA',
    ciudadEstado: 'Valencia, Carabobo',
    areas: [
      {
        id: 'area-comp-1',
        codigo: 'PLT-COMP',
        nombre: 'Sala de Compresores Atlas',
        pisoNivel: 'Nave B',
        nfpaCategory: 'NO_APLICA'
      }
    ]
  }
];

const SAMPLE_EQUIPMENT = [
  {
    id: 'eq-1',
    codigo: 'EQ-CH-01',
    nombre: 'Chiller Quirúrgico Trane 120 TR',
    sedeId: 'sede-hcc'
  },
  {
    id: 'eq-2',
    codigo: 'EQ-VM-02',
    nombre: 'Bomba de Vacío Medicinal Becker',
    zoneId: 'child-uci-hcc' // Apunta al sub-nodo hijo de sede-hcc
  },
  {
    id: 'eq-3',
    codigo: 'EQ-CP-01',
    nombre: 'Compresor Tornillo 75 HP',
    zonaId: 'sede-planta-polar'
  }
];

const SAMPLE_WORK_ORDERS = [
  {
    id: 'ot-1',
    codigo: 'OT-001',
    sedeId: 'sede-hcc',
    estado: 'En Proceso'
  },
  {
    id: 'ot-2',
    codigo: 'OT-002',
    equipoId: 'eq-2', // Sin sedeId directo, pero vinculado a eq-2 de sede-hcc
    estado: 'Abierta'
  },
  {
    id: 'ot-3',
    codigo: 'OT-003',
    sedeId: 'sede-hcc',
    estado: 'Cerrada' // No debe contarse como OT abierta
  },
  {
    id: 'ot-4',
    codigo: 'OT-004',
    sedeId: 'sede-planta-polar',
    estado: 'Pendiente'
  }
];

describe('zonesViewModel — Estadísticas cruzadas, filtros, RBAC y exportación', () => {
  it('enriquece cada sede raíz con equipos, áreas totales, áreas críticas NFPA 99 y OTs abiertas sin incluir sub-nodos como sedes', () => {
    const enriched = enrichZonesWithOperationalStats(
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_WORK_ORDERS
    );

    expect(enriched).toHaveLength(2);

    const hcc = enriched.find((z) => z.id === 'sede-hcc');
    expect(hcc).toBeDefined();
    expect(hcc?.areasCount).toBe(3); // 2 embebidas + 1 sub-documento legacy
    expect(hcc?.criticalAreasCount).toBe(2); // Quirófano (CAT_1) + UCI Neonatal (CAT_1)
    expect(hcc?.equipmentCount).toBe(2);
    expect(hcc?.openWorkOrdersCount).toBe(2); // ot-1 + ot-2 (ot-3 está Cerrada)
    expect(hcc?.totalWorkOrdersCount).toBe(3);

    const planta = enriched.find((z) => z.id === 'sede-planta-polar');
    expect(planta?.facilityType).toBe('INDUSTRIA_PLANTA');
    expect(planta?.areasCount).toBe(1);
    expect(planta?.criticalAreasCount).toBe(0);
    expect(planta?.equipmentCount).toBe(1);
    expect(planta?.openWorkOrdersCount).toBe(1);
  });

  it('tolera colecciones vacías o campos faltantes sin fallar', () => {
    const enriched = enrichZonesWithOperationalStats([
      { id: 'sede-vacia', nombre: 'Edificio Torre Este' }
    ]);
    expect(enriched).toHaveLength(1);
    expect(enriched[0].areasCount).toBe(0);
    expect(enriched[0].equipmentCount).toBe(0);
    expect(enriched[0].openWorkOrdersCount).toBe(0);
  });

  it('busca sedes por nombre de área interna además de RIF, cliente o contacto', () => {
    const enriched = enrichZonesWithOperationalStats(SAMPLE_ZONES);

    const byInternalArea = filterZones(enriched, {
      search: 'Cardiovascular'
    });
    expect(byInternalArea).toHaveLength(1);
    expect(byInternalArea[0].id).toBe('sede-hcc');

    const byCompressorArea = filterZones(enriched, {
      search: 'Compresores Atlas'
    });
    expect(byCompressorArea).toHaveLength(1);
    expect(byCompressorArea[0].id).toBe('sede-planta-polar');

    const byRif = filterZones(enriched, { search: 'J-30112233-9' });
    expect(byRif).toHaveLength(1);
    expect(byRif[0].id).toBe('sede-planta-polar');
  });

  it('filtra por tipo de infraestructura y por presencia de áreas críticas NFPA 99 (Cat. 1–2)', () => {
    const enriched = enrichZonesWithOperationalStats(SAMPLE_ZONES);

    const criticalOnly = filterZones(enriched, {
      onlyWithCriticalAreas: true
    });
    expect(criticalOnly).toHaveLength(1);
    expect(criticalOnly[0].id).toBe('sede-hcc');

    const industrialOnly = filterZones(enriched, {
      facilityType: 'INDUSTRIA_PLANTA'
    });
    expect(industrialOnly).toHaveLength(1);
    expect(industrialOnly[0].id).toBe('sede-planta-polar');
  });

  it('prioriza la sede seleccionada en cabecera global sin ocultar las demás sedes al CEO/Gerencia', () => {
    const enriched = enrichZonesWithOperationalStats(SAMPLE_ZONES);
    const prioritized = filterZones(enriched, {
      activeSedeFilter: 'sede-planta-polar'
    });

    expect(prioritized).toHaveLength(2);
    expect(prioritized[0].id).toBe('sede-planta-polar');
    expect(
      isZoneSelectedInGlobalHeader('sede-planta-polar', 'sede-planta-polar')
    ).toBe(true);
    expect(isZoneSelectedInGlobalHeader('sede-hcc', 'TODAS')).toBe(false);
  });

  it('calcula correctamente los KPIs globales del módulo', () => {
    const enriched = enrichZonesWithOperationalStats(
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_WORK_ORDERS
    );
    const kpis = computeZonesKpis(enriched);

    expect(kpis).toEqual({
      totalZones: 2,
      totalAreas: 4,
      criticalAreasCount: 2,
      totalEquipmentCount: 3,
      openWorkOrdersCount: 3,
      hospitalZonesCount: 1
    });
  });

  it('aplica segregación RBAC exacta alineada con `isManagementRole()` en `firestore.rules`', () => {
    expect(canUserManageZones('CEO')).toBe(true);
    expect(canUserManageZones('DIRECTOR_OPERACIONES')).toBe(true);
    expect(canUserManageZones('COORDINADOR_SEDE')).toBe(true);
    expect(canUserManageZones('TECNICO_CAMPO', true)).toBe(true); // flag esCEO

    expect(canUserManageZones('ADMINISTRACION_FINANZAS')).toBe(false);
    expect(canUserManageZones('CONTADORA_SENIAT')).toBe(false);
    expect(canUserManageZones('ESPECIALISTA')).toBe(false);
    expect(canUserManageZones('TECNICO_CAMPO')).toBe(false);
    expect(canUserManageZones('AUDITOR_CLIENTE')).toBe(false);
  });

  it('construye las 2 hojas Excel (`Clientes y Sedes` y `Mapa de Áreas y NFPA 99`) con filas desglosadas', () => {
    const enriched = enrichZonesWithOperationalStats(
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_WORK_ORDERS
    );
    const sheets = buildZonesExportSheets(enriched);

    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Clientes y Sedes');
    expect(sheets[0].rows).toHaveLength(2);
    expect(sheets[1].name).toBe('Mapa de Áreas y NFPA 99');
    expect(sheets[1].rows).toHaveLength(4);
    expect(sheets[1].rows[0].esCritica).toBe('SÍ');
  });
});
