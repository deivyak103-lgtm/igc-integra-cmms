import { describe, expect, it } from 'vitest';
import {
  buildPreventiveExportSheets,
  calculateNextDueDateISO,
  canUserManagePreventive,
  canUserTriggerPreventiveOt,
  classifyPreventiveStatus,
  computeReliabilityMetrics,
  deduplicatePreventiveSpecialties,
  DEFAULT_PREVENTIVE_SPECIALTIES,
  enrichPreventivePlans,
  filterPreventivePlans,
  formatChecklistItemSchedule,
  formatChecklistTaskForWorkOrderActivity,
  generateNextPreventiveOtFolio,
  generateNextPreventivePlanCode,
  getPreventiveSpecialtyComparisonKey,
  normalizeChecklistItem,
  resolvePreventiveSpecialtySelection,
  type RawPreventivePlanDocument
} from './preventiveViewModel';

const SAMPLE_ZONES = [
  {
    id: 'zone_clinica_norte',
    cliente: 'Centro Médico Norte',
    sede: 'Sede Hospitalaria Norte',
    areas: [{ id: 'area_uci_1', nombre: 'UCI Adultos Piso 2' }]
  },
  {
    id: 'zone_planta_sur',
    cliente: 'Industrias Sur',
    sede: 'Planta Industrial Sur',
    areas: [{ id: 'area_calderas', nombre: 'Sala de Calderas' }]
  }
];

const SAMPLE_EQUIPMENT = [
  {
    id: 'eq_chiller_01',
    codigo: 'HVAC-CH-01',
    nombre: 'Chiller Centrifugo 150 TR',
    sedeId: 'zone_clinica_norte',
    areaNombre: 'Azotea Técnica',
    lecturas: [{ parametro: 'Horómetro', valor: 1520, unidad: 'Horas' }]
  }
];

const SAMPLE_DIRECTORY = [
  {
    uid: 'uid_ing_1',
    nombre: 'Carlos Mendoza',
    cargo: 'Ingeniero Confiabilidad',
    especialidad: 'HVAC',
    rol: 'ESPECIALISTA',
    sedeAsignada: 'TODAS',
    aprobado: true,
    estado: 'ACTIVO'
  }
];

