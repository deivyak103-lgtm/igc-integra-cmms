import React from 'react';
import { Building2, Eye, MapPin, Pencil, Phone, Search } from 'lucide-react';
import { FACILITY_TYPES } from '../../../domain/cmms/cmmsCore';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Card, EmptyState } from '../../../shared/ui';
import {
  isZoneSelectedInGlobalHeader,
  type EnrichedZoneRecord,
  type ZoneFilterCriteria
} from '../zonesViewModel';
import { FACILITY_FILTER_PILLS } from './ZonesTable';

export interface ZonesCardsGridProps {
  zones: EnrichedZoneRecord[];
  filters: ZoneFilterCriteria;
  onFiltersChange: (next: ZoneFilterCriteria) => void;
  activeSedeFilter?: string | null;
  canManageZones: boolean;
  onOpenZone: (zoneId: string) => void;
  onEditZone: (zone: EnrichedZoneRecord) => void;
}

export function ZonesCardsGrid({
  zones,
  filters,
  onFiltersChange,
  activeSedeFilter,
  canManageZones,
  onOpenZone,
  onEditZone
}: ZonesCardsGridProps) {
  return (
    <div className="space-y-4">
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5">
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

        <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyWithCriticalAreas)}
              onChange={(e) => onFiltersChange({ ...filters, onlyWithCriticalAreas: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            <span>Con áreas críticas NFPA 99</span>
          </label>

          <div className="relative min-w-[220px] sm:max-w-xs w-full">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search ?? ''}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder="Cliente, sede, RIF o área..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {zones.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="Sin sedes para mostrar en vista de tarjetas"
          description="Ajusta los filtros activos o registra una nueva instalación."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {zones.map((z) => {
            const profile = FACILITY_TYPES[z.facilityType];
            const isGlobalActive = isZoneSelectedInGlobalHeader(z.id, activeSedeFilter);

            return (
              <Card
                key={z.id}
                onClick={() => onOpenZone(z.id)}
                className={cn(
                  'p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:border-slate-300 hover:shadow-sm',
                  isGlobalActive && 'ring-1 ring-indigo-500 border-indigo-400'
                )}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{z.nombre}</h3>
                      <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {z.codigo}
                        {z.rifCliente ? ` · ${z.rifCliente}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isGlobalActive && <Badge variant="indigo">Sede activa</Badge>}
                      <Badge variant={profile.badgeVariant}>{profile.shortLabel}</Badge>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {[z.ciudadEstado, z.direccionFiscal].filter(Boolean).join(' · ') || 'Sin dirección fiscal'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {[z.atencionContacto, z.telefonoCliente].filter(Boolean).join(' · ') || 'Sin contacto asignado'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs tabular-nums flex-wrap">
                    <span className="font-semibold text-slate-700 whitespace-nowrap">{z.areasCount} áreas</span>
                    {z.criticalAreasCount > 0 && (
                      <Badge variant="danger" className="tabular-nums">
                        {z.criticalAreasCount} NFPA 99
                      </Badge>
                    )}
                    <span className="text-slate-500 whitespace-nowrap">· {z.equipmentCount} eq.</span>
                    {z.openWorkOrdersCount > 0 && (
                      <Badge variant="warning" className="tabular-nums">
                        {z.openWorkOrdersCount} OTs
                      </Badge>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0 whitespace-nowrap"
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
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
