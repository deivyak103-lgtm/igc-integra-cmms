import { describe, expect, it } from 'vitest';
import {
  buildEquipmentExportSheets,
  buildEquipmentQrPayload,
  canUserManageEquipment,
  canUserRecordReadings,
  computeEquipmentKpis,
  enrichEquipmentWithContext,
  filterEquipment,
  normalizeEquipmentCriticality,
  normalizeEquipmentStatus
} from './equipmentViewModel';

const SAMPLE_ZONES = [
  {
    id: 'sede-hcc',
    codigo: 'HCC-01',
    nombre: 'Hospital de Clínicas Caracas',
    tipo: 'SEDE',
    parentId: null,
    areas: [
      {
        id: 'area-qx-01',
        codigo: 'HCC-QX01',
        nombre: 'Quirófano Central',
        pisoNivel: 'Piso 2',
        nfpaCategory: 'CAT_1'
      }
    ]
  },
  {
    id: 'sede-ind-1',
    codigo: 'IND-01',
    nombre: 'Planta Industrial Valencia',
    tipo: 'SEDE',
    parentId: null,
    areas: [
      {
        id: 'area-comp-1',
        codigo: 'IND-COMP',
        nombre: 'Sala de Compresores',
        pisoNivel: 'Nave A',
        nfpaCategory: 'NO_APLICA'
      }
    ]
  }
];

const SAMPLE_EQUIPMENT = [
  {
    id: 'eq-chiller-1',
    codigo: 'CH-120-A',
    nombre: 'Chiller Quirúrgico Trane 120 TR',
    marca: 'Trane',
    modelo: 'CGAM-120',
    serie: 'SN-TRN-998877',
    clasificacion1: 'Climatización y Agua Helada (HVAC)',
    clasificacion2: 'Enfriadores de Líquido (Chillers)',
    sedeId: 'sede-hcc',
    ubicacionId: 'area-qx-01',
    estado: 'En Servicio',
    criticidad: 'Crítico NFPA 99 Cat 1',
    lecturas: [
      {
        id: 'l-old',
        fecha: '2026-12-01',
        parametro: 'Horómetro',
        valor: 1420,
        unidad: 'Horas'
      },
      {
        id: 'l-new',
        fecha: '2026-12-15',
        parametro: 'Horómetro',
        valor: 1510,
        unidad: 'Horas',
        estadoObservado: 'NORMAL',
        tecnicoNombre: 'Ing. Campo'
      }
    ]
  },
  {
    id: 'eq-vac-2',
    codigo: 'VAC-002',
    nombre: 'Bomba de Vacío Medicinal Duplex',
    marca: 'BeaconMedaes',
    modelo: 'LVCS-10',
    serie: 'SN-BM-4422',
    clasificacion1: 'Gases Medicinales y Vacío Clínico (NFPA 99)',
    sedeId: 'sede-hcc',
    ubicacion: 'Sótano Técnico',
    estado: 'En Falla',
    criticidad: 'Prioritario',
    lecturas: []
  },
  {
    id: 'eq-comp-3',
    codigo: 'CMP-IND-03',
    nombre: 'Compresor Tornillo Industrial 75 HP',
    marca: 'Atlas Copco',
    modelo: 'GA-55',
    serie: 'SN-AC-77001',
    clasificacion1: 'Sistemas Hidroneumáticos y Bombeo',
    zonaId: 'sede-ind-1',
    ubicacionId: 'area-comp-1',
    estado: 'En Mantenimiento',
    criticidad: 'Estándar Cat 2',
    lecturas: [
      {
        fecha: '2026-12-10',
        parametro: 'Presión descarga',
        valor: 115,
        unidad: 'PSI'
      }
    ]
  }
];

const SAMPLE_OTS = [
  {
    id: 'ot-101',
    folio: 'OT-00101',
    titulo: 'Revisión presión succión bomba 2',
    equipoId: 'eq-vac-2',
    estado: 'Por Hacer',
    fechaProgramada: '2026-12-16'
  },
  {
    id: 'ot-102',
    folio: 'OT-00102',
    titulo: 'Limpieza condensador concluida',
    equipoId: 'eq-chiller-1',
    estado: 'Cerrada',
    fechaProgramada: '2026-11-20'
  }
];

