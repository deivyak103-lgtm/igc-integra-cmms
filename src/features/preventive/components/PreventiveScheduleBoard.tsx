import React, { useMemo } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Play,
  Plus,
  Wrench
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, EmptyState } from '../../../shared/ui';
import type { EnrichedPreventivePlanRecord } from '../preventiveViewModel';

export interface PreventiveScheduleBoardProps {
  plans: EnrichedPreventivePlanRecord[];
  canManagePreventive: boolean;
  canTriggerOt: boolean;
  triggeringPlanId: string | null;
  onOpenDetail: (planId: string) => void;
  onTriggerOt: (plan: EnrichedPreventivePlanRecord) => void;
  onOpenNewPlan: () => void;
}

interface ScheduleColumnDef {
  key: 'OVERDUE' | 'NEXT_7D' | 'NEXT_30D' | 'UP_TO_DATE';
  title: string;
  subtitle: string;
  accentBorderClass: string;
  headerDotClass: string;
  badgeVariant: 'danger' | 'warning' | 'sky' | 'success';
}

const SCHEDULE_COLUMNS: readonly ScheduleColumnDef[] = [
  {
    key: 'OVERDUE',
    title: 'Vencidos',
    subtitle: 'Atención prioritaria o meta de horas superada',
    accentBorderClass: 'border-t-2 border-t-rose-500',
    headerDotClass: 'bg-rose-500',
    badgeVariant: 'danger'
  },
  {
    key: 'NEXT_7D',
    title: 'Próximos 7 días',
    subtitle: 'Ventana inmediata (0 a 7 días)',
    accentBorderClass: 'border-t-2 border-t-amber-500',
    headerDotClass: 'bg-amber-500',
    badgeVariant: 'warning'
  },
  {
    key: 'NEXT_30D',
    title: 'Próximos 30 días',
    subtitle: 'Planificación mensual (8 a 30 días)',
    accentBorderClass: 'border-t-2 border-t-sky-500',
    headerDotClass: 'bg-sky-500',
    badgeVariant: 'sky'
  },
  {
    key: 'UP_TO_DATE',
    title: 'Al día / Pausados',
    subtitle: 'Horizonte > 30 días, horómetro o en pausa',
    accentBorderClass: 'border-t-2 border-t-emerald-500',
    headerDotClass: 'bg-emerald-500',
    badgeVariant: 'success'
  }
];

function formatDaysRemainingLabel(plan: EnrichedPreventivePlanRecord): string {
  if (!plan.isActive || plan.urgencyStatus === 'PAUSADO') {
    return 'En pausa';
  }
  if (plan.daysUntilDue === null) {
    if (plan.proximoHorometro > 0) {
      const current = plan.currentEquipmentHours ?? plan.horometroActual;
      return `${current}/${plan.proximoHorometro} h`;
    }
    return 'Sin fecha';
  }
  if (plan.daysUntilDue < 0) {
    return `Hace ${Math.abs(plan.daysUntilDue)}d`;
  }
  if (plan.daysUntilDue === 0) {
    return 'Vence hoy';
  }
  return `En ${plan.daysUntilDue}d`;
}

export function PreventiveScheduleBoard({
  plans,
  canManagePreventive,
  canTriggerOt,
  triggeringPlanId,
  onOpenDetail,
  onTriggerOt,
  onOpenNewPlan
}: PreventiveScheduleBoardProps) {
  const grouped = useMemo(() => {
    const buckets: Record<ScheduleColumnDef['key'], EnrichedPreventivePlanRecord[]> = {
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

  if (plans.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white">
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No hay planes preventivos para mostrar"
          description="Ajusta los filtros de búsqueda o registra un nuevo plan maestro de mantenimiento preventivo."
          action={
            canManagePreventive ? (
              <Button variant="primary" size="sm" onClick={onOpenNewPlan}>
                <Plus className="h-4 w-4" />
                Nuevo plan MP
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {SCHEDULE_COLUMNS.map((col) => {
        const items = grouped[col.key];
        return (
          <div
            key={col.key}
            className={cn(
              'rounded-xl border border-slate-200/90 bg-slate-50/70 flex flex-col min-h-[280px]',
              col.accentBorderClass
            )}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-slate-200/80 bg-white rounded-t-xl">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={cn('h-2 w-2 rounded-full shrink-0', col.headerDotClass)} />
                  <h3 className="text-xs font-semibold text-slate-900 truncate">{col.title}</h3>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">{col.subtitle}</p>
              </div>
              <Badge variant={col.badgeVariant} className="tabular-nums shrink-0">
                {items.length}
              </Badge>
            </div>

            <div className="p-2.5 space-y-2.5 max-h-[600px] overflow-y-auto">
              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-8 text-center">
                  <CheckCircle2 className="h-4 w-4 text-slate-400 mx-auto mb-1.5" />
                  <p className="text-xs text-slate-500">Sin planes en esta ventana</p>
                </div>
              ) : (
                items.map((plan) => {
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
                        'group rounded-lg border bg-white p-3 shadow-xs transition-all cursor-pointer text-left',
                        'hover:border-indigo-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                        !plan.isActive ? 'border-slate-200 opacity-80' : 'border-slate-200/90'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                          {plan.codigo}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {plan.isStandalone ? (
                            <Badge variant="sky" className="gap-1">
                              <Building2 className="h-2.5 w-2.5" />
                              Plan de Sede
                            </Badge>
                          ) : (
                            <Badge variant="neutral" className="gap-1 tabular-nums">
                              <Cpu className="h-2.5 w-2.5" />
                              {plan.equipoCodigo}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <p className="mt-1.5 text-xs font-semibold text-slate-900 line-clamp-2 group-hover:text-indigo-700 transition-colors">
                        {plan.nombre}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-500 truncate">
                        {plan.sedeNombre} ·{' '}
                        {plan.isStandalone ? plan.areaNombre : plan.equipoNombre}
                      </p>

                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-600 tabular-nums whitespace-nowrap">
                          {plan.frequencyUnit === 'HORAS' ? (
                            <Gauge className="h-3 w-3 text-slate-400 shrink-0" />
                          ) : (
                            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                          )}
                          {plan.frequencyLabel}
                        </span>

                        <span
                          className={cn(
                            'font-semibold tabular-nums whitespace-nowrap',
                            plan.urgencyStatus === 'VENCIDO'
                              ? 'text-rose-600'
                              : plan.urgencyStatus === 'PROXIMO_7D'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          )}
                        >
                          {plan.proximaFecha ? `${plan.proximaFecha} (${daysLabel})` : daysLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {plan.hasActiveOpenOt ? (
                          <Badge variant="indigo" className="gap-1 tabular-nums">
                            <Wrench className="h-3 w-3" />
                            OT en curso · {plan.latestOpenOtFolio}
                          </Badge>
                        ) : !plan.isActive ? (
                          <Badge variant="neutral">Pausado</Badge>
                        ) : (
                          <span className="text-[11px] text-slate-500 truncate">
                            {plan.assigneeName}
                          </span>
                        )}

                        {canTriggerOt && plan.isActive && !plan.hasActiveOpenOt && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={isTriggering}
                            onClick={(e) => {
                              e.stopPropagation();
                              onTriggerOt(plan);
                            }}
                            className="shrink-0"
                          >
                            <Play className="h-3 w-3 text-indigo-600" />
                            Generar OT
                          </Button>
                        )}

                        {plan.hasActiveOpenOt && plan.urgencyStatus === 'VENCIDO' && (
                          <AlertCircle
                            className="h-3.5 w-3.5 text-amber-500 shrink-0"
                            aria-label="Orden preventiva abierta pendiente de cierre"
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
