import React, { useEffect, useMemo } from 'react';
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  X
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import type {
  EnrichedSupplierRecord,
  SupplierFilterCriteria
} from '../resourcesViewModel';

export interface SuppliersTableProps {
  suppliers: EnrichedSupplierRecord[];
  totalCount: number;
  specialties: string[];
  filters: SupplierFilterCriteria;
  onFiltersChange: (next: SupplierFilterCriteria) => void;
  canManageSuppliers: boolean;
  onOpenDetail: (supplier: EnrichedSupplierRecord) => void;
  onOpenEdit: (supplier: EnrichedSupplierRecord) => void;
  onOpenNewSupplier: () => void;
}

const supplierTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const columnHelper = createColumnHelper<typeof supplierTableFeatures, EnrichedSupplierRecord>();

export function SuppliersTable({
  suppliers,
  totalCount,
  specialties,
  filters,
  onFiltersChange,
  canManageSuppliers,
  onOpenDetail,
  onOpenEdit,
  onOpenNewSupplier
}: SuppliersTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => `${row.razonSocial} ${row.rif}`, {
          id: 'proveedorRif',
          header: 'Proveedor / RIF',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const s = row.original;
            return (
              <div className="min-w-0 max-w-[260px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                    {s.codigo}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 tabular-nums whitespace-nowrap">
                    {s.rif}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 truncate">
                  {s.razonSocial}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.especialidad, {
          id: 'especialidad',
          header: 'Especialidad',
          sortFn: 'alphanumeric',
          cell: ({ row }) => (
            <div className="max-w-[220px]">
              <p className="text-xs text-slate-700 truncate">{row.original.especialidad}</p>
              <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                {row.original.linkedSkusCount} SKUs asociados
              </p>
            </div>
          )
        }),
        columnHelper.accessor((row) => row.atencionContacto, {
          id: 'contacto',
          header: 'Contacto',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const s = row.original;
            return (
              <div className="max-w-[200px]">
                <p className="text-xs font-medium text-slate-800 truncate">
                  {s.atencionContacto || 'Gerencia Comercial'}
                </p>
                <p className="text-[11px] text-slate-500 truncate tabular-nums">
                  {s.telefono || s.email || 'Sin teléfono'}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.calificacion, {
          id: 'condicionesRating',
          header: 'Condiciones / Rating',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const s = row.original;
            const isTop = s.calificacion.startsWith('A');
            return (
              <div className="max-w-[200px] space-y-0.5">
                <Badge variant={isTop ? 'indigo' : 'neutral'}>{s.calificacion}</Badge>
                <p className="text-[11px] text-slate-500 truncate">{s.condicionPago}</p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => (row.isActive ? 'Activo' : 'Inactivo'), {
          id: 'estado',
          header: 'Estado',
          sortFn: 'alphanumeric',
          cell: ({ row }) => (
            <Badge variant={row.original.isActive ? 'success' : 'neutral'}>
              {row.original.isActive ? 'Activo' : 'Inactivo'}
            </Badge>
          )
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: ({ row }) => {
            const s = row.original;
            return (
              <div
                className="flex items-center justify-end gap-1 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenDetail(s)}
                  aria-label={`Ver ${s.razonSocial}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Ver
                </Button>
                {canManageSuppliers && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenEdit(s)}
                    aria-label={`Editar ${s.razonSocial}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [canManageSuppliers, onOpenDetail, onOpenEdit]
  );

  const table = useTable(
    {
      features: supplierTableFeatures,
      data: suppliers,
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
  }, [filters.category, filters.onlyActive, filters.search, suppliers.length, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex } = table.state.pagination;
  const pageCount = table.getPageCount();

  const hasFilters =
    Boolean(filters.search?.trim()) ||
    Boolean(filters.category && filters.category !== 'ALL') ||
    Boolean(filters.onlyActive);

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
              placeholder="Buscar razón social, RIF, contacto o correo..."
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

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filters.category || 'ALL'}
              onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
              aria-label="Filtrar por especialidad del proveedor"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[250px]"
            >
              <option value="ALL">Todas las especialidades</option>
              {specialties.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={Boolean(filters.onlyActive)}
                onChange={(e) =>
                  onFiltersChange({ ...filters, onlyActive: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Solo activos</span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums whitespace-nowrap">
            Mostrando <strong className="text-slate-800">{suppliers.length}</strong> de{' '}
            {totalCount} proveedores
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ search: '', category: 'ALL', onlyActive: false })
              }
              className="font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {suppliers.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No se encontraron proveedores homologados"
          description="Ajusta los filtros o registra un nuevo aliado comercial en el directorio."
          action={
            canManageSuppliers ? (
              <Button variant="primary" size="sm" onClick={onOpenNewSupplier}>
                <Plus className="h-4 w-4" />
                Nuevo proveedor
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
                      const rightAlign = header.id === 'acciones';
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
                    onClick={() => onOpenDetail(row.original)}
                    className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={cn(
                          'px-3.5 py-2.5 align-middle',
                          cell.column.id === 'acciones' && 'text-right'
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
