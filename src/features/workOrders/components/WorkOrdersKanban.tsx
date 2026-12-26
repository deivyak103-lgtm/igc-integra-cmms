import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Cpu,
  MapPin,
  Package,
  User
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../shared/lib/cn';
import { Badge, Card } from '../../../shared/ui';
import {
  KANBAN_COLUMNS,
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  getNextAllowedTransitions,
  groupWorkOrdersByKanbanColumn,
  type EnrichedWorkOrderRecord,
  type WorkOrderStatusKey
} from '../workOrdersViewModel';

export interface WorkOrdersKanbanProps {
  items: EnrichedWorkOrderRecord[];
  canExecuteWorkOrders: boolean;
  onOpenDetail: (otId: string) => void;
  onQuickTransition: (
    ot: EnrichedWorkOrderRecord,
    targetStatus: WorkOrderStatusKey
  ) => Promise<void>;
}

export function WorkOrdersKanban({
  items,
  canExecuteWorkOrders,
  onOpenDetail,
  onQuickTransition
}: WorkOrdersKanbanProps) {
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  const grouped = useMemo(() => groupWorkOrdersByKanbanColumn(items), [items]);

  const handleQuickMove = async (
    e: React.MouseEvent,
    ot: EnrichedWorkOrderRecord,
    targetStatus: WorkOrderStatusKey
  ) => {
    e.stopPropagation();
    try {
      setTransitioningId(ot.id);
      await onQuickTransition(ot, targetStatus);
      toast.success(
        `${ot.folio} actualizada a "${WORK_ORDER_STATUS_META[targetStatus].shortLabel}".`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No fue posible cambiar el estado de la OT.'
      );
    } finally {
      setTransitioningId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-start">
      {KANBAN_COLUMNS.map((colKey) => {
        const colMeta = WORK_ORDER_STATUS_META[colKey];
        const colItems = grouped[colKey];

        return (
          <div
            key={colKey}
            className={cn(
              'rounded-xl border border-slate-200 bg-slate-50/80 border-t-4 flex flex-col',
              colMeta.accentBorderClass
            )}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 bg-white/80 rounded-t-lg">
              <span className="text-xs font-semibold text-slate-900 truncate">
                {colMeta.label}
              </span>
              <Badge
                variant={colMeta.badgeVariant}
                className="tabular-nums whitespace-nowrap"
              >
                {colItems.length}
              </Badge>
            </div>

            <div className="p-2.5 space-y-2.5 min-h-[180px] max-h-[68vh] overflow-y-auto">
              {colItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-6 text-center text-xs text-slate-400">
                  Sin órdenes en esta etapa
                </div>
              ) : (
                colItems.map((ot) => {
                  const prioMeta = WORK_ORDER_PRIORITY_META[ot.priorityKey];
                  const typeMeta = WORK_ORDER_TYPE_META[ot.typeKey];
                  const transitions = getNextAllowedTransitions(ot.statusKey);
                  const quickNext = transitions[0] ?? null;
                  const isBusy = transitioningId === ot.id;

                  return (
                    <Card
                      key={ot.id}
                      onClick={() => onOpenDetail(ot.id)}
                      className="p-3 cursor-pointer transition-all hover:border-slate-300 hover:shadow-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 tabular-nums whitespace-nowrap">
                          {ot.folio}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {ot.isOverdue && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 whitespace-nowrap">
                              <AlertCircle className="h-3 w-3" />
                              Vencida
                            </span>
                          )}
                          <Badge variant={prioMeta.badgeVariant}>
                            {prioMeta.shortLabel}
                          </Badge>
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-slate-900 leading-snug line-clamp-2">
                          {ot.titulo}
                        </h4>
                        <div className="mt-1">
                          <Badge variant={typeMeta.badgeVariant}>
                            {typeMeta.shortLabel}
                          </Badge>
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px] text-slate-600 pt-0.5">
                        <div className="flex items-center gap-1.5 truncate">
                          <Cpu className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                            {ot.equipoCodigo}
                          </span>
                          <span className="truncate">· {ot.equipoNombre}</span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {ot.sedeNombre} · {ot.areaNombre}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <User className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">{ot.assigneeName}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {ot.fechaProgramada || ot.fechaCreacion}
                          </span>
                          {ot.partsCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-slate-600 font-medium">
                              <Package className="h-3 w-3 text-slate-400" />
                              {ot.partsCount}
                            </span>
                          )}
                        </div>

                        {canExecuteWorkOrders && quickNext && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) =>
                              void handleQuickMove(e, ot, quickNext.targetStatus)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            <span>
                              {isBusy ? 'Moviendo...' : quickNext.actionLabel}
                            </span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </Card>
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
