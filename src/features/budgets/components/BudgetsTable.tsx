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
  ArrowDownUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Plus,
  Receipt,
  Search
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  BUDGET_ORIGIN_META,
  BUDGET_STATE_META,
  CANONICAL_BUDGET_STATES,
  classifyBudgetOrigin,
  getBudgetStateBadgeMeta,
  normalizeBudgetState,
  type BudgetFilterCriteria,
  type BudgetOriginKey,
  type BudgetWorkspaceMode,
  type EnrichedMasterBudget
} from '../budgetsViewModel';

export interface BudgetsTableProps {
  mode: BudgetWorkspaceMode;
  budgets: EnrichedMasterBudget[];
  totalBudgetsCount: number;
  filters: BudgetFilterCriteria;
  onFiltersChange: (next: BudgetFilterCriteria) => void;
  canWriteBudget: boolean;
  canWriteFiscal: boolean;
  onOpenBudget: (budgetId: string) => void;
  onNewBudget: () => void;
  onIssueInvoice: (budget: EnrichedMasterBudget) => void;
}

const budgetTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic
  }
});

const columnHelper = createColumnHelper<
  typeof budgetTableFeatures,
  EnrichedMasterBudget
>();

const ORIGIN_PILLS: Array<{ key: 'ALL' | BudgetOriginKey; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'SERVICIOS_APU', label: 'Servicios APU' },
  { key: 'VENTA_EQUIPOS', label: 'Venta Equipos' },
  { key: 'HISTORICO', label: 'Históricos' }
];

