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
  AlertCircle,
  ArrowDownUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  type EnrichedWorkOrderRecord
} from '../workOrdersViewModel';

export interface WorkOrdersTableProps {
  items: EnrichedWorkOrderRecord[];
  totalInScopeCount: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  canManageWorkOrders: boolean;
  onOpenDetail: (otId: string) => void;
  onOpenEdit: (ot: EnrichedWorkOrderRecord) => void;
  onOpenPrint: (ot: EnrichedWorkOrderRecord) => void;
  onOpenNewWorkOrder: () => void;
}

const woTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<typeof woTableFeatures, EnrichedWorkOrderRecord>();

export function WorkOrdersTable({
  items,
  totalInScopeCount,
  hasActiveFilters,
  onResetFilters,
  canManageWorkOrders,
  onOpenDetail,
  onOpenEdit,
  onOpenPrint,
  onOpenNewWorkOrder
}: WorkOrdersTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('folio', {
          id: 'folioTitulo',
          header: 'Folio / Título',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const ot = info.row.original;
            const typeMeta = WORK_ORDER_TYPE_META[ot.typeKey];
            return (
              <div className="min-w-0 max-w-[260px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 tabular-nums whitespace-nowrap">
                    {ot.folio}
                  </span>
                  <Badge variant={typeMeta.badgeVariant}>{typeMeta.shortLabel}</Badge>
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900 truncate" title={ot.titulo}>
                  {ot.titulo}
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor('sedeNombre', {
          id: 'sedeEquipo',
          header: 'Sede / Equipo',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const ot = info.row.original;
            return (
              <div className="min-w-0 max-w-[220px]">
                <div className="text-xs font-medium text-slate-800 truncate">
                  {ot.sedeNombre} · {ot.areaNombre}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                  <span className="font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                    {ot.equipoCodigo}
                  </span>{' '}
                  · {ot.equipoNombre}
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor('priorityRank', {
          id: 'prioridadEstado',
          header: 'Prioridad / Estado',
          sortFn: 'basic',
          cell: (info) => {
            const ot = info.row.original;
            const prioMeta = WORK_ORDER_PRIORITY_META[ot.priorityKey];
            const stMeta = WORK_ORDER_STATUS_META[ot.statusKey];
            return (
              <div className="flex flex-col items-start gap-1 whitespace-nowrap">
                <div className="flex items-center gap-1">
                  <Badge variant={prioMeta.badgeVariant}>{prioMeta.shortLabel}</Badge>
                  {ot.isOverdue && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                      <AlertCircle className="h-3 w-3" />
                      Vencida
                    </span>
                  )}
                </div>
                <Badge variant={stMeta.badgeVariant}>{stMeta.shortLabel}</Badge>
              </div>
            );
          }
        }),
        columnHelper.accessor('assigneeName', {
          id: 'responsable',
          header: 'Responsable',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const ot = info.row.original;
            return (
              <div className="min-w-0 max-w-[175px]">
                <div className="text-xs font-medium text-slate-800 truncate">{ot.assigneeName}</div>
                {ot.assigneeRoleLabel && (
                  <div className="text-[11px] text-slate-400 truncate">{ot.assigneeRoleLabel}</div>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.fechaProgramada || row.fechaCreacion, {
          id: 'fechasRepuestos',
          header: 'Fechas / Rep.',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const ot = info.row.original;
            return (
              <div className="text-right tabular-nums whitespace-nowrap space-y-0.5">
                <div className={cn('text-xs font-semibold', ot.isOverdue ? 'text-rose-600' : 'text-slate-800')}>
                  {ot.fechaProgramada || ot.fechaCreacion}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ot.partsCount} rep. · {ot.horasHombre}h
                </div>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: (info) => {
            const ot = info.row.original;
            return (
              <div
                className="flex items-center justify-end gap-1 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => onOpenDetail(ot.id)}
                >
                  Ver 360°
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Imprimir ${ot.folio}`}
                  title="Imprimir reporte"
                  onClick={() => onOpenPrint(ot)}
                >
                  <Printer className="h-3.5 w-3.5" />
                </Button>
                {canManageWorkOrders && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Editar ${ot.folio}`}
                    title="Editar cabecera"
                    onClick={() => onOpenEdit(ot)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [canManageWorkOrders, onOpenDetail, onOpenEdit, onOpenPrint]
  );

  const table = useTable(
    {
      features: woTableFeatures,
      data: items,
      columns,
      initialState: {
        sorting: [{ id: 'folioTitulo', desc: true }],
        pagination: { pageIndex: 0, pageSize: 25 }
      }
    },
    (state) => ({ sorting: state.sorting, pagination: state.pagination })
  );

  useEffect(() => {
    table.setPageIndex(0);
  }, [items.length, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = items.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(items.length, (pageIndex + 1) * pageSize);
  const rightAlignedCols = new Set(['fechasRepuestos', 'acciones']);

  if (items.length === 0) {
    return (
      <Card className="p-6">
        {totalInScopeCount === 0 && !hasActiveFilters ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No hay órdenes de trabajo registradas"
            description="Crea una orden correctiva, preventiva o de inspección vinculada a un equipo y sede."
            action={
              canManageWorkOrders ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={onOpenNewWorkOrder}
                >
                  Nueva OT
                </Button>
              ) : undefined
            }
          />
        ) : (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="Sin órdenes para los filtros aplicados"
            description="Restablece los criterios de búsqueda, prioridad, tipo o vencimiento."
            action={
              <Button variant="secondary" size="sm" onClick={onResetFilters}>
                Limpiar filtros
              </Button>
            }
          />
        )}
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-slate-200 bg-slate-50/80">
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sortDir = header.column.getIsSorted();
                  const isRight = rightAlignedCols.has(header.column.id);
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        'px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap',
                        isRight && 'text-right'
                      )}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn('inline-flex items-center gap-1 hover:text-slate-800', isRight && 'ml-auto')}
                        >
                          <table.FlexRender header={header} />
                          {sortDir ? (
                            <ArrowDownUp className="h-3 w-3 text-indigo-600" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 text-slate-400" />
                          )}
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

          <tbody className="divide-y divide-slate-100 bg-white">
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => onOpenDetail(row.original.id)}
                className="cursor-pointer transition-colors hover:bg-slate-50/90"
              >
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn(
                      'px-4 py-3 align-middle',
                      rightAlignedCols.has(cell.column.id) && 'text-right'
                    )}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-500">
        <span className="tabular-nums whitespace-nowrap">
          Mostrando {startRow}–{endRow} de {items.length} {items.length === 1 ? 'orden' : 'órdenes'}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            onClick={() => table.previousPage()}
          >
            Anterior
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanNextPage()}
            rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            onClick={() => table.nextPage()}
          >
            Siguiente
          </Button>
        </div>
      </div>
    </Card>
  );
}
