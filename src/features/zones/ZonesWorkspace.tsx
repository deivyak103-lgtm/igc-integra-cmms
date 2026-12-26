import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Cpu,
  Download,
  LayoutGrid,
  Layers,
  List,
  Plus,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { toast } from 'sonner';
import type { CmmsAreaRecord } from '../../domain/cmms/cmmsCore';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import { Badge, Button, Card, KpiCard, PageHeader, Skeleton } from '../../shared/ui';
import { AreaQuickModal } from './components/AreaQuickModal';
import { DeleteZoneModal } from './components/DeleteZoneModal';
import { ZoneDetailDrawer } from './components/ZoneDetailDrawer';
import { ZoneFormModal } from './components/ZoneFormModal';
import { ZonesCardsGrid } from './components/ZonesCardsGrid';
import { ZonesTable } from './components/ZonesTable';
import {
  deleteZoneWithAudit,
  fetchZonesWorkspaceBundle,
  notifyGlobalZonesChanged,
  removeSingleAreaFromZone,
  saveZoneRecord,
  upsertSingleAreaInZone,
  type ZoneUpsertInput,
  type ZonesWorkspaceDataBundle
} from './zonesRepository';
import {
  buildZonesExportSheets,
  canUserManageZones,
  computeZonesKpis,
  enrichZonesWithOperationalStats,
  filterZones,
  type EnrichedZoneRecord,
  type ZoneFilterCriteria
} from './zonesViewModel';

export interface ZonesWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActiva?: string | null;
  selectedZoneId?: string | null;
  usuarioActivo?: {
    uid?: string;
    nombre?: string;
    email?: string;
    rol?: string;
    [key: string]: unknown;
  } | null;
  currentUser?: { rol?: string; [key: string]: unknown } | null;
  esCEO?: boolean;
  registrarAuditoriaBorrado?: (payload: Record<string, unknown>) => Promise<unknown>;
  onSedesChange?: () => Promise<unknown> | unknown;
  recargarSedesGlobales?: () => Promise<unknown> | unknown;
}

type ZonesViewMode = 'table' | 'cards';