export function BudgetsTable({
  mode,
  budgets,
  totalBudgetsCount,
  filters,
  onFiltersChange,
  canWriteBudget,
  canWriteFiscal,
  onOpenBudget,
  onNewBudget,
  onIssueInvoice
}: BudgetsTableProps) {
  const columns = useMemo(() => {
    const codeClientCol = columnHelper.accessor('fechaEmision', {
      id: 'fechaEmision',
      header: 'Código / Cliente',
      sortFn: 'alphanumeric',
      cell: (info) => {
        const b = info.row.original;
        const origin = classifyBudgetOrigin(b);
        const originMeta = BUDGET_ORIGIN_META[origin];
        return (
          <div className="min-w-0 max-w-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap group-hover:text-indigo-600 transition-colors">
                {b.codigo}
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                {b.fechaEmision}
              </span>
              <Badge variant={originMeta.variant}>{originMeta.shortLabel}</Badge>
              {b.soloLecturaLegacy && <Badge variant="neutral">Legacy</Badge>}
            </div>
            <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
              {b.clienteNombre}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {mode === 'FISCAL' && b.clienteRif
                ? `RIF: ${b.clienteRif} · ${b.titulo}`
                : b.titulo}
            </p>
          </div>
        );
      }
    });

    const stateCol = columnHelper.display({
      id: 'estado',
      header: 'Estado',
      cell: (info) => {
        const meta = getBudgetStateBadgeMeta(info.row.original.estado);
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      }
    });

    const actionsCol = columnHelper.display({
      id: 'acciones',
      header: 'Acciones',
      cell: (info) => {
        const b = info.row.original;
        const normState = normalizeBudgetState(b.estado);
        const canInvoiceThis =
          canWriteFiscal &&
          normState !== 'ANULADO' &&
          normState !== 'RECHAZADO';

        return (
          <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={(e) => {
                e.stopPropagation();
                onOpenBudget(b.id);
              }}
            >
              Ver 360°
            </Button>
            {canInvoiceThis && (
              <Button
                variant="ghost"
                size="sm"
                className="text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800"
                leftIcon={<Receipt className="h-3.5 w-3.5" />}
                onClick={(e) => {
                  e.stopPropagation();
                  onIssueInvoice(b);
                }}
              >
                + Factura
              </Button>
            )}
          </div>
        );
      }
    });

    if (mode === 'FISCAL') {
      return columnHelper.columns([
        codeClientCol,
        stateCol,
        columnHelper.accessor((row) => Number(row.totalFacturadoSeniatUsd || 0), {
          id: 'facturadoSeniat',
          header: 'Facturado SENIAT',
          sortFn: 'basic',
          cell: (info) => {
            const b = info.row.original;
            const docsCount = (b.facturasSeniat || []).filter(
              (f) => f && !f.anulada
            ).length;
            return (
              <div className="text-right whitespace-nowrap">
                <div className="text-xs font-bold text-slate-900 tabular-nums">
                  {formatUSD(b.totalFacturadoSeniatUsd)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {docsCount} {docsCount === 1 ? 'documento' : 'documentos'}
                </div>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'retenciones',
          header: 'Retenciones',
          cell: (info) => {
            const b = info.row.original;
            return (
              <div className="text-right whitespace-nowrap">
                <div className="text-xs font-semibold text-amber-800 tabular-nums">
                  {formatUSD(b.totalRetencionesUsd)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  IVA {formatUSD(b.totalRetencionesIvaUsd)} · ISLR{' '}
                  {formatUSD(b.totalRetencionesIslrUsd)}
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => Number(row.saldoPendienteUsd || 0), {
          id: 'saldoPendiente',
          header: 'Saldo Pendiente',
          sortFn: 'basic',
          cell: (info) => {
            const saldo = info.row.original.saldoPendienteUsd;
            return (
              <div
                className={cn(
                  'text-right text-xs font-bold tabular-nums whitespace-nowrap',
                  saldo > 0 ? 'text-amber-700' : 'text-emerald-700'
                )}
              >
                {formatUSD(saldo)}
              </div>
            );
          }
        }),
        actionsCol
      ]);
    }

    return columnHelper.columns([
      codeClientCol,
      stateCol,
      columnHelper.accessor((row) => Number(row.totalUsd || 0), {
        id: 'totalUsd',
        header: 'Total / Sin IVA',
        sortFn: 'basic',
        cell: (info) => {
          const b = info.row.original;
          return (
            <div className="text-right whitespace-nowrap">
              <div className="text-xs font-bold text-slate-900 tabular-nums">
                {formatUSD(b.totalUsd)}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                s/IVA {formatUSD(b.baseIngresoSinIvaUsd)}
              </div>
            </div>
          );
        }
      }),
      columnHelper.display({
        id: 'avanceCobro',
        header: 'Avance de Cobro',
        cell: (info) => {
          const b = info.row.original;
          const pct = Math.max(0, Math.min(100, Number(b.avanceCobroPct || 0)));
          return (
            <div className="min-w-[130px] max-w-[160px]">
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums whitespace-nowrap">
                <span className="font-semibold text-emerald-700">
                  {formatUSD(b.cobradoTotalUsd)}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {pct.toFixed(0)}%
                </span>
              </div>
              <svg
                viewBox="0 0 100 4"
                preserveAspectRatio="none"
                className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                aria-hidden="true"
              >
                <rect
                  x={0}
                  y={0}
                  width={pct}
                  height={4}
                  className="fill-emerald-600"
                />
              </svg>
            </div>
          );
        }
      }),
      columnHelper.accessor((row) => Number(row.saldoPendienteUsd || 0), {
        id: 'saldoMargen',
        header: 'Saldo CxC / Margen',
        sortFn: 'basic',
        cell: (info) => {
          const b = info.row.original;
          const hasMargin =
            !b.sinDesgloseHistorico && b.margenRealPct !== null;
          return (
            <div className="text-right whitespace-nowrap">
              <div
                className={cn(
                  'text-xs font-bold tabular-nums',
                  b.saldoPendienteUsd > 0 ? 'text-amber-700' : 'text-slate-600'
                )}
              >
                CxC {formatUSD(b.saldoPendienteUsd)}
              </div>
              {hasMargin ? (
                <div
                  className={cn(
                    'text-[11px] font-semibold tabular-nums',
                    (b.margenRealPct ?? 0) >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  )}
                >
                  Margen {(b.margenRealPct ?? 0).toFixed(1)}%
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">Sin desglose</div>
              )}
            </div>
          );
        }
      }),
      actionsCol
    ]);
  }, [canWriteFiscal, mode, onIssueInvoice, onOpenBudget]);

  const table = useTable(
    {
      features: budgetTableFeatures,
      data: budgets,
      columns,
      initialState: {
        sorting: [{ id: 'fechaEmision', desc: true }],
        pagination: { pageIndex: 0, pageSize: 25 }
      }
    },
    (state) => ({
      sorting: state.sorting,
      pagination: state.pagination
    })
  );

  useEffect(() => {
    table.setPageIndex(0);
  }, [
    filters.origin,
    filters.state,
    filters.onlyWithBalance,
    filters.onlyWithInvoices,
    filters.search,
    mode,
    table
  ]);

  const rows = table.getRowModel().rows;
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = budgets.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(budgets.length, (pageIndex + 1) * pageSize);

  const rightAlignedColIds = new Set([
    'totalUsd',
    'facturadoSeniat',
    'retenciones',
    'saldoPendiente',
    'saldoMargen',
    'acciones'
  ]);

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-0.5">
            {ORIGIN_PILLS.map((pill) => {
              const active = (filters.origin ?? 'ALL') === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() =>
                    onFiltersChange({ ...filters, origin: pill.key })
                  }
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search ?? ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder="Código, cliente, RIF, N° factura o control..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filtrar por estado"
            value={filters.state ?? 'ALL'}
            onChange={(e) =>
              onFiltersChange({ ...filters, state: e.target.value })
            }
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL">Todos los estados</option>
            {CANONICAL_BUDGET_STATES.map((st) => (
              <option key={st} value={st}>
                {BUDGET_STATE_META[st].label}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyWithBalance)}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  onlyWithBalance: e.target.checked
                })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Con saldo CxC
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyWithInvoices)}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  onlyWithInvoices: e.target.checked
                })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Con facturas SENIAT
          </label>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-6">
          {totalBudgetsCount === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Aún no hay presupuestos en la Cartera Maestra"
              description="Registra presupuestos nuevos o históricos para consolidar cobros de Tesorería, rentabilidad sin IVA y facturación fiscal SENIAT."
              action={
                canWriteBudget ? (
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={onNewBudget}
                  >
                    + Nuevo presupuesto
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Sin presupuestos para los filtros aplicados"
              description="Limpia los filtros de origen, estado o búsqueda para visualizar toda la cartera."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onFiltersChange({
                      origin: 'ALL',
                      state: 'ALL',
                      onlyWithBalance: false,
                      onlyWithInvoices: false,
                      search: ''
                    })
                  }
                >
                  Restablecer filtros
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr
                    key={hg.id}
                    className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {hg.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      const isRight = rightAlignedColIds.has(header.column.id);
                      return (
                        <th
                          key={header.id}
                          className={cn(
                            'py-2.5 px-3 whitespace-nowrap',
                            header.column.id === 'fechaEmision' && 'pl-5',
                            header.column.id === 'acciones' && 'pr-5',
                            isRight && 'text-right'
                          )}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={cn(
                                'inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900',
                                isRight && 'ml-auto'
                              )}
                            >
                              <table.FlexRender header={header} />
                              {sorted ? (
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

              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    onClick={() => onOpenBudget(row.original.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenBudget(row.original.id);
                      }
                    }}
                    className="group cursor-pointer transition-colors hover:bg-slate-50/90 focus-visible:bg-indigo-50/40 focus-visible:outline-none"
                  >
                    {row.getAllCells().map((cell) => {
                      const isRight = rightAlignedColIds.has(cell.column.id);
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'py-2.5 px-3 align-middle',
                            cell.column.id === 'fechaEmision' && 'pl-5',
                            cell.column.id === 'acciones' && 'pr-5',
                            isRight && 'text-right'
                          )}
                        >
                          <table.FlexRender cell={cell} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-200 bg-slate-50/50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="tabular-nums whitespace-nowrap">
              Mostrando {startRow}–{endRow} de {budgets.length} presupuestos
            </span>
            <div className="inline-flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={!table.getCanPreviousPage()}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => table.previousPage()}
              >
                Anterior
              </Button>
              <span className="px-2 font-medium text-slate-700 tabular-nums whitespace-nowrap">
                Pág. {pageIndex + 1} / {Math.max(1, table.getPageCount())}
              </span>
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
        </>
      )}
    </Card>
  );
}
