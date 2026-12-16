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
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert
} from 'lucide-react';
import { FACILITY_TYPES, type FacilityTypeKey } from '../../../domain/cmms/cmmsCore';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  isZoneSelectedInGlobalHeader,
  type EnrichedZoneRecord,
  type ZoneFilterCriteria
} from '../zonesViewModel';

export interface ZonesTableProps {
  zones: EnrichedZoneRecord[];
  totalZonesCount: number;
  filters: ZoneFilterCriteria;
  onFiltersChange: (next: ZoneFilterCriteria) => void;
  activeSedeFilter?: string | null;
  canManageZones: boolean;
  onOpenZone: (zoneId: string) => void;
  onEditZone: (zone: EnrichedZoneRecord) => void;
  onNewZone: () => void;
}

const zoneTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic }
});

const columnHelper = createColumnHelper<typeof zoneTableFeatures, EnrichedZoneRecord>();

export const FACILITY_FILTER_PILLS: Array<{ key: 'ALL' | FacilityTypeKey; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'HOSPITAL_CLINICA', label: 'Hospital / Clínica' },
  { key: 'LABORATORIO_DIAGNOSTICO', label: 'Laboratorio' },
  { key: 'INDUSTRIA_PLANTA', label: 'Industria / Planta' },
  { key: 'COMERCIO_CORPORATIVO', label: 'Comercio / Edificio' }
];

