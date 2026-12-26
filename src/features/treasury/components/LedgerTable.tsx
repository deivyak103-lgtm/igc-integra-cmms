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
  ArrowLeftRight,
  ArrowUpDown,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search
} from 'lucide-react';
import { formatRate, formatUSD, formatVES } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  EmptyState
} from '../../../shared/ui';
import type {
  LedgerFilterCriteria,
  LedgerPeriodKey,
  MovementTypeKey,
  TreasuryAccountComputed,
  TreasuryMovementRecord
} from '../treasuryViewModel';

export interface LedgerTableProps {
  movements: TreasuryMovementRecord[];
  accounts: TreasuryAccountComputed[];
  filters: LedgerFilterCriteria;
  onFiltersChange: (next: LedgerFilterCriteria) => void;
  canWriteTreasury: boolean;
  onReverseMovement: (movement: TreasuryMovementRecord) => void;
  onOpenAccount?: (accountId: string) => void;
}

const ledgerFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic
  }
});

const columnHelper = createColumnHelper<typeof ledgerFeatures, TreasuryMovementRecord>();

const TYPE_META: Record<
  MovementTypeKey,
  { label: string; badge: BadgeVariant }
> = {
  INGRESO: { label: 'Ingreso', badge: 'success' },
  EGRESO: { label: 'Egreso', badge: 'danger' },
  TRANSFERENCIA: { label: 'Transferencia', badge: 'sky' },
  SALDO_INICIAL: { label: 'Saldo inicial', badge: 'indigo' }
};

