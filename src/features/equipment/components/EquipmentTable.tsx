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
  Cpu,
  Eye,
  Gauge,
  Plus,
  QrCode,
  Search
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  CANONICAL_EQUIPMENT_CRITICALITIES,
  CANONICAL_EQUIPMENT_STATUSES,
  EQUIPMENT_CRITICALITY_META,
  EQUIPMENT_STATUS_META,
  type EnrichedEquipmentRecord,
  type EquipmentCriticalityKey,
  type EquipmentFilterCriteria,
  type EquipmentOperationalStatus
} from '../equipmentViewModel';

export interface EquipmentTableProps {
  items: EnrichedEquipmentRecord[];
  totalInScopeCount: number;
  categories: string[];
  filters: EquipmentFilterCriteria;
  onFiltersChange: (next: EquipmentFilterCriteria) => void;
  selectedIds: Set<string>;
  onToggleSelectId: (id: string) => void;
  onToggleSelectAllVisible: (visibleIds: string[], selectAll: boolean) => void;
  onClearSelection: () => void;
  canManageEquipment: boolean;
  canRecordReadings: boolean;
  onOpenDetail: (equipmentId: string) => void;
  onOpenNewEquipment: () => void;
  onOpenReadingModal: (equipment: EnrichedEquipmentRecord) => void;
  onOpenSingleQrModal: (equipment: EnrichedEquipmentRecord) => void;
}

const equipmentTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<typeof equipmentTableFeatures, EnrichedEquipmentRecord>();

const STATUS_PILLS: Array<{ key: 'ALL' | EquipmentOperationalStatus; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'OPERATIVO', label: 'Operativos' },
  { key: 'CON_FALLA', label: 'Con falla' },
  { key: 'EN_MANTENIMIENTO', label: 'En mant.' },
  { key: 'FUERA_DE_SERVICIO', label: 'Fuera serv.' },
  { key: 'BAJA', label: 'De baja' }
];