describe('preventiveViewModel', () => {
  it('calcula próximas fechas deterministas en días, semanas, meses (fin de mes y bisiestos), años y horas', () => {
    expect(calculateNextDueDateISO('2026-03-10', 15, 'DIAS')).toBe('2026-03-25');
    expect(calculateNextDueDateISO('2026-03-10', 2, 'Semanas')).toBe('2026-03-24');
    // Clamping de fin de mes en año no bisiesto (31 Ene -> 28 Feb)
    expect(calculateNextDueDateISO('2026-01-31', 1, 'MESES')).toBe('2026-02-28');
    // Clamping de fin de mes en año bisiesto (31 Ene 2028 -> 29 Feb 2028)
    expect(calculateNextDueDateISO('2028-01-31', 1, 'Meses')).toBe('2028-02-29');
    // Clamping anual desde 29 Feb bisiesto hacia año regular
    expect(calculateNextDueDateISO('2028-02-29', 1, 'Años')).toBe('2029-02-28');
    // Planes solo por horómetro no generan fecha calendario automática
    expect(calculateNextDueDateISO('2026-05-01', 250, 'Horas de uso')).toBe('');
  });

  it('clasifica VENCIDO, PROXIMO_7D (incluyendo hoy = 0 días), PROXIMO_30D, AL_DIA y PAUSADO', () => {
    const refDate = '2026-06-15';
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-06-14' }, refDate)).toBe(
      'VENCIDO'
    );
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-06-15' }, refDate)).toBe(
      'PROXIMO_7D'
    );
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-06-22' }, refDate)).toBe(
      'PROXIMO_7D'
    );
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-06-23' }, refDate)).toBe(
      'PROXIMO_30D'
    );
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-07-15' }, refDate)).toBe(
      'PROXIMO_30D'
    );
    expect(classifyPreventiveStatus({ activo: true, proximaFecha: '2026-07-16' }, refDate)).toBe(
      'AL_DIA'
    );
    expect(classifyPreventiveStatus({ activo: false, proximaFecha: '2026-06-01' }, refDate)).toBe(
      'PAUSADO'
    );
  });

  it('evalúa planes por horómetro como SIN_FECHA bajo la meta y VENCIDO cuando alcanza o supera la meta', () => {
    expect(
      classifyPreventiveStatus(
        {
          activo: true,
          frecuenciaUnidad: 'HORAS',
          horometroActual: 420,
          proximoHorometro: 500
        },
        '2026-06-15'
      )
    ).toBe('SIN_FECHA');

    expect(
      classifyPreventiveStatus(
        {
          activo: true,
          frecuenciaUnidad: 'HORAS',
          currentEquipmentHours: 1520,
          proximoHorometro: 1500
        },
        '2026-06-15'
      )
    ).toBe('VENCIDO');
  });

  it('detecta hasActiveOpenOt para evitar duplicar OTs abiertas del mismo plan e ignora OTs terminadas', () => {
    const plans: RawPreventivePlanDocument[] = [
      {
        id: 'mp_1',
        codigo: 'MP-IGC-001',
        nombre: 'MP Trimestral Chiller',
        equiposLigadosIds: ['eq_chiller_01'],
        frecuenciaCantidad: 3,
        frecuenciaUnidad: 'Meses',
        proximaFecha: '2026-06-20',
        actividadesChecklist: ['Limpieza de condensador', 'Medición de sobrecalentamiento']
      },
      {
        id: 'mp_2',
        codigo: 'MP-IGC-002',
        nombre: 'Inspección Mensual UCI',
        sedeId: 'zone_clinica_norte',
        areaNombre: 'UCI Adultos Piso 2',
        frecuenciaCantidad: 1,
        frecuenciaUnidad: 'Meses',
        proximaFecha: '2026-06-25'
      }
    ];

    const workOrders = [
      {
        id: 'wo_open_1',
        folio: 'OT-00105',
        planPreventivoId: 'mp_1',
        estado: 'Por Hacer',
        titulo: '[MP-IGC-001] MP Trimestral Chiller'
      },
      {
        id: 'wo_closed_2',
        folio: 'OT-00102',
        planPreventivoId: 'mp_2',
        estado: 'Terminada',
        titulo: '[MP-IGC-002] Inspección Mensual UCI'
      }
    ];

    const enriched = enrichPreventivePlans(
      plans,
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      workOrders,
      SAMPLE_DIRECTORY,
      '2026-06-15'
    );

    const plan1 = enriched.find((p) => p.id === 'mp_1')!;
    const plan2 = enriched.find((p) => p.id === 'mp_2')!;

    expect(plan1.hasActiveOpenOt).toBe(true);
    expect(plan1.latestOpenOtFolio).toBe('OT-00105');
    expect(plan2.hasActiveOpenOt).toBe(false);
    expect(plan2.linkedWorkOrders).toHaveLength(1);
  });

  it('soporta planes independientes por sede/área sin equipo vinculado (isStandalone = true)', () => {
    const standalonePlan: RawPreventivePlanDocument = {
      id: 'mp_sede_01',
      codigo: 'MP-IGC-010',
      nombre: 'Ronda de Gases Medicinales y Manifolds',
      zonasLigadasIds: ['area_uci_1'],
      frecuenciaCantidad: 1,
      frecuenciaUnidad: 'Semanas',
      proximaFecha: '2026-06-18',
      tecnicoAsignadoUid: 'uid_ing_1'
    };

    const [enriched] = enrichPreventivePlans(
      [standalonePlan],
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      [],
      SAMPLE_DIRECTORY,
      '2026-06-15'
    );

    expect(enriched.isStandalone).toBe(true);
    expect(enriched.sedeId).toBe('zone_clinica_norte');
    expect(enriched.sedeNombre).toContain('Sede Hospitalaria Norte');
    expect(enriched.areaNombre).toBe('UCI Adultos Piso 2');
    expect(enriched.assigneeName).toBe('Carlos Mendoza');
  });

  it('aplica segregación RBAC estricta para gestión de planes y disparo de OTs preventivas', () => {
    const ceo = { uid: 'u1', rol: 'CEO', aprobado: true, estado: 'ACTIVO' };
    const coord = { uid: 'u2', rol: 'COORDINADOR_SEDE', aprobado: true, estado: 'ACTIVO' };
    const tech = { uid: 'u3', rol: 'TECNICO_CAMPO', aprobado: true, estado: 'ACTIVO' };
    const auditor = { uid: 'u4', rol: 'AUDITOR_CLIENTE', aprobado: true, estado: 'ACTIVO' };
    const finanzas = { uid: 'u5', rol: 'CONTADORA_SENIAT', aprobado: true, estado: 'ACTIVO' };
    const suspendido = { uid: 'u6', rol: 'CEO', aprobado: true, estado: 'SUSPENDIDO' };

    expect(canUserManagePreventive(ceo)).toBe(true);
    expect(canUserManagePreventive(coord)).toBe(true);
    expect(canUserManagePreventive(tech)).toBe(false);
    expect(canUserManagePreventive(auditor)).toBe(false);
    expect(canUserManagePreventive(suspendido)).toBe(false);

    expect(canUserTriggerPreventiveOt(coord)).toBe(true);
    expect(canUserTriggerPreventiveOt(tech)).toBe(true);
    expect(canUserTriggerPreventiveOt(auditor)).toBe(false);
    expect(canUserTriggerPreventiveOt(finanzas)).toBe(false);
  });

  it('filtra planes por sede activa, estado de urgencia, alcance (Equipo vs Independiente) y búsqueda', () => {
    const enriched = enrichPreventivePlans(
      [
        {
          id: 'mp_norte_eq',
          codigo: 'MP-IGC-001',
          nombre: 'MP Chiller Norte',
          equipoId: 'eq_chiller_01',
          frecuenciaCantidad: 1,
          frecuenciaUnidad: 'Meses',
          proximaFecha: '2026-06-10'
        },
        {
          id: 'mp_norte_sede',
          codigo: 'MP-IGC-002',
          nombre: 'Inspección Tableros Norte',
          sedeId: 'zone_clinica_norte',
          areaNombre: 'Subestación',
          frecuenciaCantidad: 1,
          frecuenciaUnidad: 'Meses',
          proximaFecha: '2026-06-20'
        },
        {
          id: 'mp_sur_sede',
          codigo: 'MP-IGC-003',
          nombre: 'Purga Caldera Sur',
          sedeId: 'zone_planta_sur',
          areaNombre: 'Sala de Calderas',
          frecuenciaCantidad: 7,
          frecuenciaUnidad: 'Días',
          proximaFecha: '2026-06-10'
        }
      ],
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      [],
      [],
      '2026-06-15'
    );

    expect(filterPreventivePlans(enriched, { activeSedeId: 'zone_clinica_norte' })).toHaveLength(2);
    expect(
      filterPreventivePlans(enriched, {
        activeSedeId: 'zone_clinica_norte',
        scope: 'INDEPENDIENTE'
      })
    ).toHaveLength(1);
    expect(filterPreventivePlans(enriched, { urgency: 'VENCIDO' })).toHaveLength(2);
    expect(filterPreventivePlans(enriched, { search: 'chiller' })).toHaveLength(1);
  });

  it('calcula métricas de confiabilidad: cumplimiento de cronograma y proporción Preventivo vs. Correctivo', () => {
    const enriched = enrichPreventivePlans(
      [
        { id: 'p1', codigo: 'MP-001', nombre: 'Plan 1', sedeId: 'zone_clinica_norte', proximaFecha: '2026-06-10', activo: true },
        { id: 'p2', codigo: 'MP-002', nombre: 'Plan 2', sedeId: 'zone_clinica_norte', proximaFecha: '2026-06-18', activo: true },
        { id: 'p3', codigo: 'MP-003', nombre: 'Plan 3', sedeId: 'zone_clinica_norte', proximaFecha: '2026-07-05', activo: true },
        { id: 'p4', codigo: 'MP-004', nombre: 'Plan 4', sedeId: 'zone_clinica_norte', proximaFecha: '2026-08-20', activo: true },
        { id: 'p5', codigo: 'MP-005', nombre: 'Plan Pausado', sedeId: 'zone_clinica_norte', proximaFecha: '2026-05-01', activo: false }
      ],
      SAMPLE_ZONES,
      [],
      [],
      [],
      '2026-06-15'
    );

    const workOrders = [
      { id: 'w1', tipo: 'Preventivo Programado', sedeId: 'zone_clinica_norte', estado: 'Terminada' },
      { id: 'w2', planPreventivoId: 'p2', tipo: 'Mantenimiento', sedeId: 'zone_clinica_norte', estado: 'Por Hacer' },
      { id: 'w3', tipo: 'Correctivo de Emergencia', sedeId: 'zone_clinica_norte', estado: 'En Progreso' },
      { id: 'w4', tipo: 'Correctivo', sedeId: 'zone_planta_sur', estado: 'Por Hacer' },
      { id: 'w5', tipo: 'Correctivo', sedeId: 'zone_clinica_norte', estado: 'Cancelada' }
    ];

    const metrics = computeReliabilityMetrics(enriched, workOrders, 'zone_clinica_norte');

    // 4 planes activos, 1 vencido -> (4 - 1)/4 = 75% cumplimiento
    expect(metrics.activePlansCount).toBe(4);
    expect(metrics.pausedPlansCount).toBe(1);
    expect(metrics.overdueCount).toBe(1);
    expect(metrics.scheduleCompliancePct).toBe(75);

    // En sede Norte (excluyendo cancelada w5 y sede Sur w4): 2 preventivas + 1 correctiva = 66.7%
    expect(metrics.preventiveOtsCount).toBe(2);
    expect(metrics.correctiveOtsCount).toBe(1);
    expect(metrics.preventiveRatioPct).toBe(66.7);
  });

  it('genera códigos correlativos de planes MP y folios secuenciales OT-00100+ compatibles', () => {
    expect(generateNextPreventivePlanCode([])).toBe('MP-IGC-001');
    expect(
      generateNextPreventivePlanCode([{ codigo: 'MP-IGC-004' }, { codigo: 'MP-012' }])
    ).toBe('MP-IGC-013');

    expect(generateNextPreventiveOtFolio([])).toBe('OT-00100');
    expect(
      generateNextPreventiveOtFolio([{ folio: 'OT-00108' }, { folio: 'OT-00095' }])
    ).toBe('OT-00109');
  });

  it('construye las 2 hojas estructuradas para exportación Excel (Planes Preventivos y Checklist)', () => {
    const enriched = enrichPreventivePlans(
      [
        {
          id: 'mp_exp_1',
          codigo: 'MP-IGC-001',
          nombre: 'MP Anual Chiller',
          equipoId: 'eq_chiller_01',
          frecuenciaCantidad: 1,
          frecuenciaUnidad: 'Años',
          proximaFecha: '2026-12-01',
          actividadesChecklist: ['Prueba de aislamiento', 'Cambio de filtro secador']
        }
      ],
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      [],
      SAMPLE_DIRECTORY,
      '2026-06-15'
    );

    const sheets = buildPreventiveExportSheets(enriched);
    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Planes Preventivos');
    expect(sheets[0].rows).toHaveLength(1);
    expect(sheets[1].name).toBe('Checklist de Tareas');
    expect(sheets[1].rows).toHaveLength(2);
  });

  it('normaliza checklists híbridos (strings legacy y objetos) e historial de ejecuciones ordenado', () => {
    const [enriched] = enrichPreventivePlans(
      [
        {
          id: 'mp_hybrid_1',
          codigo: 'MP-IGC-020',
          nombre: 'Plan Híbrido',
          sedeId: 'zone_clinica_norte',
          proximaFecha: '2026-07-10',
          actividadesChecklist: [
            'Inspección visual de sellos',
            { id: 't_custom', descripcion: 'Calibración de sensor diferencial', obligatoria: false }
          ],
          historialEjecuciones: [
            { id: 'h1', fecha: '2026-01-10', responsable: 'Ing. A', observaciones: 'Ciclo Q1' },
            { id: 'h2', fecha: '2026-04-10', responsable: 'Ing. B', observaciones: 'Ciclo Q2' }
          ]
        }
      ],
      SAMPLE_ZONES,
      [],
      [],
      [],
      '2026-06-15'
    );

    expect(enriched.checklistTasks).toHaveLength(2);
    expect(enriched.checklistTasks[0].descripcion).toBe('Inspección visual de sellos');
    expect(enriched.checklistTasks[0].obligatoria).toBe(true);
    expect(enriched.checklistTasks[1].id).toBe('t_custom');
    expect(enriched.checklistTasks[1].obligatoria).toBe(false);
    expect(enriched.executionHistory[0].fecha).toBe('2026-04-10');
  });

  it('resuelve sedeId y sedeNombre automáticamente desde el activo cuando el plan solo guarda equiposLigadosIds', () => {
    const [enriched] = enrichPreventivePlans(
      [
        {
          id: 'mp_legacy_link',
          codigo: 'MP-IGC-025',
          nombre: 'MP Compresor por array legacy',
          equiposLigadosIds: ['eq_chiller_01'],
          proximaFecha: '2026-06-30'
        }
      ],
      SAMPLE_ZONES,
      SAMPLE_EQUIPMENT,
      [],
      [],
      '2026-06-15'
    );

    expect(enriched.isStandalone).toBe(false);
    expect(enriched.sedeId).toBe('zone_clinica_norte');
    expect(enriched.equipoCodigo).toBe('HVAC-CH-01');
    expect(enriched.areaNombre).toBe('Azotea Técnica');
  });

  it('retorna cumplimiento 100% y proporción preventiva 0% de forma segura cuando no existen planes ni OTs', () => {
    const emptyMetrics = computeReliabilityMetrics([], [], 'TODAS');
    expect(emptyMetrics.totalPlans).toBe(0);
    expect(emptyMetrics.scheduleCompliancePct).toBe(100);
    expect(emptyMetrics.preventiveRatioPct).toBe(0);
  });

  it('depura y deduplica especialidades con/sin etiqueta normativa (ej. ISO 7396) preservando especialidades libres', () => {
    const defaultKeys = DEFAULT_PREVENTIVE_SPECIALTIES.map((sp) =>
      getPreventiveSpecialtyComparisonKey(sp)
    );
    expect(new Set(defaultKeys).size).toBe(DEFAULT_PREVENTIVE_SPECIALTIES.length);

    const mergedForward = deduplicatePreventiveSpecialties(
      ['Gases Medicinales y Vacío Clínico (ISO 7396)', 'Electromedicina y Soporte de Vida'],
      [
        'Gases Medicinales y Vacío Clínico',
        '  electromedicina   y soporte de vida ',
        'Criogenia y Banco de Sangre',
        'Calibración Biomédica (Turno A)',
        'Calibración Biomédica (Turno B)'
      ]
    );

    expect(mergedForward).toEqual([
      'Gases Medicinales y Vacío Clínico (ISO 7396)',
      'Electromedicina y Soporte de Vida',
      'Criogenia y Banco de Sangre',
      'Calibración Biomédica (Turno A)',
      'Calibración Biomédica (Turno B)'
    ]);

    const mergedReverse = deduplicatePreventiveSpecialties(
      ['Gases Medicinales y Vacío Clínico'],
      ['Gases Medicinales y Vacío Clínico (ISO 7396)']
    );
    expect(mergedReverse).toEqual(['Gases Medicinales y Vacío Clínico (ISO 7396)']);

    expect(
      resolvePreventiveSpecialtySelection('Gases Medicinales y Vacío Clínico', mergedForward)
    ).toBe('Gases Medicinales y Vacío Clínico (ISO 7396)');
    expect(
      resolvePreventiveSpecialtySelection('Robótica Quirúrgica', mergedForward)
    ).toBe('Robótica Quirúrgica');
  });

  it('normaliza y formatea tareas de checklist para modos PLAN, FECHA_FIJA, FRECUENCIA y strings legacy', () => {
    const legacyStringTask = normalizeChecklistItem('  Limpieza de serpentín  ', 0)!;
    expect(legacyStringTask).toMatchObject({
      id: 'chk_1',
      texto: 'Limpieza de serpentín',
      descripcion: 'Limpieza de serpentín',
      obligatoria: true,
      scheduleMode: 'PLAN'
    });
    expect(formatChecklistItemSchedule(legacyStringTask)).toBe('Según plan');
    expect(formatChecklistItemSchedule('Tarea string directa')).toBe('Según plan');
    expect(formatChecklistTaskForWorkOrderActivity(legacyStringTask)).toBe(
      'Limpieza de serpentín'
    );

    const planModeTask = normalizeChecklistItem(
      { id: 'chk_plan', texto: 'Inspección de manómetros', scheduleMode: 'PLAN' },
      1
    )!;
    expect(planModeTask.scheduleMode).toBe('PLAN');
    expect(formatChecklistItemSchedule(planModeTask)).toBe('Según plan');

    const fixedDateTask = normalizeChecklistItem(
      {
        id: 'chk_date',
        texto: 'Certificación anual NFPA 99',
        scheduleMode: 'FECHA_FIJA',
        fechaFija: '2026-11-20'
      },
      2
    )!;
    expect(fixedDateTask).toMatchObject({
      id: 'chk_date',
      texto: 'Certificación anual NFPA 99',
      descripcion: 'Certificación anual NFPA 99',
      scheduleMode: 'FECHA_FIJA',
      fechaFija: '2026-11-20'
    });
    expect(formatChecklistItemSchedule(fixedDateTask)).toBe('Fecha: 2026-11-20');
    expect(formatChecklistTaskForWorkOrderActivity(fixedDateTask)).toBe(
      'Certificación anual NFPA 99 [Fecha: 2026-11-20]'
    );

    // Fecha inválida degrada de forma tolerante a PLAN
    const invalidDateTask = normalizeChecklistItem(
      {
        id: 'chk_bad_date',
        texto: 'Verificación de alarma',
        scheduleMode: 'FECHA_FIJA',
        fechaFija: 'fecha-invalida'
      },
      3
    )!;
    expect(invalidDateTask.scheduleMode).toBe('PLAN');
    expect(formatChecklistItemSchedule(invalidDateTask)).toBe('Según plan');

    const customFreqDays = normalizeChecklistItem(
      {
        id: 'chk_freq_d',
        texto: 'Cambio de prefiltros HEPA',
        scheduleMode: 'FRECUENCIA',
        frequencyValue: 15,
        frequencyUnit: 'DIAS'
      },
      4
    )!;
    expect(customFreqDays).toMatchObject({
      scheduleMode: 'FRECUENCIA',
      frequencyValue: 15,
      frequencyUnit: 'DIAS'
    });
    expect(formatChecklistItemSchedule(customFreqDays)).toBe('Cada 15 días');
    expect(formatChecklistTaskForWorkOrderActivity(customFreqDays)).toBe(
      'Cambio de prefiltros HEPA [Cada 15 días]'
    );

    const customFreqHours = normalizeChecklistItem(
      {
        id: 'chk_freq_h',
        texto: 'Cambio de aceite compresor',
        scheduleMode: 'FRECUENCIA',
        frequencyValue: 500,
        frequencyUnit: 'HORAS'
      },
      5
    )!;
    expect(formatChecklistItemSchedule(customFreqHours)).toBe('Cada 500 h');
    expect(formatChecklistTaskForWorkOrderActivity(customFreqHours)).toBe(
      'Cambio de aceite compresor [Cada 500 h]'
    );

    // Exportación Excel incluye columna dedicada de programación por tarea
    const [enrichedWithCustomChecklist] = enrichPreventivePlans(
      [
        {
          id: 'mp_sched_tasks',
          codigo: 'MP-IGC-099',
          nombre: 'MP Integral Gases',
          sedeId: 'zone_clinica_norte',
          proximaFecha: '2026-08-01',
          actividadesChecklist: [
            'Revisión general de fugas',
            fixedDateTask,
            customFreqDays
          ]
        }
      ],
      SAMPLE_ZONES,
      [],
      [],
      [],
      '2026-06-15'
    );

    const sheets = buildPreventiveExportSheets([enrichedWithCustomChecklist]);
    const checklistSheet = sheets[1];
    expect(checklistSheet.columns.some((col) => col.key === 'programacionTarea')).toBe(true);
    expect(checklistSheet.rows.map((r) => r.programacionTarea)).toEqual([
      'Según plan',
      'Fecha: 2026-11-20',
      'Cada 15 días'
    ]);
  });
});
