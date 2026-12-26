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
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  LifeBuoy,
  Phone,
  Plus,
  Wrench
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  TICKET_PRIORITY_META,
  TICKET_SLA_META,
  TICKET_STATUS_META,
  type EnrichedTicketRecord
} from '../helpdeskViewModel';

export interface HelpdeskTableProps {
  tickets: EnrichedTicketRecord[];
  canManage: boolean;
  canConvert: boolean;
  convertingTicketId: string | null;
  onOpenDetail: (ticketId: string) => void;
  onQuickConvertToOt: (ticket: EnrichedTicketRecord) => void;
  onOpenNewTicket: () => void;
}

const helpdeskTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<
  typeof helpdeskTableFeatures,
  EnrichedTicketRecord
>();

export function HelpdeskTable({
  tickets,
  canManage,
  canConvert,
  convertingTicketId,
  onOpenDetail,
  onQuickConvertToOt,
  onOpenNewTicket
}: HelpdeskTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => `${row.codigoTicket} ${row.titulo}`, {
          id: 'folioSolicitud',
          header: 'Folio / Solicitud',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const t = row.original;
            return (
              <div className="min-w-0 max-w-[230px] xl:max-w-[280px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                    {t.codigoTicket}
                  </span>
                  {t.fechaCreacionISO && (
                    <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      {t.fechaCreacionISO}
                      {t.horaCreacion ? ` · ${t.horaCreacion}` : ''}
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 truncate text-xs font-medium text-slate-900"
                  title={t.titulo}
                >
                  {t.titulo}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor(
          (row) => `${row.sedeNombre} ${row.equipoCodigo} ${row.equipoNombre}`,
          {
            id: 'sedeEquipo',
            header: 'Sede / Equipo',
            sortFn: 'alphanumeric',
            cell: ({ row }) => {
              const t = row.original;
              return (
                <div className="min-w-0 max-w-[205px] xl:max-w-[240px]">
                  <div className="flex items-center gap-1 text-xs font-medium text-slate-800 truncate">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate" title={t.sedeNombre}>
                      {t.sedeNombre}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {t.equipoCodigo}
                    </span>
                    <span className="truncate" title={t.equipoNombre}>
                      · {t.equipoNombre}
                    </span>
                  </div>
                </div>
              );
            }
          }
        ),
        columnHelper.accessor((row) => row.solicitanteNombre, {
          id: 'reportante',
          header: 'Reportante',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const t = row.original;
            return (
              <div className="min-w-0 max-w-[170px] xl:max-w-[200px]">
                <p
                  className="truncate text-xs font-medium text-slate-900"
                  title={t.solicitanteNombre}
                >
                  {t.solicitanteNombre}
                </p>
                {t.solicitanteTelefono ? (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                    <span>{t.solicitanteTelefono}</span>
                  </p>
                ) : (
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {t.solicitanteCargo || 'Personal en sede'}
                  </p>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.priorityRank, {
          id: 'prioridadSla',
          header: 'Prioridad / SLA',
          sortFn: 'basic',
          cell: ({ row }) => {
            const t = row.original;
            const prioMeta = TICKET_PRIORITY_META[t.priorityKey];
            const slaMeta = TICKET_SLA_META[t.sla.slaStatus];
            return (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant={prioMeta.badgeVariant}>
                    {prioMeta.shortLabel}
                  </Badge>
                  <Badge variant={slaMeta.badgeVariant}>
                    {slaMeta.shortLabel}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                  <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                  <span>
                    {t.sla.timeSummaryText} · Meta {t.sla.targetHours}h
                  </span>
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => `${row.statusKey} ${row.otFolio}`, {
          id: 'estadoOt',
          header: 'Estado / OT',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const t = row.original;
            const statusMeta = TICKET_STATUS_META[t.statusKey];
            return (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant={statusMeta.badgeVariant}>
                    {statusMeta.shortLabel}
                  </Badge>
                  {t.otFolio && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums whitespace-nowrap">
                      {t.otFolio}
                    </span>
                  )}
                </div>
                <p className="truncate max-w-[160px] text-[11px] text-slate-500">
                  {t.otFolio && t.otStatusLabel
                    ? `OT: ${t.otStatusLabel}`
                    : t.tecnicoAsignado}
                </p>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: ({ row }) => {
            const t = row.original;
            const canCreateOt =
              canConvert && !t.otFolio && !t.otId && !t.isClosed;
            const isConverting = convertingTicketId === t.id;

            return (
              <div
                className="flex items-center justify-end gap-1.5"
                onClick={(ev) => ev.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenDetail(t.id)}
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                >
                  Ver
                </Button>
                {canCreateOt && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={isConverting}
                    onClick={() => onQuickConvertToOt(t)}
                    leftIcon={<Wrench className="h-3.5 w-3.5 text-indigo-600" />}
                  >
                    Crear OT
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [canConvert, convertingTicketId, onOpenDetail, onQuickConvertToOt]
  );

  const table = useTable(
    {
      features: helpdeskTableFeatures,
      data: tickets,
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
  }, [tickets.length, table]);

  if (tickets.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<LifeBuoy className="h-5 w-5" />}
          title="No hay tickets registrados con los filtros actuales"
          description="Ajusta los criterios de búsqueda o registra una nueva solicitud técnica con seguimiento SLA."
          action={
            canManage ? (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={onOpenNewTicket}
              >
                Nuevo ticket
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
            Página <strong>{pageIndex + 1}</strong> de{' '}
            <strong>{pageCount}</strong> · {tickets.length} solicitudes
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
