import React, { useEffect, useMemo, useRef } from 'react';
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
  Download,
  Eye,
  EyeOff,
  Globe,
  Package,
  Pencil,
  Plus,
  Search,
  Upload
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  calcQuoteProfitability,
  computeProductUnitCostUsd,
  type CatalogFilterCriteria,
  type CatalogStatusFilter,
  type InternalCatalogProduct
} from '../catalogViewModel';

export interface CatalogSheetTableProps {
  products: InternalCatalogProduct[];
  allProductsCount: number;
  noPriceTotalCount: number;
  publishedTotalCount: number;
  categories: string[];
  filters: CatalogFilterCriteria;
  onFiltersChange: (next: CatalogFilterCriteria) => void;
  canWriteCatalog: boolean;
  importingExcel: boolean;
  exportingExcel: boolean;
  syncingPublic: boolean;
  onImportExcelFile: (file: File) => void;
  onExportExcel: () => void;
  onSyncPublic: () => void;
  onNewProduct: () => void;
  onEditProduct: (product: InternalCatalogProduct) => void;
  onTogglePublish: (product: InternalCatalogProduct) => void;
}

const sheetFeatures = tableFeatures({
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
  typeof sheetFeatures,
  InternalCatalogProduct
>();

export function CatalogSheetTable({
  products,
  allProductsCount,
  noPriceTotalCount,
  publishedTotalCount,
  categories,
  filters,
  onFiltersChange,
  canWriteCatalog,
  importingExcel,
  exportingExcel,
  syncingPublic,
  onImportExcelFile,
  onExportExcel,
  onSyncPublic,
  onNewProduct,
  onEditProduct,
  onTogglePublish
}: CatalogSheetTableProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('codigo', {
          id: 'codigo',
          header: 'Código / Equipo',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const p = info.row.original;
            return (
              <div className="min-w-0 max-w-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {p.codigo}
                  </span>
                  {p.marcaModelo && (
                    <span className="text-[11px] text-slate-500 truncate">
                      · {p.marcaModelo}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-800 truncate mt-0.5">
                  {p.nombre}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor('categoria', {
          id: 'categoria',
          header: 'Categoría',
          enableSorting: false,
          cell: (info) => (
            <span className="text-xs text-slate-600 truncate block max-w-[190px]">
              {info.row.original.categoria}
            </span>
          )
        }),
        columnHelper.accessor((row) => computeProductUnitCostUsd(row), {
          id: 'costoTotal',
          header: 'Costo + Flete',
          sortFn: 'basic',
          cell: (info) => {
            const p = info.row.original;
            const unitCost = computeProductUnitCostUsd(p);
            return (
              <div className="text-right whitespace-nowrap tabular-nums">
                <div className="text-xs font-semibold text-slate-800">
                  {formatUSD(unitCost)}
                </div>
                <div className="text-[11px] text-slate-400">
                  Base {formatUSD(p.costoCompraUSD ?? 0)} + Fl.{' '}
                  {formatUSD(p.costoFleteUSD ?? 0)}
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => Number(row.precioVentaUSD || 0), {
          id: 'precioVenta',
          header: 'Precio Venta',
          sortFn: 'basic',
          cell: (info) => {
            const price = Number(info.row.original.precioVentaUSD || 0);
            if (price <= 0) {
              return <Badge variant="warning">Sin precio ($0)</Badge>;
            }
            return (
              <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                {formatUSD(price)}
              </span>
            );
          }
        }),
        columnHelper.display({
          id: 'margenVitrina',
          header: 'Margen / Vitrina',
          cell: (info) => {
            const p = info.row.original;
            const prof = calcQuoteProfitability(
              [
                {
                  cantidad: 1,
                  precioUnitarioOfertaUSD: p.precioVentaUSD,
                  costoCompraUSD: p.costoCompraUSD,
                  costoFleteUSD: p.costoFleteUSD
                }
              ],
              0,
              false
            );
            return (
              <div className="text-right space-y-0.5 whitespace-nowrap">
                <div className="flex items-center justify-end gap-1.5">
                  <Badge variant={p.publicado ? 'success' : 'neutral'}>
                    {p.publicado ? 'Publicado' : 'Interno'}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Mk {prof.markupPct !== null ? `${prof.markupPct.toFixed(0)}%` : '—'} ·
                  Mg{' '}
                  {prof.realMarginPct !== null
                    ? `${prof.realMarginPct.toFixed(1)}%`
                    : '—'}
                </div>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: (info) => {
            const p = info.row.original;
            if (!canWriteCatalog) {
              return (
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  Solo lectura
                </span>
              );
            }
            return (
              <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => onEditProduct(p)}
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={
                    p.publicado ? (
                      <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-indigo-600" />
                    )
                  }
                  onClick={() => onTogglePublish(p)}
                >
                  {p.publicado ? 'Ocultar' : 'Publicar'}
                </Button>
              </div>
            );
          }
        })
      ]),
    [canWriteCatalog, onEditProduct, onTogglePublish]
  );

  const table = useTable(
    {
      features: sheetFeatures,
      data: products,
      columns,
      initialState: {
        sorting: [{ id: 'codigo', desc: false }],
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
  }, [filters.search, filters.category, filters.status, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = products.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(products.length, (pageIndex + 1) * pageSize);

  const rightCols = new Set([
    'costoTotal',
    'precioVenta',
    'margenVitrina',
    'acciones'
  ]);

  const statusPills: Array<{
    key: CatalogStatusFilter;
    label: string;
    count?: number;
  }> = [
    { key: 'ALL', label: 'Todos', count: allProductsCount },
    { key: 'PUBLISHED', label: 'Publicados', count: publishedTotalCount },
    {
      key: 'DRAFT',
      label: 'Borradores',
      count: Math.max(0, allProductsCount - publishedTotalCount)
    },
    { key: 'NO_PRICE', label: 'Sin precio ($0)', count: noPriceTotalCount }
  ];

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-0.5">
            {statusPills.map((pill) => {
              const active = (filters.status ?? 'ALL') === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() =>
                    onFiltersChange({ ...filters, status: pill.key })
                  }
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <span>{pill.label}</span>
                  {typeof pill.count === 'number' && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600 tabular-nums">
                      {pill.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canWriteCatalog && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportExcelFile(file);
                    e.target.value = '';
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={importingExcel}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Importar .xlsx
                </Button>
              </>
            )}

            <Button
              variant="secondary"
              size="sm"
              loading={exportingExcel}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={onExportExcel}
            >
              Exportar .xlsx
            </Button>

            {canWriteCatalog && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={syncingPublic}
                  leftIcon={<Globe className="h-3.5 w-3.5 text-indigo-600" />}
                  onClick={onSyncPublic}
                >
                  Sincronizar Vitrina
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={onNewProduct}
                >
                  Nuevo producto
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search ?? ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder="Buscar en sábana por código, nombre, marca o especificaciones..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filtrar sábana por categoría"
            value={filters.category ?? 'ALL'}
            onChange={(e) =>
              onFiltersChange({ ...filters, category: e.target.value })
            }
            className="h-8 max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL">Todas las categorías</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Package className="h-5 w-5" />}
            title="Sin equipos en esta vista de la sábana"
            description="Cambia los filtros activos o agrega un nuevo equipo al catálogo."
          />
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
                      const isRight = rightCols.has(header.column.id);
                      return (
                        <th
                          key={header.id}
                          className={cn(
                            'py-2.5 px-3 whitespace-nowrap',
                            header.column.id === 'codigo' && 'pl-5',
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
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {row.getAllCells().map((cell) => {
                      const isRight = rightCols.has(cell.column.id);
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'py-2.5 px-3 align-middle',
                            cell.column.id === 'codigo' && 'pl-5',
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
              Mostrando {startRow}–{endRow} de {products.length} equipos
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