export function EquipmentTable({
  items,
  totalInScopeCount,
  categories,
  filters,
  onFiltersChange,
  selectedIds,
  onToggleSelectId,
  onToggleSelectAllVisible,
  onClearSelection,
  canManageEquipment,
  canRecordReadings,
  onOpenDetail,
  onOpenNewEquipment,
  onOpenReadingModal,
  onOpenSingleQrModal
}: EquipmentTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('codigo', {
          id: 'tagEquipo',
          header: 'Tag / Equipo',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const eq = info.row.original;
            const checked = selectedIds.has(eq.id);
            return (
              <div className="flex items-start gap-2.5 min-w-0 max-w-[270px]">
                <input
                  type="checkbox"
                  aria-label={`Seleccionar ${eq.codigo} para QR`}
                  checked={checked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleSelectId(eq.id)}
                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                      {eq.codigo}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 truncate">{eq.nombre}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                    <span>{eq.marcaModelo}</span>
                    {eq.serie && (
                      <span className="tabular-nums whitespace-nowrap"> · S/N {eq.serie}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor('sedeNombre', {
          id: 'sedeArea',
          header: 'Sede / Área',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const eq = info.row.original;
            return (
              <div className="min-w-0 max-w-[210px]">
                <div className="text-xs font-medium text-slate-800 truncate">{eq.sedeNombre}</div>
                <div className="text-[11px] text-slate-500 truncate">{eq.areaNombre}</div>
              </div>
            );
          }
        }),
        columnHelper.accessor('categoria', {
          id: 'categoria',
          header: 'Categoría',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const eq = info.row.original;
            return (
              <div className="min-w-0 max-w-[190px]">
                <div className="text-xs text-slate-700 truncate">{eq.categoria}</div>
                {eq.subcategoria && (
                  <div className="text-[11px] text-slate-400 truncate">{eq.subcategoria}</div>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor('statusKey', {
          id: 'estadoCriticidad',
          header: 'Estado / Criticidad',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const eq = info.row.original;
            const stMeta = EQUIPMENT_STATUS_META[eq.statusKey];
            const crMeta = EQUIPMENT_CRITICALITY_META[eq.criticalityKey];
            return (
              <div className="flex flex-col items-start gap-1 whitespace-nowrap">
                <Badge variant={stMeta.badgeVariant}>{stMeta.shortLabel}</Badge>
                <Badge variant={crMeta.badgeVariant}>{crMeta.shortLabel}</Badge>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.openWorkOrdersCount * 1000 + row.readingsCount, {
          id: 'otsLecturas',
          header: 'OTs / Lecturas',
          sortFn: 'basic',
          cell: (info) => {
            const eq = info.row.original;
            return (
              <div className="text-right tabular-nums whitespace-nowrap space-y-0.5">
                <div>
                  {eq.openWorkOrdersCount > 0 ? (
                    <Badge variant="warning" className="tabular-nums whitespace-nowrap">
                      {eq.openWorkOrdersCount} OT abierta{eq.openWorkOrdersCount === 1 ? '' : 's'}
                    </Badge>
                  ) : (
                    <span className="text-xs text-slate-400">0 OTs</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {eq.lastReading
                    ? `${eq.lastReading.valor} ${eq.lastReading.unidad}`
                    : `${eq.readingsCount} lect.`}
                </div>
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: (info) => {
            const eq = info.row.original;
            return (
              <div
                className="flex items-center justify-end gap-1 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => onOpenDetail(eq.id)}
                >
                  Ver 360°
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Sticker QR ${eq.codigo}`}
                  title="Sticker QR"
                  onClick={() => onOpenSingleQrModal(eq)}
                >
                  <QrCode className="h-3.5 w-3.5" />
                </Button>
                {canRecordReadings && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Registrar lectura ${eq.codigo}`}
                    title="Registrar lectura"
                    onClick={() => onOpenReadingModal(eq)}
                  >
                    <Gauge className="h-3.5 w-3.5 text-indigo-600" />
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [
      canRecordReadings,
      onOpenDetail,
      onOpenReadingModal,
      onOpenSingleQrModal,
      onToggleSelectId,
      selectedIds
    ]
  );

  const table = useTable(
    {
      features: equipmentTableFeatures,
      data: items,
      columns,
      initialState: { sorting: [], pagination: { pageIndex: 0, pageSize: 25 } }
    },
    (state) => ({ sorting: state.sorting, pagination: state.pagination })
  );

  useEffect(() => {
    table.setPageIndex(0);
  }, [filters.activeSedeId, filters.category, filters.criticality, filters.search, filters.status, table]);

  const rows = table.getRowModel().rows;
  const visibleIds = rows.map((r) => r.original.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = items.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(items.length, (pageIndex + 1) * pageSize);
  const rightAlignedCols = new Set(['otsLecturas', 'acciones']);

  const hasFilters =
    Boolean(filters.search?.trim()) ||
    (filters.status && filters.status !== 'ALL') ||
    (filters.criticality && filters.criticality !== 'ALL') ||
    (filters.category && filters.category !== 'ALL');

  const resetLocalFilters = () =>
    onFiltersChange({
      ...filters,
      search: '',
      status: 'ALL',
      criticality: 'ALL',
      category: 'ALL'
    });

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-0.5">
            {STATUS_PILLS.map((pill) => {
              const active = (filters.status ?? 'ALL') === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, status: pill.key })}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                    active ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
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
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder="Tag, nombre, marca, modelo o serial..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por categoría"
              value={filters.category ?? 'ALL'}
              onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
              className="h-8 max-w-[230px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todas las categorías</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select
              aria-label="Filtrar por criticidad"
              value={filters.criticality ?? 'ALL'}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  criticality: e.target.value as 'ALL' | EquipmentCriticalityKey
                })
              }
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todas las criticidades</option>
              {CANONICAL_EQUIPMENT_CRITICALITIES.map((cr) => (
                <option key={cr} value={cr}>{EQUIPMENT_CRITICALITY_META[cr].label}</option>
              ))}
            </select>

            {visibleIds.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap pl-1">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={(e) => onToggleSelectAllVisible(visibleIds, e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                <span>Seleccionar página QR</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-3">
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 tabular-nums whitespace-nowrap"
              >
                Quitar selección ({selectedIds.size})
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={resetLocalFilters}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-6">
          {totalInScopeCount === 0 ? (
            <EmptyState
              icon={<Cpu className="h-5 w-5" />}
              title="No hay equipos registrados en este alcance"
              description="Incorpora activos biomédicos, HVAC, gases medicinales o maquinaria industrial con su hoja de vida 360° y etiqueta QR."
              action={
                canManageEquipment ? (
                  <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={onOpenNewEquipment}>
                    Nuevo equipo
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="Sin activos para los filtros aplicados"
              description="Prueba limpiando los criterios de búsqueda, estado, categoría o criticidad."
              action={
                <Button variant="secondary" size="sm" onClick={resetLocalFilters}>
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
                {rows.map((row) => {
                  const isSelected = selectedIds.has(row.original.id);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onOpenDetail(row.original.id)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-slate-50/90',
                        isSelected && 'bg-indigo-50/40'
                      )}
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
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-500">
            <span className="tabular-nums whitespace-nowrap">
              Mostrando {startRow}–{endRow} de {items.length} {items.length === 1 ? 'activo' : 'activos'}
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
        </>
      )}
    </Card>
  );
}

export { CANONICAL_EQUIPMENT_STATUSES };