export function ZonesWorkspace({
  sedeActivaId,
  sedeActiva,
  selectedZoneId,
  usuarioActivo,
  currentUser,
  esCEO = false,
  registrarAuditoriaBorrado,
  onSedesChange,
  recargarSedesGlobales
}: ZonesWorkspaceProps) {
  const activeRole =
    (typeof usuarioActivo?.rol === 'string' ? usuarioActivo.rol : null) ??
    (typeof currentUser?.rol === 'string' ? currentUser.rol : null);

  const canManageZones = useMemo(
    () => canUserManageZones(activeRole, Boolean(esCEO)),
    [activeRole, esCEO]
  );

  const globalActiveSedeId = sedeActivaId ?? selectedZoneId ?? sedeActiva ?? null;

  const [viewMode, setViewMode] = useUrlState<ZonesViewMode>('zview', 'table', {
    sanitize: (val) => (val === 'cards' ? 'cards' : 'table')
  });
  const [selectedZoneUrlId, setSelectedZoneUrlId] = useUrlState<string>('zone', '');

  const [bundle, setBundle] = useState<ZonesWorkspaceDataBundle>({
    zones: [],
    equipment: [],
    workOrders: []
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [filters, setFilters] = useState<ZoneFilterCriteria>({
    search: '',
    facilityType: 'ALL',
    onlyWithCriticalAreas: false
  });

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [zoneToEdit, setZoneToEdit] = useState<EnrichedZoneRecord | null>(null);
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [areaTargetZone, setAreaTargetZone] = useState<EnrichedZoneRecord | null>(null);
  const [areaToEdit, setAreaToEdit] = useState<CmmsAreaRecord | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [zoneToDelete, setZoneToDelete] = useState<EnrichedZoneRecord | null>(null);

  const loadData = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      const nextBundle = await fetchZonesWorkspaceBundle();
      setBundle(nextBundle);
      if (isManualRefresh) toast.success('Directorio de clientes y sedes actualizado.');
    } catch {
      toast.error('No fue posible cargar el directorio de sedes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const enrichedZones = useMemo(
    () => enrichZonesWithOperationalStats(bundle.zones, bundle.equipment, bundle.workOrders),
    [bundle.equipment, bundle.workOrders, bundle.zones]
  );

  const filteredZones = useMemo(
    () => filterZones(enrichedZones, { ...filters, activeSedeFilter: globalActiveSedeId }),
    [enrichedZones, filters, globalActiveSedeId]
  );

  const kpis = useMemo(() => computeZonesKpis(enrichedZones), [enrichedZones]);

  const activeDrawerZone = useMemo(
    () => (selectedZoneUrlId ? enrichedZones.find((z) => z.id === selectedZoneUrlId) ?? null : null),
    [enrichedZones, selectedZoneUrlId]
  );

  const syncAfterMutation = useCallback(async () => {
    const nextBundle = await fetchZonesWorkspaceBundle();
    setBundle(nextBundle);
    await notifyGlobalZonesChanged({ onSedesChange, recargarSedesGlobales });
  }, [onSedesChange, recargarSedesGlobales]);

  const handleOpenNewZone = useCallback(() => {
    if (!canManageZones) return;
    setZoneToEdit(null);
    setFormModalOpen(true);
  }, [canManageZones]);

  const handleOpenEditZone = useCallback(
    (zone: EnrichedZoneRecord) => {
      if (!canManageZones) return;
      setZoneToEdit(zone);
      setFormModalOpen(true);
    },
    [canManageZones]
  );

  const handleSaveZone = useCallback(
    async (existingZone: EnrichedZoneRecord | null, input: ZoneUpsertInput) => {
      const saved = await saveZoneRecord(existingZone, input);
      await syncAfterMutation();
      const savedId = typeof saved.id === 'string' ? saved.id : '';
      if (!existingZone && savedId) setSelectedZoneUrlId(savedId);
    },
    [setSelectedZoneUrlId, syncAfterMutation]
  );

  const handleOpenAddArea = useCallback(
    (zone: EnrichedZoneRecord) => {
      if (!canManageZones) return;
      setAreaTargetZone(zone);
      setAreaToEdit(null);
      setAreaModalOpen(true);
    },
    [canManageZones]
  );

  const handleOpenEditArea = useCallback(
    (zone: EnrichedZoneRecord, area: CmmsAreaRecord) => {
      if (!canManageZones) return;
      setAreaTargetZone(zone);
      setAreaToEdit(area);
      setAreaModalOpen(true);
    },
    [canManageZones]
  );

  const handleSaveSingleArea = useCallback(
    async (area: CmmsAreaRecord) => {
      if (!areaTargetZone) return;
      await upsertSingleAreaInZone(areaTargetZone, area);
      await syncAfterMutation();
    },
    [areaTargetZone, syncAfterMutation]
  );

  const handleRemoveSingleArea = useCallback(
    async (zone: EnrichedZoneRecord, area: CmmsAreaRecord) => {
      await removeSingleAreaFromZone(zone, area, {
        usuarioActivo: usuarioActivo ?? null,
        registrarAuditoria: registrarAuditoriaBorrado ?? null
      });
      await syncAfterMutation();
    },
    [registrarAuditoriaBorrado, syncAfterMutation, usuarioActivo]
  );

  const handleRequestDeleteZone = useCallback(
    (zone: EnrichedZoneRecord) => {
      if (!canManageZones) return;
      setZoneToDelete(zone);
      setDeleteModalOpen(true);
    },
    [canManageZones]
  );

  const handleConfirmDeleteZone = useCallback(
    async (zone: EnrichedZoneRecord) => {
      await deleteZoneWithAudit(zone, {
        usuarioActivo: usuarioActivo ?? null,
        registrarAuditoria: registrarAuditoriaBorrado ?? null
      });
      if (selectedZoneUrlId === zone.id) setSelectedZoneUrlId('');
      await syncAfterMutation();
    },
    [registrarAuditoriaBorrado, selectedZoneUrlId, setSelectedZoneUrlId, syncAfterMutation, usuarioActivo]
  );

  const handleExportExcel = useCallback(async () => {
    if (filteredZones.length === 0) {
      toast.info('No hay sedes visibles para exportar.');
      return;
    }
    try {
      setExporting(true);
      const sheets = buildZonesExportSheets(filteredZones);
      await exportSheetsToExcel(`IGC_Clientes_Sedes_NFPA99_${hoyCaracasISO()}`, sheets);
      toast.success('Libro Excel de Sedes y Áreas NFPA 99 exportado.');
    } catch {
      toast.error('Error al generar el archivo Excel.');
    } finally {
      setExporting(false);
    }
  }, [filteredZones]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Clientes, Sedes y Áreas"
        subtitle={`${kpis.totalZones} sedes registradas · Arquitectura adaptativa y clasificación NFPA 99`}
        badge={!canManageZones ? <Badge variant="neutral">Solo lectura</Badge> : undefined}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadData(true)}
            >
              Actualizar
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              disabled={filteredZones.length === 0}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>
            {canManageZones && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenNewZone}
              >
                Nueva sede
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="Clientes / Sedes Activas"
          value={kpis.totalZones}
          subtext={<span className="tabular-nums whitespace-nowrap">{kpis.hospitalZonesCount} hospitalarias / clínicas</span>}
          icon={<Building2 className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Áreas y Espacios"
          value={kpis.totalAreas}
          subtext="Pisos, quirófanos, salas técnicas y naves"
          icon={<Layers className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Áreas Críticas NFPA 99"
          value={kpis.criticalAreasCount}
          delta={
            kpis.criticalAreasCount > 0
              ? { label: 'Cat. 1–2', tone: 'negative' }
              : { label: 'Controlado', tone: 'neutral' }
          }
          subtext="Soporte de vida y atención aguda"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Activos y OTs en Sedes"
          value={`${kpis.totalEquipmentCount} eq.`}
          delta={
            kpis.openWorkOrdersCount > 0
              ? { label: `${kpis.openWorkOrdersCount} OTs abiertas`, tone: 'negative' }
              : { label: '0 OTs abiertas', tone: 'positive' }
          }
          subtext={
            <span className="tabular-nums whitespace-nowrap">
              {kpis.totalEquipmentCount} equipos · {kpis.openWorkOrdersCount} OTs abiertas
            </span>
          }
          icon={<Cpu className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <List className="h-3.5 w-3.5" />
            <span>Tabla de Sedes</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'cards' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Vista Tarjetas</span>
          </button>
        </div>

        {globalActiveSedeId && String(globalActiveSedeId).toUpperCase() !== 'TODAS' && (
          <span className="text-xs text-slate-500">
            Priorizando la sede activa seleccionada en la barra superior.
          </span>
        )}
      </div>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : viewMode === 'table' ? (
        <ZonesTable
          zones={filteredZones}
          totalZonesCount={enrichedZones.length}
          filters={filters}
          onFiltersChange={setFilters}
          activeSedeFilter={globalActiveSedeId}
          canManageZones={canManageZones}
          onOpenZone={(zoneId) => setSelectedZoneUrlId(zoneId)}
          onEditZone={handleOpenEditZone}
          onNewZone={handleOpenNewZone}
        />
      ) : (
        <ZonesCardsGrid
          zones={filteredZones}
          filters={filters}
          onFiltersChange={setFilters}
          activeSedeFilter={globalActiveSedeId}
          canManageZones={canManageZones}
          onOpenZone={(zoneId) => setSelectedZoneUrlId(zoneId)}
          onEditZone={handleOpenEditZone}
        />
      )}

      <ZoneDetailDrawer
        zone={activeDrawerZone}
        open={Boolean(activeDrawerZone)}
        onOpenChange={(open) => {
          if (!open) setSelectedZoneUrlId('');
        }}
        canManageZones={canManageZones}
        onEditZone={handleOpenEditZone}
        onDeleteZone={handleRequestDeleteZone}
        onAddArea={handleOpenAddArea}
        onEditArea={handleOpenEditArea}
        onRemoveArea={handleRemoveSingleArea}
      />

      <ZoneFormModal
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        zoneToEdit={zoneToEdit}
        onSaveZone={handleSaveZone}
      />

      <AreaQuickModal
        open={areaModalOpen}
        onOpenChange={setAreaModalOpen}
        zoneName={areaTargetZone?.nombre ?? ''}
        zoneCode={areaTargetZone?.codigo ?? 'SEDE'}
        facilityType={areaTargetZone?.facilityType ?? 'HOSPITAL_CLINICA'}
        areaToEdit={areaToEdit}
        onSaveArea={handleSaveSingleArea}
      />

      <DeleteZoneModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        zone={zoneToDelete}
        onConfirmDelete={handleConfirmDeleteZone}
      />
    </div>
  );
}

export default ZonesWorkspace;