export function ZonesTable({
  zones,
  totalZonesCount,
  filters,
  onFiltersChange,
  activeSedeFilter,
  canManageZones,
  onOpenZone,
  onEditZone,
  onNewZone
}: ZonesTableProps) {
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('nombre', {
          id: 'nombre',
          header: 'Cliente / Sede',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const z = info.row.original;
            const profile = FACILITY_TYPES[z.facilityType];
            const isGlobalActive = isZoneSelectedInGlobalHeader(z.id, activeSedeFilter);
            return (
              <div className="min-w-0 max-w-[270px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-slate-900 truncate">{z.nombre}</span>
                  {isGlobalActive && <Badge variant="indigo">Sede activa</Badge>}
                </div>
                <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                    {z.codigo}
                  </span>
                  {z.rifCliente && (
                    <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      · {z.rifCliente}
                    </span>
                  )}
                  <Badge variant={profile.badgeVariant}>{profile.shortLabel}</Badge>
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.ciudadEstado || row.direccionFiscal, {
          id: 'ubicacion',
          header: 'Ubicación / Contacto',
          sortFn: 'alphanumeric',
          cell: (info) => {
            const z = info.row.original;
            const locationText =
              [z.ciudadEstado, z.direccionFiscal].filter(Boolean).join(' · ') || 'Sin dirección fiscal';
            const contactText =
              [z.atencionContacto, z.telefonoCliente].filter(Boolean).join(' · ') ||
              z.emailCliente ||
              'Sin contacto asignado';
            return (
              <div className="min-w-0 max-w-[240px]">
                <div className="flex items-center gap-1 text-xs text-slate-700 truncate">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{locationText}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
                  <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate">{contactText}</span>
                </div>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.areasCount, {
          id: 'areasNfpa',
          header: 'Áreas / NFPA 99',
          sortFn: 'basic',
          cell: (info) => {
            const z = info.row.original;
            const hasCat1 = z.areas.some((a) => a.nfpaCategory === 'CAT_1');
            return (
              <div className="flex flex-col items-start gap-1 whitespace-nowrap">
                <span className="text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                  {z.areasCount} {z.areasCount === 1 ? 'área' : 'áreas'}
                </span>
                {z.criticalAreasCount > 0 ? (
                  <Badge variant={hasCat1 ? 'danger' : 'warning'}>
                    <ShieldAlert className="h-3 w-3" />
                    <span className="tabular-nums whitespace-nowrap">
                      {z.criticalAreasCount} crítica{z.criticalAreasCount === 1 ? '' : 's'} Cat. 1–2
                    </span>
                  </Badge>
                ) : (
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {FACILITY_TYPES[z.facilityType].requiresNfpa99 ? 'Sin áreas Cat. 1–2' : 'No aplica NFPA 99'}
                  </span>
                )}
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.equipmentCount, {
          id: 'equipos',
          header: 'Equipos',
          sortFn: 'basic',
          cell: (info) => {
            const count = info.row.original.equipmentCount;
            return (
              <div className="text-right tabular-nums whitespace-nowrap">
                <span className={cn('text-xs font-semibold', count > 0 ? 'text-slate-900' : 'text-slate-400')}>
                  {count}
                </span>
              </div>
            );
          }
        }),
        columnHelper.accessor((row) => row.openWorkOrdersCount, {
          id: 'otsAbiertas',
          header: 'OTs Abiertas',
          sortFn: 'basic',
          cell: (info) => {
            const openCount = info.row.original.openWorkOrdersCount;
            return (
              <div className="text-right tabular-nums whitespace-nowrap">
                {openCount > 0 ? (
                  <Badge variant="warning" className="tabular-nums whitespace-nowrap">
                    {openCount} abierta{openCount === 1 ? '' : 's'}
                  </Badge>
                ) : (
                  <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">0</span>
                )}
              </div>
            );
          }
        }),
        columnHelper.display({
          id: 'acciones',
          header: 'Acciones',
          cell: (info) => {
            const z = info.row.original;
            return (
              <div
                className="flex items-center justify-end gap-1.5 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => onOpenZone(z.id)}
                >
                  Ver 360°
                </Button>
                {canManageZones && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => onEditZone(z)}
                  >
                    Editar
                  </Button>
                )}
              </div>
            );
          }
        })
      ]),
    [activeSedeFilter, canManageZones, onEditZone, onOpenZone]
  );

  const table = useTable(
    {
      features: zoneTableFeatures,
      data: zones,
      columns,
      initialState: { sorting: [], pagination: { pageIndex: 0, pageSize: 25 } }
    },
    (state) => ({ sorting: state.sorting, pagination: state.pagination })
  );

  useEffect(() => {
    table.setPageIndex(0);
  }, [filters.facilityType, filters.onlyWithCriticalAreas, filters.search, table]);

  const rows = table.getRowModel().rows;
  const { pageIndex, pageSize } = table.state.pagination;
  const startRow = zones.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(zones.length, (pageIndex + 1) * pageSize);
  const rightAlignedCols = new Set(['equipos', 'otsAbiertas', 'acciones']);
  const hasActiveFilters =
    Boolean(filters.search?.trim()) ||
    (filters.facilityType && filters.facilityType !== 'ALL') ||
    Boolean(filters.onlyWithCriticalAreas);

  const resetFilters = () =>
    onFiltersChange({ ...filters, search: '', facilityType: 'ALL', onlyWithCriticalAreas: false });

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-0.5">
            {FACILITY_FILTER_PILLS.map((pill) => {
              const active = (filters.facilityType ?? 'ALL') === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, facilityType: pill.key })}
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
              placeholder="Cliente, sede, RIF o área interna..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyWithCriticalAreas)}
              onChange={(e) => onFiltersChange({ ...filters, onlyWithCriticalAreas: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Con áreas críticas NFPA 99 (Cat. 1–2)</span>
          </label>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {zones.length === 0 ? (
        <div className="p-6">
          {totalZonesCount === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No hay clientes o sedes registrados"
              description="Registra la primera instalación hospitalaria, laboratorio, planta industrial o edificio corporativo para organizar áreas técnicas, equipos y órdenes de trabajo."
              action={
                canManageZones ? (
                  <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={onNewZone}>
                    Nueva sede
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="Sin coincidencias para los filtros activos"
              description="Ajusta el término de búsqueda o el tipo de infraestructura para visualizar todas las sedes disponibles."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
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
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-slate-200 bg-slate-50/80">
                    {headerGroup.headers.map((header) => {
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
                  const isGlobalActive = isZoneSelectedInGlobalHeader(row.original.id, activeSedeFilter);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onOpenZone(row.original.id)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-slate-50/90',
                        isGlobalActive && 'bg-indigo-50/40'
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
              Mostrando {startRow}–{endRow} de {zones.length} {zones.length === 1 ? 'sede' : 'sedes'}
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
