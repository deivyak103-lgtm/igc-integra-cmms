import { describe, expect, it } from 'vitest';
import {
  buildWorkOrdersExportSheets,
  canUserDeleteWorkOrders,
  canUserExecuteWorkOrders,
  canUserManageWorkOrders,
  computeWorkOrdersKpis,
  enrichWorkOrdersWithContext,
  filterWorkOrders,
  generateNextWorkOrderFolio,
  getNextAllowedTransitions,
  groupWorkOrdersByKanbanColumn,
  normalizeWorkOrderPriority,
  normalizeWorkOrderStatus,
  normalizeWorkOrderType
} from './workOrdersViewModel';

const SAMPLE_ZONES = [
  {
    id: 'sede-hcc',
    codigo: 'HCC-01',
    nombre: 'Hospital de Clínicas Caracas',
    tipo: 'SEDE',
    parentId: null,
    areas: [
      { id: 'area-qx', codigo: 'QX-1', nombre: 'Quirófano 1', pisoNivel: 'P2' }
    ]
  },
  {
    id: 'sede-ind',
    codigo: 'IND-01',
    nombre: 'Planta Industrial Valencia',
    tipo: 'SEDE',
    parentId: null,
    areas: []
  }
];

const SAMPLE_EQUIPMENT = [
  {
    id: 'eq-chiller',
    codigo: 'CH-120',
    nombre: 'Chiller Quirúrgico Trane',
    marca: 'Trane',
    modelo: 'CGAM-120',
    serie: 'SN-TR-01',
    sedeId: 'sede-hcc',
    areaId: 'area-qx'
  },
  {
    id: 'eq-comp',
    codigo: 'CMP-55',
    nombre: 'Compresor Atlas Copco',
    sedeId: 'sede-ind',
    ubicacion: 'Nave B'
  }
];

const SAMPLE_DIRECTORY = [
  {
    uid: 'uid-tech-1',
    nombre: 'Carlos Méndez',
    especialidad: 'HVAC y Chillers',
    rol: 'TECNICO_CAMPO',
    aprobado: true,
    estado: 'ACTIVO'
  },
  {
    uid: 'uid-auditor',
    nombre: 'Auditor Externo',
    rol: 'AUDITOR_CLIENTE',
    aprobado: true,
    estado: 'ACTIVO'
  }
];

const SAMPLE_WORK_ORDERS = [
  {
    id: 'ot-1',
    folio: 'OT-00100',
    titulo: 'Alarma alta presión circuito 1',
    tipo: 'Correctivo Emergencia',
    prioridad: 'Crítica NFPA 99',
    estado: 'En revisión',
    equipoId: 'eq-chiller',
    tecnicoAsignadoUid: 'uid-tech-1',
    fechaCreacion: '2026-12-10',
    fechaProgramada: '2026-12-15', // Vencida respecto a 2026-12-25
    horasHombre: 3.5,
    recursosCampo: [
      {
        id: 'part-1',
        codigoKardex: 'KDX-FLT-01',
        nombre: 'Filtro secador 3/4',
        cantidad: 2,
        costoUnitarioUSD: 42.25,
        costoTotalUSD: 84.5
      }
    ]
  },
  {
    id: 'ot-2',
    folio: 'OT-00101',
    titulo: 'Mantenimiento preventivo mensual',
    tipo: 'Preventivo Programado',
    prioridad: 'Media',
    estado: 'En revisión',
    equipoId: 'eq-chiller',
    tecnicoAsignado: 'Carlos Méndez — HVAC y Chillers',
    fechaCreacion: '2026-12-24',
    fechaProgramada: '2026-12-28' // No vencida
  },
  {
    id: 'ot-3',
    folio: 'OT-00104',
    titulo: 'Cambio válvula alivio compresor',
    tipo: 'Correctivo Programado',
    prioridad: 'Alta',
    estado: 'En espera de material',
    equipoId: 'eq-comp',
    sedeId: 'sede-ind',
    fechaCreacion: '2026-12-20',
    fechaProgramada: '2026-12-22' // Vencida
  },
  {
    id: 'ot-4',
    folio: 'OT-00105',
    titulo: 'Certificación anual línea vacío',
    tipo: 'Calibración / Certificación NFPA 99',
    prioridad: 'Baja',
    estado: 'Terminada',
    sedeId: 'sede-hcc',
    fechaCreacion: '2026-12-01',
    fechaProgramada: '2026-12-05',
    fechaCierre: '2026-12-04'
  }
];

