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
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
  X
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import type {
  EnrichedStaffRecord,
  StaffFilterCriteria
} from '../resourcesViewModel';

export interface StaffTableProps {
  staff: EnrichedStaffRecord[];
  totalCount: number;
  specialties: string[];
  filters: StaffFilterCriteria;
  onFiltersChange: (next: StaffFilterCriteria) => void;
  canManageHr: boolean;
  onOpenDetail: (member: EnrichedStaffRecord) => void;
  onOpenEdit: (member: EnrichedStaffRecord) => void;
  onOpenNewStaff: () => void;
}

const staffTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const columnHelper = createColumnHelper<typeof staffTableFeatures, EnrichedStaffRecord>();

const STATUS_PILLS: ReadonlyArray<{
  key: 'ALL' | 'ACTIVO' | 'INACTIVO';
  label: string;
}> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'ACTIVO', label: 'Activos' },
  { key: 'INACTIVO', label: 'Inactivos' }
];

export function StaffTable({
  staff,
  totalCount,
  specialties,
  filters,
  onFiltersChange,
  canManageHr,
  onOpenDetail,
  onOpenEdit,
  onOpenNewStaff
}: StaffTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => `${row.nombre} ${row.cargo}`, {
          id: 'colaboradorCargo',
          header: 'Colaborador / Cargo',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const m = row.original;
            return (
              <div className="min-w-0 max-w-[240px]">
                <p className="text-xs font-semibold text-slate-900 truncate">{m.nombre}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {m.cargo}
                  {canManageHr && m.cedula ? ` · ${m.cedula}` : ''}
                </p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.especialidad, {
          id: 'especialidad',
          header: 'Especialidad',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const m = row.original;
            return (
              <div className="max-w-[220px] space-y-0.5">
                <p className="text-xs text-slate-700 truncate">{m.especialidad}</p>
                {m.certStatus !== 'SIN_CERTIFICACION' && (
                  <Badge variant={m.certBadgeVariant}>{m.certStatusLabel}</Badge>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => `${row.telefono} ${row.email}`, {
          id: 'contacto',
          header: 'Contacto',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const m = row.original;
            return (
              <div className="max-w-[200px]">
                <p className="text-xs text-slate-800 tabular-nums whitespace-nowrap">
                  {m.telefono || 'Sin teléfono'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{m.email || 'Sin correo'}</p>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.sedeNombre, {
          id: 'sedeAsignacion',
          header: 'Sede / Asignación',
          sortFn: 'alphanumeric',
          cell: ({ row }) => {
            const m = row.original;
            return (
              <div className="max-w-[190px]">
                <p className="text-xs font-medium text-slate-800 truncate">{m.sedeNombre}</p>
                {m.fechaIngreso && (
                  <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    Ingreso: {m.fechaIngreso}
                  </p>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.estadoLabel, {
          id: 'estado',
          header: 'Estado',
          sortFn: 'alphanumeric',
          cell: ({ row }) => (
            <Badge variant={row.original.isActive ? 'success' : 'neutral'}>
              {row.original.estadoLabel}
            </Badge>
          )
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: ({ row }) => {
            const m = row.original;
            return (
              <div
                className="flex items-center justify-end gap-1 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenDetail(m)}
                  aria-label={`Ver ficha de ${m.nombre}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Ver
                </Button>
                {canManageHr && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenEdit(m)}
                    aria-label={`Editar ${m.nombre}`}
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
    [canManageHr, onOpenDetail, onOpenEdit]
  );

  const table = useTable(
    {
      features: staffTableFeatures,
      data: staff,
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
  }, [filters.search, filters.specialty, filters.status, staff.length, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex } = table.state.pagination;
  const pageCount = table.getPageCount();

  const hasFilters =
    Boolean(filters.search?.trim()) ||
    Boolean(filters.specialty && filters.specialty !== 'ALL') ||
    Boolean(filters.status && filters.status !== 'ALL');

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
              placeholder="Buscar colaborador, cargo, especialidad o sede..."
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
              value={filters.specialty || 'ALL'}
              onChange={(e) => onFiltersChange({ ...filters, specialty: e.target.value })}
              aria-label="Filtrar por especialidad técnica"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[240px]"
            >
              <option value="ALL">Todas las especialidades</option>
              {specialties.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5">
              {STATUS_PILLS.map((pill) => {
                const active = (filters.status || 'ALL') === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => onFiltersChange({ ...filters, status: pill.key })}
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
            Mostrando <strong className="text-slate-800">{staff.length}</strong> de {totalCount}{' '}
            colaboradores
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ search: '', status: 'ALL', specialty: 'ALL' })
              }
              className="font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No hay registros de talento humano en esta vista"
          description="Ajusta los filtros o incorpora un nuevo colaborador técnico."
          action={
            canManageHr ? (
              <Button variant="primary" size="sm" onClick={onOpenNewStaff}>
                <Plus className="h-4 w-4" />
                Nuevo colaborador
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
