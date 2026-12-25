import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  Gauge,
  Play,
  Plus,
  UserCheck,
  Wrench
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, EmptyState } from '../../../shared/ui';
import type {
  EnrichedPreventivePlanRecord,
  PreventiveUrgencyKey
} from '../preventiveViewModel';

export type ScheduleWindowKey = 'OVERDUE' | 'NEXT_7D' | 'NEXT_30D' | 'UP_TO_DATE';

export interface PreventiveScheduleBoardProps {
  plans: EnrichedPreventivePlanRecord[];
  activeSedeId?: string | null;
  urgencyFilter?: 'ALL' | PreventiveUrgencyKey;
  onResetUrgencyFilter?: () => void;
  canManagePreventive: boolean;
  canTriggerOt: boolean;
  triggeringPlanId: string | null;
  onOpenDetail: (planId: string) => void;
  onTriggerOt: (plan: EnrichedPreventivePlanRecord) => void;
  onOpenNewPlan: () => void;
}

interface ScheduleWindowDef {
  key: ScheduleWindowKey;
  title: string;
  subtitle: string;
  accentTopBorderClass: string;
  activeCardClass: string;
  headerDotClass: string;
  badgeVariant: 'danger' | 'warning' | 'sky' | 'success';
}

const SCHEDULE_WINDOWS: readonly ScheduleWindowDef[] = [
  {
    key: 'OVERDUE',
    title: 'Vencidos',
    subtitle: 'Atención prioritaria o meta superada',
    accentTopBorderClass: 'border-t-2 border-t-rose-500',
    activeCardClass: 'border-rose-300 bg-white ring-1 ring-rose-500/25 shadow-xs',
    headerDotClass: 'bg-rose-500',
    badgeVariant: 'danger'
  },
  {
    key: 'NEXT_7D',
    title: 'Próximos 7 días',
    subtitle: 'Ventana inmediata (0 a 7 días)',
    accentTopBorderClass: 'border-t-2 border-t-amber-500',
    activeCardClass: 'border-amber-300 bg-white ring-1 ring-amber-500/25 shadow-xs',
    headerDotClass: 'bg-amber-500',
    badgeVariant: 'warning'
  },
  {
    key: 'NEXT_30D',
    title: 'Próximos 30 días',
    subtitle: 'Planificación mensual (8 a 30 días)',
    accentTopBorderClass: 'border-t-2 border-t-sky-500',
    activeCardClass: 'border-sky-300 bg-white ring-1 ring-sky-500/25 shadow-xs',
    headerDotClass: 'bg-sky-500',
    badgeVariant: 'sky'
  },
  {
    key: 'UP_TO_DATE',
    title: 'Al día / Pausados',
    subtitle: 'Horizonte > 30 días, horómetro o pausa',
    accentTopBorderClass: 'border-t-2 border-t-emerald-500',
    activeCardClass: 'border-emerald-300 bg-white ring-1 ring-emerald-500/25 shadow-xs',
    headerDotClass: 'bg-emerald-500',
    badgeVariant: 'success'
  }
] as const;

const PRIORITY_WINDOW_ORDER: readonly ScheduleWindowKey[] = [
  'OVERDUE',
  'NEXT_7D',
  'NEXT_30D',
  'UP_TO_DATE'
] as const;

function mapUrgencyFilterToWindow(
  urgencyFilter?: 'ALL' | PreventiveUrgencyKey
): ScheduleWindowKey | null {
  if (!urgencyFilter || urgencyFilter === 'ALL') return null;
  if (urgencyFilter === 'VENCIDO') return 'OVERDUE';
  if (urgencyFilter === 'PROXIMO_7D') return 'NEXT_7D';
  if (urgencyFilter === 'PROXIMO_30D') return 'NEXT_30D';
  return 'UP_TO_DATE';
}

function pickFirstPopulatedWindow(
  buckets: Record<ScheduleWindowKey, EnrichedPreventivePlanRecord[]>
): ScheduleWindowKey {
  for (const key of PRIORITY_WINDOW_ORDER) {
    if (buckets[key].length > 0) {
      return key;
    }
  }
  return 'OVERDUE';
}

function formatDaysRemainingLabel(plan: EnrichedPreventivePlanRecord): string {
  if (!plan.isActive || plan.urgencyStatus === 'PAUSADO') {
    return 'En pausa';
  }
  if (plan.daysUntilDue === null) {
    if (plan.proximoHorometro > 0) {
      const current = plan.currentEquipmentHours ?? plan.horometroActual;
      return `${current} / ${plan.proximoHorometro} h`;
    }
    return 'Sin fecha';
  }
  if (plan.daysUntilDue < 0) {
    return `Vencido hace ${Math.abs(plan.daysUntilDue)}d`;
  }
  if (plan.daysUntilDue === 0) {
    return 'Vence hoy';
  }
  return `En ${plan.daysUntilDue}d`;
}

