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
  Package,
  Pencil,
  Plus,
  Search,
  X
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import type {
  EnrichedKardexItem,
  KardexFilterCriteria,
  KardexStockStatusKey
} from '../resourcesViewModel';

export interface KardexTableProps {
  items: EnrichedKardexItem[];
  totalCount: number;
  categories: string[];
  filters: KardexFilterCriteria;
  onFiltersChange: (next: KardexFilterCriteria) => void;
  canManageKardex: boolean;
  onOpenDetail: (item: EnrichedKardexItem) => void;
  onOpenMovement: (item: EnrichedKardexItem) => void;
  onOpenEdit: (item: EnrichedKardexItem) => void;
  onOpenNewItem: () => void;
}

const kardexTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<typeof kardexTableFeatures, EnrichedKardexItem>();

const STOCK_PILLS: ReadonlyArray<{
  key: 'ALL' | KardexStockStatusKey;
  label: string;
}> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'AGOTADO', label: 'Agotado' },
  { key: 'CRITICO', label: 'Stock bajo' },
  { key: 'SALUDABLE', label: 'Saludable' }
];

export function KardexTable({
  items,
  totalCount,
  categories,
  filters,
  onFiltersChange,
  canManageKardex,
  onOpenDetail,
  onOpenMovement,
  onOpenEdit,
  onOpenNewItem
}: KardexTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => `${row.codigo} ${row.nombre}`, {
          id: 'skuRepuesto',
          header: 'SKU / Repuesto',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const it = row.original;
            return (
              <div className="min-w-0 max-w-[260px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                    {it.codigo}
                  </span>
                  <Badge variant="neutral">{it.tipoRecurso}</Badge>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 truncate">{it.nombre}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {it.ubicacionAlmacen} · {it.proveedorNombre}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.categoria, {
          id: 'categoria',
          header: 'Categoría',
          sortFn: 'alphanumeric',
          cell: ({ row }) => (
            <div className="max-w-[210px]">
              <p className="text-xs text-slate-700 truncate">{row.original.categoria}</p>
            </div>
          )
        }),
        columnHelper.accessor((row) => row.stockActual, {
          id: 'existencia',
          header: 'Existencia / Mín.',
          sortFn: 'basic',
          cell: ({ row }) => {
            const it = row.original;
            return (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {it.stockActual} {it.unidad}
                  </span>
                  <Badge variant={it.stockBadgeVariant}>{it.stockStatusLabel}</Badge>
                </div>
                <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                  Mínimo: {it.stockMinimo} {it.unidad}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.costoUnitarioCents, {
          id: 'costoUnitario',
          header: 'Costo Unit. USD',
          sortFn: 'basic',
          cell: ({ row }) => (
            <span className="text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
              {formatUSD(row.original.costoUnitarioUsd)}
            </span>
          )
        }),
        columnHelper.accessor((row) => row.valorizacionCents, {
          id: 'valorizacion',
          header: 'Valorización',
          sortFn: 'basic',
          cell: ({ row }) => (
            <span className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {formatUSD(row.original.valorizacionUsd)}
            </span>
          )
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: ({ row }) => {
            const it = row.original;
            return (
              <div
                className="flex items-center justify-end gap-1 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenDetail(it)}
                  aria-label={`Ver ${it.codigo}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Ver
                </Button>

                {canManageKardex && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenMovement(it)}
                      aria-label={`Registrar movimiento en ${it.codigo}`}
                    >
                      <ArrowDownUp className="h-3.5 w-3.5 text-indigo-600" />
                      Mov.
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenEdit(it)}
                      aria-label={`Editar ${it.codigo}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            );
          }
        })
      ]),
    [canManageKardex, onOpenDetail, onOpenEdit, onOpenMovement]
  );

  const table = useTable(
    {
      features: kardexTableFeatures,
      data: items,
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
  }, [filters.category, filters.lowOrOutOnly, filters.search, filters.stockStatus, items.length, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex } = table.state.pagination;
  const pageCount = table.getPageCount();

  const hasFilters =
    Boolean(filters.search?.trim()) ||
    Boolean(filters.category && filters.category !== 'ALL') ||
    Boolean(filters.stockStatus && filters.stockStatus !== 'ALL') ||
    Boolean(filters.lowOrOutOnly);

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[230px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder="Buscar SKU, repuesto, ubicación o proveedor..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, search: '' })}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.category || 'ALL'}
              onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
              aria-label="Filtrar por categoría de Kardex"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[230px]"
            >
              <option value="ALL">Todas las categorías</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5">
              {STOCK_PILLS.map((pill) => {
                const active =
                  !filters.lowOrOutOnly && (filters.stockStatus || 'ALL') === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() =>
                      onFiltersChange({
                        ...filters,
                        stockStatus: pill.key,
                        lowOrOutOnly: false
                      })
                    }
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors',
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
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums whitespace-nowrap">
            Mostrando <strong className="text-slate-800">{items.length}</strong> de {totalCount}{' '}
            ítems
            {filters.lowOrOutOnly ? ' (filtro Alertas de Stock activo)' : ''}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  search: '',
                  category: 'ALL',
                  stockStatus: 'ALL',
                  lowOrOutOnly: false
                })
              }
              className="font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No hay repuestos o materiales en esta vista"
          description="Ajusta los criterios de búsqueda o registra un nuevo SKU en el almacén Kardex."
          action={
            canManageKardex ? (
              <Button variant="primary" size="sm" onClick={onOpenNewItem}>
                <Plus className="h-4 w-4" />
                Nuevo ítem
              </Button>
            ) : undefined
          }
        />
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
                      const rightAlign =
                        header.id === 'costoUnitario' ||
                        header.id === 'valorizacion' ||
                        header.id === 'acciones';
                      return (
                        <th
                          key={header.id}
                          className={cn(
                            'px-3.5 py-2.5 whitespace-nowrap',
                            rightAlign && 'text-right'
                          )}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={cn(
                                'inline-flex items-center gap-1 hover:text-slate-900 transition-colors',
                                rightAlign && 'ml-auto'
                              )}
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
                    onClick={() => onOpenDetail(row.original)}
                    className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                  >
                    {row.getAllCells().map((cell) => {
                      const rightAlign =
                        cell.column.id === 'costoUnitario' ||
                        cell.column.id === 'valorizacion' ||
                        cell.column.id === 'acciones';
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-3.5 py-2.5 align-middle',
                            rightAlign && 'text-right'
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

          {pageCount > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600">
              <span className="tabular-nums whitespace-nowrap">
                Página <strong>{pageIndex + 1}</strong> de <strong>{pageCount}</strong>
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
        </>
      )}
    </Card>
  );
}