const SAMPLE_PREVENTIVES = [
  {
    id: 'mp-1',
    codigo: 'MP-CH01',
    nombre: 'Preventivo Trimestral Chiller',
    frecuencia: 'Cada 3 Meses',
    equiposLigadosIds: ['eq-chiller-1']
  }
];

describe('equipmentViewModel — Parque Tecnológico, RBAC de lecturas y QR', () => {
  it('normaliza estados operativos desde strings legacy y valores canónicos', () => {
    expect(normalizeEquipmentStatus('En Servicio')).toBe('OPERATIVO');
    expect(normalizeEquipmentStatus('OPERATIVO')).toBe('OPERATIVO');
    expect(normalizeEquipmentStatus('En Falla')).toBe('CON_FALLA');
    expect(normalizeEquipmentStatus('En Mantenimiento')).toBe('EN_MANTENIMIENTO');
    expect(normalizeEquipmentStatus('Fuera de Servicio')).toBe(
      'FUERA_DE_SERVICIO'
    );
    expect(normalizeEquipmentStatus('De Baja')).toBe('BAJA');
  });

  it('normaliza niveles de criticidad desde NFPA 99 legacy y etiquetas estándar', () => {
    expect(normalizeEquipmentCriticality('Crítico NFPA 99 Cat 1')).toBe(
      'CRITICO'
    );
    expect(normalizeEquipmentCriticality('Prioritario')).toBe('ALTO');
    expect(normalizeEquipmentCriticality('Estándar Cat 2')).toBe('MEDIO');
    expect(normalizeEquipmentCriticality('Apoyo General Cat 3/4')).toBe('BAJO');
  });

  it('separa permisos RBAC: TECNICO_CAMPO registra lecturas sin gestionar fichas y AUDITOR_CLIENTE no puede ninguna', () => {
    const ceo = { rol: 'CEO', aprobado: true, estado: 'ACTIVO' };
    const coord = { rol: 'COORDINADOR_SEDE', aprobado: true, estado: 'ACTIVO' };
    const tech = { rol: 'TECNICO_CAMPO', aprobado: true, estado: 'ACTIVO' };
    const specialist = { rol: 'ESPECIALISTA', aprobado: true, estado: 'ACTIVO' };
    const auditor = { rol: 'AUDITOR_CLIENTE', aprobado: true, estado: 'ACTIVO' };
    const suspended = { rol: 'CEO', aprobado: true, estado: 'SUSPENDIDO' };

    expect(canUserManageEquipment(ceo)).toBe(true);
    expect(canUserRecordReadings(ceo)).toBe(true);

    expect(canUserManageEquipment(coord)).toBe(true);
    expect(canUserRecordReadings(coord)).toBe(true);

    expect(canUserManageEquipment(tech)).toBe(false);
    expect(canUserRecordReadings(tech)).toBe(true);

    expect(canUserManageEquipment(specialist)).toBe(false);
    expect(canUserRecordReadings(specialist)).toBe(true);

    expect(canUserManageEquipment(auditor)).toBe(false);
    expect(canUserRecordReadings(auditor)).toBe(false);

    expect(canUserManageEquipment(suspended)).toBe(false);
    expect(canUserRecordReadings(suspended)).toBe(false);
  });

  it('enriquece activos con sede, área interna, OTs abiertas, preventivos y última lectura más reciente', () => {
    const enriched = enrichEquipmentWithContext(
      SAMPLE_EQUIPMENT,
      SAMPLE_ZONES,
      SAMPLE_OTS,
      SAMPLE_PREVENTIVES
    );

    expect(enriched).toHaveLength(3);

    const chiller = enriched.find((e) => e.id === 'eq-chiller-1');
    expect(chiller?.sedeNombre).toBe('Hospital de Clínicas Caracas');
    expect(chiller?.areaNombre).toBe('Quirófano Central (Piso 2)');
    expect(chiller?.readingsCount).toBe(2);
    expect(chiller?.lastReading?.valor).toBe(1510);
    expect(chiller?.lastReading?.fecha).toBe('2026-12-15');
    expect(chiller?.openWorkOrdersCount).toBe(0); // ot-102 está Cerrada
    expect(chiller?.totalWorkOrdersCount).toBe(1);
    expect(chiller?.activePreventiveCount).toBe(1);

    const vacuum = enriched.find((e) => e.id === 'eq-vac-2');
    expect(vacuum?.openWorkOrdersCount).toBe(1);
    expect(vacuum?.statusKey).toBe('CON_FALLA');
  });

  it('filtra automáticamente por la sede activa global cuando `activeSedeId` es distinto de `TODAS`', () => {
    const enriched = enrichEquipmentWithContext(SAMPLE_EQUIPMENT, SAMPLE_ZONES);

    const allSedes = filterEquipment(enriched, { activeSedeId: 'TODAS' });
    expect(allSedes).toHaveLength(3);

    const onlyHcc = filterEquipment(enriched, { activeSedeId: 'sede-hcc' });
    expect(onlyHcc).toHaveLength(2);
    expect(onlyHcc.every((e) => e.sedeId === 'sede-hcc')).toBe(true);

    const onlyInd = filterEquipment(enriched, { activeSedeId: 'sede-ind-1' });
    expect(onlyInd).toHaveLength(1);
    expect(onlyInd[0].id).toBe('eq-comp-3');
  });

  it('filtra por número de serie (S/N), tag, estado operativo y criticidad', () => {
    const enriched = enrichEquipmentWithContext(SAMPLE_EQUIPMENT, SAMPLE_ZONES);

    const bySerial = filterEquipment(enriched, { search: 'SN-AC-77001' });
    expect(bySerial).toHaveLength(1);
    expect(bySerial[0].codigo).toBe('CMP-IND-03');

    const byTag = filterEquipment(enriched, { search: 'vac-002' });
    expect(byTag).toHaveLength(1);
    expect(byTag[0].id).toBe('eq-vac-2');

    const faultOnly = filterEquipment(enriched, { status: 'CON_FALLA' });
    expect(faultOnly).toHaveLength(1);
    expect(faultOnly[0].id).toBe('eq-vac-2');

    const criticalOnly = filterEquipment(enriched, { criticality: 'CRITICO' });
    expect(criticalOnly).toHaveLength(1);
    expect(criticalOnly[0].id).toBe('eq-chiller-1');
  });

  it('calcula los KPIs operativos de disponibilidad, críticos/falla, OTs abiertas y lecturas', () => {
    const enriched = enrichEquipmentWithContext(
      SAMPLE_EQUIPMENT,
      SAMPLE_ZONES,
      SAMPLE_OTS
    );
    const kpis = computeEquipmentKpis(enriched);

    expect(kpis).toEqual({
      totalEquipment: 3,
      operationalCount: 1,
      operationalPct: 33.3,
      criticalOrFaultCount: 2, // eq-chiller-1 (CRITICO) + eq-vac-2 (CON_FALLA)
      withOpenOtsCount: 1,
      totalReadingsCount: 3
    });
  });

  it('genera el payload QR oficial compatible con `MobileFieldApp` sin hardcodear `localhost`', () => {
    const enriched = enrichEquipmentWithContext(SAMPLE_EQUIPMENT, SAMPLE_ZONES);
    const chiller = enriched[0];

    const defaultUrl = buildEquipmentQrPayload(chiller, 'http://localhost:5173');
    expect(defaultUrl).toBe(
      'https://app.igcintegra.com/?modo=movil&qr=CH-120-A&equipoId=eq-chiller-1&sede=sede-hcc'
    );
    expect(defaultUrl.includes('localhost')).toBe(false);

    const customDomainUrl = buildEquipmentQrPayload(
      chiller,
      'https://appmovil.igcintegra.com/'
    );
    expect(customDomainUrl).toBe(
      'https://appmovil.igcintegra.com/?modo=movil&qr=CH-120-A&equipoId=eq-chiller-1&sede=sede-hcc'
    );
  });

  it('construye las 2 hojas Excel (`Parque Tecnológico` e `Historial de Lecturas`) listas para `exportSheetsToExcel`', () => {
    const enriched = enrichEquipmentWithContext(
      SAMPLE_EQUIPMENT,
      SAMPLE_ZONES,
      SAMPLE_OTS,
      SAMPLE_PREVENTIVES
    );
    const sheets = buildEquipmentExportSheets(
      enriched,
      'https://app.igcintegra.com'
    );

    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Parque Tecnológico');
    expect(sheets[0].rows).toHaveLength(3);
    expect(sheets[1].name).toBe('Historial de Lecturas');
    expect(sheets[1].rows).toHaveLength(3);
    expect(sheets[1].rows[0].valor).toBe(1510);
  });
});