export function PreventiveScheduleBoard({
  plans,
  activeSedeId,
  urgencyFilter = 'ALL',
  onResetUrgencyFilter,
  canManagePreventive,
  canTriggerOt,
  triggeringPlanId,
  onOpenDetail,
  onTriggerOt,
  onOpenNewPlan
}: PreventiveScheduleBoardProps) {
  const grouped = useMemo(() => {
    const buckets: Record<ScheduleWindowKey, EnrichedPreventivePlanRecord[]> = {
      OVERDUE: [],
      NEXT_7D: [],
      NEXT_30D: [],
      UP_TO_DATE: []
    };

    for (const plan of plans) {
      if (plan.urgencyStatus === 'VENCIDO') {
        buckets.OVERDUE.push(plan);
      } else if (plan.urgencyStatus === 'PROXIMO_7D') {
        buckets.NEXT_7D.push(plan);
      } else if (plan.urgencyStatus === 'PROXIMO_30D') {
        buckets.NEXT_30D.push(plan);
      } else {
        buckets.UP_TO_DATE.push(plan);
      }
    }

    return buckets;
  }, [plans]);

  const [activeWindow, setActiveWindow] = useState<ScheduleWindowKey>(() => {
    const forced = mapUrgencyFilterToWindow(urgencyFilter);
    return forced ?? pickFirstPopulatedWindow(grouped);
  });

  const manualWindowPickRef = useRef<ScheduleWindowKey | null>(null);
  const prevUrgencyFilterRef = useRef<'ALL' | PreventiveUrgencyKey>(urgencyFilter);
  const prevSedeIdRef = useRef<string | null | undefined>(activeSedeId);

  useEffect(() => {
    const forcedWindow = mapUrgencyFilterToWindow(urgencyFilter);
    const sedeChanged = prevSedeIdRef.current !== activeSedeId;
    const urgencyChanged = prevUrgencyFilterRef.current !== urgencyFilter;

    prevSedeIdRef.current = activeSedeId;
    prevUrgencyFilterRef.current = urgencyFilter;

    if (sedeChanged) {
      manualWindowPickRef.current = null;
    }

    if (forcedWindow) {
      manualWindowPickRef.current = null;
      setActiveWindow(forcedWindow);
      return;
    }

    // Estado 'ALL': respetar pestaña elegida manualmente por clic en tarjeta, o seleccionar
    // automáticamente la primera ventana prioritaria con planes al iniciar / volver a 'ALL' / cambiar sede.
    if (manualWindowPickRef.current) {
      return;
    }

    if (urgencyChanged || sedeChanged || grouped[activeWindow].length === 0) {
      const preferred = pickFirstPopulatedWindow(grouped);
      if (preferred !== activeWindow) {
        setActiveWindow(preferred);
      }
    }
  }, [activeSedeId, activeWindow, grouped, urgencyFilter]);

  const handleSelectWindowTab = (windowKey: ScheduleWindowKey) => {
    manualWindowPickRef.current = windowKey;
    setActiveWindow(windowKey);
    if (urgencyFilter !== 'ALL' && onResetUrgencyFilter) {
      onResetUrgencyFilter();
    }
  };

  const activeWindowMeta =
    SCHEDULE_WINDOWS.find((w) => w.key === activeWindow) || SCHEDULE_WINDOWS[0];

  const activeItems = useMemo(() => {
    const baseItems = grouped[activeWindow];
    if (
      activeWindow === 'UP_TO_DATE' &&
      (urgencyFilter === 'AL_DIA' ||
        urgencyFilter === 'SIN_FECHA' ||
        urgencyFilter === 'PAUSADO')
    ) {
      return baseItems.filter((item) => item.urgencyStatus === urgencyFilter);
    }
    return baseItems;
  }, [activeWindow, grouped, urgencyFilter]);

  return (
    <div className="space-y-3.5">
      <div
        role="tablist"
        aria-label="Ventanas del cronograma preventivo"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {SCHEDULE_WINDOWS.map((win) => {
          const count = grouped[win.key].length;
          const isSelected = activeWindow === win.key;

          return (
            <button
              key={win.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectWindowTab(win.key)}
              className={cn(
                'rounded-xl border px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                win.accentTopBorderClass,
                isSelected
                  ? win.activeCardClass
                  : 'border-slate-200/90 bg-slate-50/70 hover:bg-white hover:border-slate-300'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn('h-2 w-2 rounded-full shrink-0', win.headerDotClass)}
                  />
                  <span
                    className={cn(
                      'text-xs font-semibold truncate',
                      isSelected ? 'text-slate-950' : 'text-slate-700'
                    )}
                  >
                    {win.title}
                  </span>
                </div>
                <Badge variant={win.badgeVariant} className="tabular-nums shrink-0">
                  {count}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 truncate">{win.subtitle}</p>
            </button>
          );
        })}
      </div>

      {plans.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-2xs">
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="No hay planes preventivos para mostrar"
            description="Ajusta los filtros de búsqueda o registra un nuevo plan maestro de mantenimiento preventivo."
            action={
              canManagePreventive ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={onOpenNewPlan}
                  className="whitespace-nowrap shrink-0"
                >
                  Nuevo plan MP
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          aria-label={`Planes en ventana ${activeWindowMeta.title}`}
          className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full shrink-0',
                  activeWindowMeta.headerDotClass
                )}
              />
              <h3 className="text-xs font-semibold text-slate-900">
                {activeWindowMeta.title}
              </h3>
              <span className="hidden sm:inline text-xs text-slate-400">·</span>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {activeWindowMeta.subtitle}
              </p>
            </div>
            <Badge
              variant={activeWindowMeta.badgeVariant}
              className="tabular-nums shrink-0"
            >
              {activeItems.length} {activeItems.length === 1 ? 'plan' : 'planes'}
            </Badge>
          </div>

          {activeItems.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <CheckCircle2 className="h-5 w-5 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-700">
                Sin planes preventivos en la ventana «{activeWindowMeta.title}»
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Selecciona otra pestaña superior para revisar las demás ventanas del cronograma.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeItems.map((plan) => {
                const isTriggering = triggeringPlanId === plan.id;
                const daysLabel = formatDaysRemainingLabel(plan);

                return (
                  <div
                    key={plan.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenDetail(plan.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenDetail(plan.id);
                      }
                    }}
                    className={cn(
                      'group flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer',
                      'hover:bg-slate-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500',
                      !plan.isActive && 'opacity-80 bg-slate-50/40'
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                          {plan.codigo}
                        </span>
                        <Badge variant={plan.priorityBadgeVariant}>
                          {plan.priorityLabel}
                        </Badge>
                        {plan.isStandalone ? (
                          <Badge variant="sky" className="gap-1">
                            <Building2 className="h-3 w-3 shrink-0" />
                            Plan de Sede
                          </Badge>
                        ) : (
                          <Badge variant="neutral" className="gap-1 tabular-nums">
                            <Cpu className="h-3 w-3 shrink-0" />
                            {plan.equipoCodigo}
                          </Badge>
                        )}
                        {plan.checklistCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums whitespace-nowrap ml-1">
                            <ClipboardList className="h-3 w-3 text-slate-400 shrink-0" />
                            {plan.checklistCount}{' '}
                            {plan.checklistCount === 1 ? 'tarea' : 'tareas'}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                        {plan.nombre}
                      </p>

                      <p className="text-[11px] text-slate-500 truncate">
                        <span className="font-medium text-slate-700">{plan.sedeNombre}</span>
                        {' · '}
                        {plan.isStandalone ? plan.areaNombre : plan.equipoNombre}
                        {' · '}
                        {plan.especialidad}
                      </p>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 lg:gap-4 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                      <div className="min-w-[130px] text-left lg:text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                          {plan.frequencyUnit === 'HORAS' ? (
                            <Gauge className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          )}
                          {plan.frequencyLabel}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-500 truncate max-w-[180px] flex items-center lg:justify-end gap-1">
                          <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                          <span className="truncate">{plan.assigneeName}</span>
                        </p>
                      </div>

                      <div className="min-w-[124px] text-left lg:text-right">
                        <p className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {plan.proximaFecha ||
                            (plan.proximoHorometro > 0
                              ? `Meta ${plan.proximoHorometro} h`
                              : 'Por horómetro')}
                        </p>
                        <p
                          className={cn(
                            'mt-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap',
                            plan.urgencyStatus === 'VENCIDO'
                              ? 'text-rose-600'
                              : plan.urgencyStatus === 'PROXIMO_7D'
                                ? 'text-amber-700'
                                : plan.urgencyStatus === 'PROXIMO_30D'
                                  ? 'text-sky-700'
                                  : 'text-slate-600'
                          )}
                        >
                          {daysLabel}
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {plan.hasActiveOpenOt ? (
                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <Badge
                              variant="indigo"
                              className="gap-1 tabular-nums whitespace-nowrap shrink-0"
                            >
                              <Wrench className="h-3 w-3 shrink-0" />
                              OT en curso · {plan.latestOpenOtFolio}
                            </Badge>
                            {plan.urgencyStatus === 'VENCIDO' && (
                              <AlertCircle
                                className="h-3.5 w-3.5 text-amber-500 shrink-0"
                                aria-label="Orden preventiva abierta pendiente de cierre"
                              />
                            )}
                          </div>
                        ) : !plan.isActive ? (
                          <Badge variant="neutral" className="whitespace-nowrap shrink-0">
                            Pausado
                          </Badge>
                        ) : (
                          canTriggerOt && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={isTriggering}
                              leftIcon={
                                <Play className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                onTriggerOt(plan);
                              }}
                              className="whitespace-nowrap shrink-0"
                            >
                              Generar OT
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