describe('workOrdersViewModel — Kanban, RBAC, Kardex y SLA', () => {
  it('normaliza los 4 estados reales de Firestore más canceladas y tipos/prioridades legacy', () => {
    expect(normalizeWorkOrderStatus('Por Hacer')).toBe('POR_HACER');
    expect(normalizeWorkOrderStatus('En revisión')).toBe('EN_PROCESO');
    expect(normalizeWorkOrderStatus('En espera de material')).toBe(
      'ESPERA_REPUESTO'
    );
    expect(normalizeWorkOrderStatus('Terminada')).toBe('TERMINADA');
    expect(normalizeWorkOrderStatus('Cancelada')).toBe('CANCELADA');

    expect(normalizeWorkOrderPriority('Crítica NFPA 99')).toBe('CRITICA');
    expect(normalizeWorkOrderPriority('Alta')).toBe('ALTA');
    expect(normalizeWorkOrderPriority('Media')).toBe('MEDIA');
    expect(normalizeWorkOrderPriority('Baja')).toBe('BAJA');

    expect(normalizeWorkOrderType('Correctivo Emergencia')).toBe('EMERGENCIA');
    expect(normalizeWorkOrderType('Preventivo Programado')).toBe('PREVENTIVO');
    expect(
      normalizeWorkOrderType('Calibración / Certificación NFPA 99')
    ).toBe('INSPECCION');
  });

  it('genera el siguiente folio correlativo `OT-00100` respetando el máximo existente', () => {
    expect(generateNextWorkOrderFolio([])).toBe('OT-00100');
    expect(generateNextWorkOrderFolio(SAMPLE_WORK_ORDERS)).toBe('OT-00106');
  });

  it('expone transiciones válidas para avanzar, pausar, cerrar y reabrir órdenes', () => {
    const fromOpen = getNextAllowedTransitions('POR_HACER');
    expect(fromOpen[0].targetStatus).toBe('EN_PROCESO');

    const fromClosed = getNextAllowedTransitions('TERMINADA');
    expect(fromClosed).toHaveLength(1);
    expect(fromClosed[0].targetStatus).toBe('EN_PROCESO');
  });

  it('separa permisos RBAC entre gerencia, técnicos de campo y auditores solo lectura', () => {
    const ceo = { rol: 'CEO', aprobado: true, estado: 'ACTIVO' };
    const coord = { rol: 'COORDINADOR_SEDE', aprobado: true, estado: 'ACTIVO' };
    const tech = { rol: 'TECNICO_CAMPO', aprobado: true, estado: 'ACTIVO' };
    const auditor = { rol: 'AUDITOR_CLIENTE', aprobado: true, estado: 'ACTIVO' };
    const finance = {
      rol: 'ADMINISTRACION_FINANZAS',
      aprobado: true,
      estado: 'ACTIVO'
    };

    expect(canUserManageWorkOrders(ceo)).toBe(true);
    expect(canUserExecuteWorkOrders(ceo)).toBe(true);
    expect(canUserDeleteWorkOrders(ceo)).toBe(true);

    expect(canUserManageWorkOrders(coord)).toBe(true);
    expect(canUserDeleteWorkOrders(coord)).toBe(true);

    expect(canUserManageWorkOrders(tech)).toBe(false);
    expect(canUserExecuteWorkOrders(tech)).toBe(true);
    expect(canUserDeleteWorkOrders(tech)).toBe(false);

    expect(canUserManageWorkOrders(auditor)).toBe(false);
    expect(canUserExecuteWorkOrders(auditor)).toBe(false);
    expect(canUserDeleteWorkOrders(auditor)).toBe(false);

    expect(canUserManageWorkOrders(finance)).toBe(false);
    expect(canUserExecuteWorkOrders(finance)).toBe(false);
  });

  it('enriquece OTs cruzando sede desde el equipo, área interna, técnico de directorio y repuestos en centavos', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );

    const ot1 = enriched.find((o) => o.id === 'ot-1');
    expect(ot1?.sedeId).toBe('sede-hcc');
    expect(ot1?.sedeNombre).toBe('Hospital de Clínicas Caracas');
    expect(ot1?.areaNombre).toBe('Quirófano 1');
    expect(ot1?.equipoCodigo).toBe('CH-120');
    expect(ot1?.assigneeName).toBe('Carlos Méndez');
    expect(ot1?.partsCount).toBe(1);
    expect(ot1?.partsTotalCostUsd).toBe(84.5);
  });

  it('detecta OTs vencidas (`isOverdue`) respecto a `referenceTodayISO` solo cuando siguen abiertas', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );

    const ot1 = enriched.find((o) => o.id === 'ot-1');
    const ot2 = enriched.find((o) => o.id === 'ot-2');
    const ot4Closed = enriched.find((o) => o.id === 'ot-4');

    expect(ot1?.isOverdue).toBe(true);
    expect(ot2?.isOverdue).toBe(false);
    expect(ot4Closed?.isOverdue).toBe(false); // Terminada nunca figura vencida
    expect(ot1?.ageDays).toBe(15);
  });

  it('filtra por `activeSedeId` global, búsqueda libre por folio/tag y toggle `onlyOverdue`', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );

    const onlyHcc = filterWorkOrders(enriched, { activeSedeId: 'sede-hcc' });
    expect(onlyHcc).toHaveLength(3);

    const onlyInd = filterWorkOrders(enriched, { activeSedeId: 'sede-ind' });
    expect(onlyInd).toHaveLength(1);
    expect(onlyInd[0].folio).toBe('OT-00104');

    const overdueOnly = filterWorkOrders(enriched, { onlyOverdue: true });
    expect(overdueOnly.map((o) => o.folio)).toEqual(['OT-00100', 'OT-00104']);

    const byEquipmentTag = filterWorkOrders(enriched, { search: 'cmp-55' });
    expect(byEquipmentTag).toHaveLength(1);
    expect(byEquipmentTag[0].id).toBe('ot-3');
  });

  it('agrupa el tablero Kanban ordenando cada columna por prioridad crítica primero', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );
    const kanban = groupWorkOrdersByKanbanColumn(enriched);

    expect(kanban.EN_PROCESO).toHaveLength(2);
    // OT-00100 es CRITICA (rank 1) y OT-00101 es MEDIA (rank 3)
    expect(kanban.EN_PROCESO[0].folio).toBe('OT-00100');
    expect(kanban.EN_PROCESO[1].folio).toBe('OT-00101');
    expect(kanban.ESPERA_REPUESTO).toHaveLength(1);
    expect(kanban.TERMINADA).toHaveLength(1);
  });

  it('calcula los KPIs de OTs abiertas, críticas, vencidas, tasa de cierre y repuestos imputados', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );
    const kpis = computeWorkOrdersKpis(enriched);

    expect(kpis).toEqual({
      totalOts: 4,
      openCount: 3,
      inProgressCount: 2,
      criticalOpenCount: 1,
      overdueCount: 2,
      completedCount: 1,
      completionRatePct: 25,
      totalPartsConsumed: 1
    });
  });

  it('construye las 2 hojas Excel (`Órdenes de Trabajo` y `Repuestos Consumidos`) sin errores', () => {
    const enriched = enrichWorkOrdersWithContext(
      SAMPLE_WORK_ORDERS,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      SAMPLE_DIRECTORY,
      '2026-12-25'
    );
    const sheets = buildWorkOrdersExportSheets(enriched);

    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Órdenes de Trabajo');
    expect(sheets[0].rows).toHaveLength(4);
    expect(sheets[1].name).toBe('Repuestos Consumidos');
    expect(sheets[1].rows).toHaveLength(1);
    expect(sheets[1].rows[0].codigoKardex).toBe('KDX-FLT-01');
  });
});
