import React, { useEffect, useMemo } from 'react';
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Pencil,
  Play,
  Plus,
  Wrench
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import type { EnrichedPreventivePlanRecord } from '../preventiveViewModel';

export interface PreventiveTableProps {
  plans: EnrichedPreventivePlanRecord[];
  canManagePreventive: boolean;
  canTriggerOt: boolean;
  triggeringPlanId: string | null;
  onOpenDetail: (planId: string) => void;
  onOpenEdit: (plan: EnrichedPreventivePlanRecord) => void;
  onTriggerOt: (plan: EnrichedPreventivePlanRecord) => void;
  onOpenNewPlan: () => void;
}

const preventiveTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<
  typeof preventiveTableFeatures,
  EnrichedPreventivePlanRecord
>();

function formatRemainingText(plan: EnrichedPreventivePlanRecord): string {
  if (!plan.isActive || plan.urgencyStatus === 'PAUSADO') return 'Plan en pausa';
  if (plan.daysUntilDue === null) {
    if (plan.proximoHorometro > 0) {
      const current = plan.currentEquipmentHours ?? plan.horometroActual;
      return `Meta: ${current} / ${plan.proximoHorometro} h`;
    }
    return 'Sin fecha fija';
  }
  if (plan.daysUntilDue < 0) return `Atrasado ${Math.abs(plan.daysUntilDue)} días`;
  if (plan.daysUntilDue === 0) return 'Programado hoy';
  return `Faltan ${plan.daysUntilDue} días`;
}

export function PreventiveTable({
  plans,
  canManagePreventive,
  canTriggerOt,
  triggeringPlanId,
  onOpenDetail,
  onOpenEdit,
  onTriggerOt,
  onOpenNewPlan
}: PreventiveTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => `${row.codigo} ${row.nombre}`, {
          id: 'planAlcance',
          header: 'Plan / Alcance',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const p = row.original;
            return (
              <div className="min-w-0 max-w-[260px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                    {p.codigo}
                  </span>
                  <Badge variant={p.priorityBadgeVariant}>{p.priorityLabel}</Badge>
                  {p.isStandalone ? (
                    <Badge variant="sky" className="gap-1">
                      <Building2 className="h-2.5 w-2.5" />
                      Sede / Área
                    </Badge>
                  ) : (
                    <Badge variant="neutral" className="gap-1">
                      <Cpu className="h-2.5 w-2.5" />
                      Equipo
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-900 truncate">{p.nombre}</p>
                <p className="text-[11px] text-slate-500 truncate">{p.especialidad}</p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => `${row.sedeNombre} ${row.equipoNombre}`, {
          id: 'sedeActivo',
          header: 'Sede / Activo',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const p = row.original;
            return (
              <div className="min-w-0 max-w-[230px]">
                <p className="text-xs font-medium text-slate-900 truncate">{p.sedeNombre}</p>
                {p.isStandalone ? (
                  <p className="text-[11px] text-slate-500 truncate">Área: {p.areaNombre}</p>
                ) : (
                  <p className="text-[11px] text-slate-500 truncate">
                    <span className="font-medium text-slate-700 tabular-nums whitespace-nowrap">
                      {p.equipoCodigo}
                    </span>{' '}
                    · {p.equipoNombre}
                  </p>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.frequencyValue, {
          id: 'frecuencia',
          header: 'Frecuencia',
          sortFn: 'basic',
          cell: ({ row }) => {
            const p = row.original;
            return (
              <div>
                <p className="text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                  {p.frequencyLabel}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                  {p.checklistCount} {p.checklistCount === 1 ? 'actividad' : 'actividades'}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.proximaFecha || '9999-12-31', {
          id: 'proximaFecha',
          header: 'Próxima Fecha / Estado',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const p = row.original;
            return (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {p.proximaFecha || (p.proximoHorometro > 0 ? `${p.proximoHorometro} h` : 'S/F')}
                  </span>
                  <Badge variant={p.urgencyBadgeVariant}>{p.urgencyLabel}</Badge>
                </div>
                <p
                  className={cn(
                    'text-[11px] tabular-nums whitespace-nowrap',
                    p.urgencyStatus === 'VENCIDO'
                      ? 'font-medium text-rose-600'
                      : 'text-slate-500'
                  )}
                >
                  {formatRemainingText(p)}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.assigneeName, {
          id: 'responsableOts',
          header: 'Responsable / OTs',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const p = row.original;
            return (
              <div className="min-w-0 max-w-[180px] space-y-1">
                <p className="text-xs font-medium text-slate-800 truncate">{p.assigneeName}</p>
                {p.hasActiveOpenOt ? (
                  <Badge variant="indigo" className="gap-1 tabular-nums">
                    <Wrench className="h-3 w-3" />
                    OT {p.latestOpenOtFolio}
                  </Badge>
                ) : (
                  <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    {p.linkedWorkOrders.length}{' '}
                    {p.linkedWorkOrders.length === 1 ? 'OT histórica' : 'OTs históricas'}
                  </p>
                )}
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: ({ row }) => {
            const p = row.original;
            const isTriggering = triggeringPlanId === p.id;
            return (
              <div
                className="flex items-center justify-end gap-1.5 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenDetail(p.id)}
                  aria-label={`Ver detalle de ${p.codigo}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Ver 360°
                </Button>

                {canTriggerOt && p.isActive && !p.hasActiveOpenOt && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={isTriggering}
                    onClick={() => onTriggerOt(p)}
                  >
                    <Play className="h-3 w-3 text-indigo-600" />
                    Generar OT
                  </Button>
                )}

                {canManagePreventive && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenEdit(p)}
                    aria-label={`Editar ${p.codigo}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [canManagePreventive, canTriggerOt, onOpenDetail, onOpenEdit, onTriggerOt, triggeringPlanId]
  );

  const table = useTable(
    {
      features: preventiveTableFeatures,
      data: plans,
      columns,
      initialState: {
        sorting: [],
        pagination: { pageIndex: 0, pageSize: 25 }
      }
    },
    (state) => ({ sorting: state.sorting, pagination: state.pagination })
  );

  useEffect(() => {
    table.setPageIndex(0);
  }, [plans.length, table]);

  if (plans.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No se encontraron planes preventivos"
          description="Prueba con otros criterios de filtrado o crea un nuevo plan maestro de mantenimiento."
          action={
            canManagePreventive ? (
              <Button variant="primary" size="sm" onClick={onOpenNewPlan}>
                <Plus className="h-4 w-4" />
                Nuevo plan MP
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }

  const rows = table.getRowModel().rows;
  const { pageIndex } = table.state.pagination;
  const pageCount = table.getPageCount();

  return (
    <Card className="overflow-hidden">
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        'px-3.5 py-2.5 whitespace-nowrap',
                        header.id === 'acciones' && 'text-right'
                      )}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
                        >
                          <table.FlexRender header={header} />
                          <ArrowUpDown className="h-3 w-3 text-slate-400" />
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => onOpenDetail(row.original.id)}
                className="hover:bg-slate-50/90 cursor-pointer transition-colors"
              >
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-3.5 py-2.5 align-middle">
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600">
          <span className="tabular-nums whitespace-nowrap">
            Página <strong>{pageIndex + 1}</strong> de <strong>{pageCount}</strong> ·{' '}
            {plans.length} planes
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Siguiente
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
