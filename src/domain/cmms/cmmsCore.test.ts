import { describe, expect, it } from 'vitest';
import {
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  buildSuggestedAreasForFacility,
  extractAreasFromZone,
  generateCmmsId,
  isCriticalNfpa99Category,
  normalizeSedeReference,
  resolveFacilityType,
  resolveNfpa99Category
} from './cmmsCore';

describe('cmmsCore — Fundación pura de infraestructura y NFPA 99', () => {
  it('mapea categorías NFPA 99 tanto desde claves canónicas como textos legacy de Firestore', () => {
    expect(resolveNfpa99Category('CAT_1')).toBe('CAT_1');
    expect(
      resolveNfpa99Category(
        'Cat. 1 - Cuidados Críticos (Falla causa lesión grave/muerte)'
      )
    ).toBe('CAT_1');
    expect(
      resolveNfpa99Category('Cat. 2 - Cuidados Generales (Falla causa lesión menor)')
    ).toBe('CAT_2');
    expect(resolveNfpa99Category('Cat. 3 - Cuidados Básicos')).toBe('CAT_3');
    expect(resolveNfpa99Category('Cat. 4 - Soporte / Áreas Técnicas')).toBe(
      'CAT_4'
    );
    expect(
      resolveNfpa99Category('No Aplica (Sede Corporativa / Industrial)')
    ).toBe('NO_APLICA');
    expect(resolveNfpa99Category('')).toBe('NO_APLICA');

    expect(isCriticalNfpa99Category('CAT_1')).toBe(true);
    expect(isCriticalNfpa99Category('Cat. 2 - Emergencia')).toBe(true);
    expect(isCriticalNfpa99Category('CAT_3')).toBe(false);
    expect(NFPA99_RISK_CATEGORIES.CAT_1.badgeVariant).toBe('danger');
    expect(NFPA99_RISK_CATEGORIES.CAT_2.badgeVariant).toBe('warning');
  });

  it('resuelve perfiles adaptativos de infraestructura en documentos nuevos y legacy', () => {
    expect(
      resolveFacilityType({ facilityType: 'INDUSTRIA_PLANTA' })
    ).toBe('INDUSTRIA_PLANTA');
    expect(
      resolveFacilityType({
        sectorCliente: 'Clínico / Hospitalario (NFPA 99)'
      })
    ).toBe('HOSPITAL_CLINICA');
    expect(
      resolveFacilityType({
        nombre: 'Laboratorio Bioanálisis Central'
      })
    ).toBe('LABORATORIO_DIAGNOSTICO');
    expect(
      resolveFacilityType({
        sectorCliente: 'Comercial / Corporativo / Condominio',
        categoriaNFPA99: 'No Aplica'
      })
    ).toBe('COMERCIO_CORPORATIVO');
  });

  it('genera plantillas adaptativas de áreas sugeridas según el tipo de sede', () => {
    const hospitalAreas = buildSuggestedAreasForFacility(
      'HOSPITAL_CLINICA',
      'HCC'
    );
    expect(hospitalAreas.length).toBeGreaterThanOrEqual(4);
    expect(
      hospitalAreas.some(
        (a) =>
          a.nfpaCategory === 'CAT_1' && a.criticalSystems.gasesMedicinales
      )
    ).toBe(true);
    expect(hospitalAreas[0].codigo.startsWith('HCC-')).toBe(true);

    const industrialAreas = buildSuggestedAreasForFacility(
      'INDUSTRIA_PLANTA',
      'PLT'
    );
    expect(industrialAreas.length).toBeGreaterThanOrEqual(3);
    expect(industrialAreas.every((a) => a.nfpaCategory === 'NO_APLICA')).toBe(
      true
    );
    expect(FACILITY_TYPES.INDUSTRIA_PLANTA.requiresNfpa99).toBe(false);
  });

  it('normaliza sedeId válido desde el campo canónico `sedeId`', () => {
    const zones = [
      { id: 'sede-hcc', nombre: 'Hospital de Clínicas Caracas', tipo: 'SEDE' }
    ];
    const ref = normalizeSedeReference({ sedeId: 'sede-hcc' }, zones);
    expect(ref).toEqual({
      sedeId: 'sede-hcc',
      sedeNombre: 'Hospital de Clínicas Caracas',
      isLegacyOrUnassigned: false
    });
  });

  it('normaliza alias legacy (`zonaId`, `zoneId`, `clienteSedeId`) y sube por jerarquía de sub-áreas hasta la sede raíz', () => {
    const zones = [
      {
        id: 'sede-cmc',
        nombre: 'Centro Médico de Caracas',
        tipo: 'SEDE',
        parentId: null
      },
      {
        id: 'piso-2-cmc',
        nombre: 'Piso 2 Quirúrgico',
        tipo: 'PISO',
        parentId: 'sede-cmc'
      },
      {
        id: 'qx-01-cmc',
        nombre: 'Quirófano 1',
        tipo: 'AREA_CLINICA',
        parentId: 'piso-2-cmc'
      }
    ];

    expect(normalizeSedeReference({ zonaId: 'sede-cmc' }, zones)).toEqual({
      sedeId: 'sede-cmc',
      sedeNombre: 'Centro Médico de Caracas',
      isLegacyOrUnassigned: false
    });

    expect(
      normalizeSedeReference({ clienteSedeId: 'sede-cmc' }, zones)
    ).toEqual({
      sedeId: 'sede-cmc',
      sedeNombre: 'Centro Médico de Caracas',
      isLegacyOrUnassigned: false
    });

    // Un equipo vinculado al sub-nodo qx-01-cmc debe resolver a la sede raíz sede-cmc
    expect(normalizeSedeReference({ zoneId: 'qx-01-cmc' }, zones)).toEqual({
      sedeId: 'sede-cmc',
      sedeNombre: 'Centro Médico de Caracas',
      isLegacyOrUnassigned: false
    });
  });

  it('marca como `isLegacyOrUnassigned` registros vacíos, `sede-general`, `TODAS` o huérfanos', () => {
    const zones = [{ id: 'sede-1', nombre: 'Clínica Alfa', tipo: 'SEDE' }];

    expect(normalizeSedeReference({}, zones)).toEqual({
      sedeId: null,
      sedeNombre: 'Sin sede asignada',
      isLegacyOrUnassigned: true
    });

    expect(
      normalizeSedeReference({ sedeId: 'sede-general' }, zones)
    ).toEqual({
      sedeId: null,
      sedeNombre: 'Sin sede asignada',
      isLegacyOrUnassigned: true
    });

    expect(normalizeSedeReference({ sedeId: 'TODAS' }, zones)).toEqual({
      sedeId: null,
      sedeNombre: 'Sin sede asignada',
      isLegacyOrUnassigned: true
    });

    const orphan = normalizeSedeReference(
      { sedeId: 'sede-inexistente', sedeNombre: 'Sede Antigua' },
      zones
    );
    expect(orphan.sedeId).toBe('sede-inexistente');
    expect(orphan.sedeNombre).toBe('Sede Antigua');
    expect(orphan.isLegacyOrUnassigned).toBe(true);
  });

  it('extrae de forma segura áreas desde documentos mínimos o vacíos sin lanzar errores', () => {
    expect(extractAreasFromZone(null)).toEqual([]);
    expect(extractAreasFromZone({ id: 'sede-min', nombre: 'Sede Mínima' })).toEqual(
      []
    );
  });

  it('extrae y fusiona áreas embebidas (`areas`) y sub-nodos jerárquicos legacy de `zones`', () => {
    const rootZone = {
      id: 'sede-clinica-1',
      codigo: 'CLN-01',
      nombre: 'Clínica Metropolitana',
      tipo: 'SEDE',
      sectorCliente: 'Clínico / Hospitalario (NFPA 99)',
      areas: [
        {
          id: 'area-uci',
          codigo: 'UCI-1',
          nombre: 'UCI Adultos',
          pisoNivel: 'Piso 3',
          nfpaCategory: 'CAT_1',
          criticalSystems: {
            gasesMedicinales: true,
            hvacCritico: true,
            energiaRespaldo: true,
            presionDiferencial: 'POSITIVA'
          }
        }
      ]
    };

    const allZones = [
      rootZone,
      {
        id: 'child-piso-1',
        codigo: 'P1',
        nombre: 'Piso 1 Emergencia',
        tipo: 'PISO',
        parentId: 'sede-clinica-1',
        categoriaNFPA99: 'Cat. 2 - Cuidados Generales'
      },
      {
        id: 'child-qx-legacy',
        codigo: 'QX-LEG',
        nombre: 'Quirófano Legacy',
        tipo: 'AREA_CLINICA',
        parentId: 'child-piso-1',
        categoriaNFPA99: 'Cat. 1 - Cuidados Críticos',
        presionSala: 'Positiva (+2.5 Pa - Quirófanos / UCI)',
        gasesMedicinales: ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
      }
    ];

    const areas = extractAreasFromZone(rootZone, allZones);
    expect(areas).toHaveLength(3);

    const uci = areas.find((a) => a.id === 'area-uci');
    expect(uci?.sourceKind).toBe('EMBEDDED');
    expect(uci?.nfpaCategory).toBe('CAT_1');

    const legacyQx = areas.find((a) => a.id === 'child-qx-legacy');
    expect(legacyQx?.sourceKind).toBe('CHILD_DOC');
    expect(legacyQx?.pisoNivel).toBe('Piso 1 Emergencia');
    expect(legacyQx?.nfpaCategory).toBe('CAT_1');
    expect(legacyQx?.criticalSystems.gasesMedicinales).toBe(true);
    expect(legacyQx?.criticalSystems.presionDiferencial).toBe('POSITIVA');
  });

  it('genera IDs únicos con prefijo sin colisiones', () => {
    const idA = generateCmmsId('area');
    const idB = generateCmmsId('area');
    expect(idA.startsWith('area-')).toBe(true);
    expect(idA).not.toBe(idB);
  });
});