export function LedgerTable({
  movements,
  accounts,
  filters,
  onFiltersChange,
  canWriteTreasury,
  onReverseMovement,
  onOpenAccount
}: LedgerTableProps) {
  const accountMap = useMemo(() => {
    const map = new Map<string, TreasuryAccountComputed>();
    for (const acc of accounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [accounts]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('fecha', {
          id: 'fecha',
          header: 'Fecha',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const row = info.row.original;
            return (
              <span
                className={cn(
                  'text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap',
                  row.anulado && 'line-through text-slate-400'
                )}
              >
                {row.fecha || '—'}
              </span>
            );
          }
        }),
        columnHelper.accessor('concepto', {
          id: 'concepto',
          header: 'Concepto / Categoría',
          enableSorting: false,
          cell: (info) => {
            const m = info.row.original;
            return (
              <div className="min-w-0 max-w-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={cn(
                      'text-xs font-semibold text-slate-900 truncate',
                      m.anulado && 'line-through text-slate-400'
                    )}
                  >
                    {m.concepto}
                  </span>
                  {m.anulado && <Badge variant="danger">Anulado</Badge>}
                  {m.vinculadoPresupuesto && m.presupuestoCodigo && (
                    <Badge variant="indigo">{m.presupuestoCodigo}</Badge>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {[
                    m.categoria,
                    m.clienteNombre,
                    m.anulado && m.motivoAnulacion
                      ? `Motivo: ${m.motivoAnulacion}`
                      : null
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Asiento contable'}
                </p>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'cuenta',
          header: 'Cuenta',
          cell: (info) => {
            const m = info.row.original;
            const orig = accountMap.get(m.cuentaId);
            const dest = m.cuentaDestinoId
              ? accountMap.get(m.cuentaDestinoId)
              : undefined;

            return (
              <div className="min-w-0 max-w-[210px] text-xs">
                {onOpenAccount && orig ? (
                  <button
                    type="button"
                    onClick={() => onOpenAccount(orig.id)}
                    className="font-medium text-slate-800 hover:text-indigo-600 truncate block max-w-full text-left"
                  >
                    {orig.nombre}
                  </button>
                ) : (
                  <span className="font-medium text-slate-700 truncate block">
                    {orig?.nombre || m.cuentaId}
                  </span>
                )}
                {m.tipo === 'TRANSFERENCIA' && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-sky-700 truncate max-w-full">
                    <ArrowLeftRight className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {dest?.nombre || m.cuentaDestinoId || 'Destino'}
                    </span>
                  </span>
                )}
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'tipoRef',
          header: 'Tipo / Ref.',
          cell: (info) => {
            const m = info.row.original;
            const meta = TYPE_META[m.tipo] ?? {
              label: m.tipo,
              badge: 'neutral' as BadgeVariant
            };
            return (
              <div className="space-y-0.5 whitespace-nowrap">
                <Badge variant={m.anulado ? 'neutral' : meta.badge}>
                  {meta.label}
                </Badge>
                {m.referencia && (
                  <p className="text-[11px] text-slate-500 tabular-nums truncate max-w-[120px]">
                    Ref: {m.referencia}
                  </p>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => Number(row.equivalenteUsd || 0), {
          id: 'monto',
          header: 'Monto y Tasa BCV',
          sortFn: 'basic',
          cell: (info) => {
            const m = info.row.original;
            const sign =
              m.tipo === 'EGRESO' ? '-' : m.tipo === 'INGRESO' ? '+' : '';
            const nativeFormatted =
              m.moneda === 'BS'
                ? formatVES(m.montoOriginal)
                : formatUSD(m.montoOriginal);
            const hasBs =
              m.moneda === 'BS' ||
              (m.tipo === 'TRANSFERENCIA' && m.monedaDestino === 'BS');

            const toneClass = m.anulado
              ? 'line-through text-slate-400'
              : m.tipo === 'INGRESO'
              ? 'text-emerald-700'
              : m.tipo === 'EGRESO'
              ? 'text-rose-600'
              : 'text-slate-900';

            return (
              <div className="text-right space-y-0.5 whitespace-nowrap">
                <div
                  className={cn(
                    'text-xs font-bold tabular-nums whitespace-nowrap',
                    toneClass
                  )}
                >
                  {sign}
                  {nativeFormatted}
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    Eq. {formatUSD(m.equivalenteUsd)}
                  </span>
                  {hasBs && Number(m.tasaBcvAplicada) > 0 && (
                    <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 tabular-nums whitespace-nowrap">
                      BCV {formatRate(m.tasaBcvAplicada)}
                    </span>
                  )}
                </div>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: (info) => {
            const m = info.row.original;
            if (m.anulado || !canWriteTreasury) {
              return (
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {m.anulado ? 'Revertido' : '—'}
                </span>
              );
            }
            return (
              <Button
                variant="ghost"
                size="sm"
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => onReverseMovement(m)}
              >
                Revertir
              </Button>
            );
          }
        })
      ]),
    [accountMap, canWriteTreasury, onOpenAccount, onReverseMovement]
  );

  const table = useTable(
    {
      features: ledgerFeatures,
      data: movements,
      columns,
      initialState: {
        sorting: [{ id: 'fecha', desc: true }],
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
    filters.period,
    filters.type,
    filters.accountId,
    filters.includeAnnulled,
    filters.search,
    table
  ]);

  const rows = table.getRowModel().rows;
  const totalFiltered = movements.length;
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = totalFiltered === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(totalFiltered, (pageIndex + 1) * pageSize);

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Período del libro diario"
            value={filters.period ?? 'CURRENT_MONTH'}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                period: e.target.value as LedgerPeriodKey
              })
            }
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="CURRENT_MONTH">Mes en curso</option>
            <option value="LAST_30_DAYS">Últimos 30 días</option>
            <option value="QUARTER">Últimos 90 días</option>
            <option value="ALL">Todo el historial</option>
          </select>

          <select
            aria-label="Filtrar por tipo de movimiento"
            value={filters.type ?? 'ALL'}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                type: e.target.value as 'ALL' | MovementTypeKey
              })
            }
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="ALL">Todos los tipos</option>
            <option value="INGRESO">Ingresos / Abonos</option>
            <option value="EGRESO">Egresos / Costos</option>
            <option value="TRANSFERENCIA">Transferencias</option>
            <option value="SALDO_INICIAL">Saldos iniciales</option>
          </select>

          <select
            aria-label="Filtrar por cuenta"
            value={filters.accountId ?? 'ALL'}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                accountId: e.target.value
              })
            }
            className="h-8 max-w-[210px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="ALL">Todas las cuentas</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.nombre} ({acc.moneda})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={filters.includeAnnulled ?? true}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  includeAnnulled: e.target.checked
                })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Mostrar anulados
          </label>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:flex-initial">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.search ?? ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                search: e.target.value
              })
            }
            placeholder="Buscar concepto, ref, presupuesto..."
            className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No se encontraron movimientos para este filtro"
            description="Prueba cambiando el período a «Todo el historial» o limpiando los criterios de búsqueda."
            action={
              filters.period !== 'ALL' ||
              filters.type !== 'ALL' ||
              (filters.accountId && filters.accountId !== 'ALL') ||
              filters.search ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onFiltersChange({
                      period: 'ALL',
                      type: 'ALL',
                      accountId: 'ALL',
                      includeAnnulled: true,
                      search: ''
                    })
                  }
                >
                  Ver todo el historial
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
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
                      const sorted = header.column.getIsSorted();
                      const isRightAligned =
                        header.column.id === 'monto' ||
                        header.column.id === 'acciones';

                      return (
                        <th
                          key={header.id}
                          className={cn(
                            'py-2.5 px-3 whitespace-nowrap',
                            header.column.id === 'fecha' && 'pl-5',
                            header.column.id === 'acciones' && 'pr-5',
                            isRightAligned && 'text-right'
                          )}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={cn(
                                'inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900',
                                isRightAligned && 'ml-auto'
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
                    className={cn(
                      'transition-colors hover:bg-slate-50/80',
                      row.original.anulado && 'bg-slate-50/50'
                    )}
                  >
                    {row.getAllCells().map((cell) => {
                      const isRightAligned =
                        cell.column.id === 'monto' ||
                        cell.column.id === 'acciones';
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'py-2.5 px-3 align-middle',
                            cell.column.id === 'fecha' && 'pl-5',
                            cell.column.id === 'acciones' && 'pr-5',
                            isRightAligned && 'text-right'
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
              Mostrando {startRow}–{endRow} de {totalFiltered} movimientos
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
