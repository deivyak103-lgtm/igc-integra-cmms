import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  Gauge,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { toast } from 'sonner';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { DEFAULT_CATALOGS } from '../../services/catalogsService';
import { readUrlParam, useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  Card,
  KpiCard,
  PageHeader,
  Skeleton
} from '../../shared/ui';
import { DeleteEquipmentModal } from './components/DeleteEquipmentModal';
import { EquipmentDetailDrawer } from './components/EquipmentDetailDrawer';
import { EquipmentFormModal } from './components/EquipmentFormModal';
import { EquipmentTable } from './components/EquipmentTable';
import { QrStickersPrintModal } from './components/QrStickersPrintModal';
import { ReadingFormModal } from './components/ReadingFormModal';
import {
  deleteEquipmentRecord,
  extractEquipmentCatalogLists,
  fetchEquipmentWorkspaceBundle,
  recordOperationalReading,
  saveEquipmentRecord,
  type EquipmentUpsertPayload,
  type EquipmentWorkspaceBundle,
  type ReadingCreatePayload
} from './equipmentRepository';
import {
  buildEquipmentExportSheets,
  canUserManageEquipment,
  canUserRecordReadings,
  computeEquipmentKpis,
  enrichEquipmentWithContext,
  filterEquipment,
  type EnrichedEquipmentRecord,
  type EquipmentFilterCriteria
} from './equipmentViewModel';

export interface EquipmentWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  sedeActiva?: string | null;
  selectedZoneId?: string | null;
  usuarioActivo?: Record<string, unknown> | null;
  currentUser?: Record<string, unknown> | null;
  esCEO?: boolean;
  registrarAuditoriaBorrado?: (
    payload: Record<string, unknown>
  ) => Promise<unknown>;
}

const INITIAL_BUNDLE: EquipmentWorkspaceBundle = {
  equipment: [],
  zones: [],
  workOrders: [],
  preventivePlans: [],
  catalogs: {
    clasificacion1Equipos: [...DEFAULT_CATALOGS.clasificacion1Equipos],
    clasificacion2Equipos: [...DEFAULT_CATALOGS.clasificacion2Equipos],
    estadosEquipo: [...DEFAULT_CATALOGS.estadosEquipo],
    criticidadesEquipo: [...DEFAULT_CATALOGS.criticidadesEquipo],
    unidadesLectura: [...DEFAULT_CATALOGS.unidadesLectura]
  }
};

export function EquipmentWorkspace({
  sedeActivaId,
  sedeActivaNombre,
  sedeActiva,
  selectedZoneId,
  usuarioActivo,
  currentUser,
  esCEO = false,
  registrarAuditoriaBorrado
}: EquipmentWorkspaceProps) {
  const effectiveUser = usuarioActivo ?? currentUser ?? null;

  const canManageEquipment = useMemo(
    () => canUserManageEquipment(effectiveUser, Boolean(esCEO)),
    [effectiveUser, esCEO]
  );

  const canRecordReadings = useMemo(
    () => canUserRecordReadings(effectiveUser, Boolean(esCEO)),
    [effectiveUser, esCEO]
  );

  const globalActiveSedeId =
    sedeActivaId ?? selectedZoneId ?? sedeActiva ?? 'TODAS';
  const isFilteredByGlobalSede =
    Boolean(globalActiveSedeId) &&
    String(globalActiveSedeId).trim().toUpperCase() !== 'TODAS' &&
    String(globalActiveSedeId).trim().toUpperCase() !== 'GLOBAL';

  const [selectedEqUrlId, setSelectedEqUrlId] = useUrlState<string>('eq', '');

  const [bundle, setBundle] =
    useState<EquipmentWorkspaceBundle>(INITIAL_BUNDLE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [filters, setFilters] = useState<EquipmentFilterCriteria>({
    search: '',
    status: 'ALL',
    criticality: 'ALL',
    category: 'ALL'
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [equipmentToEdit, setEquipmentToEdit] =
    useState<EnrichedEquipmentRecord | null>(null);

  const [readingModalOpen, setReadingModalOpen] = useState(false);
  const [readingTarget, setReadingTarget] =
    useState<EnrichedEquipmentRecord | null>(null);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrTargetItems, setQrTargetItems] = useState<EnrichedEquipmentRecord[]>(
    []
  );

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [equipmentToDelete, setEquipmentToDelete] =
    useState<EnrichedEquipmentRecord | null>(null);

  const loadData = useCallback(async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const nextBundle = await fetchEquipmentWorkspaceBundle();
      setBundle(nextBundle);

      if (isManual) {
        toast.success('Parque tecnológico actualizado.');
      }
    } catch {
      toast.error('No fue posible cargar el parque tecnológico.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    const onCatEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ listas?: Record<string, unknown> }>)
        ?.detail;
      if (detail?.listas) {
        setBundle((prev) => ({
          ...prev,
          catalogs: extractEquipmentCatalogLists(detail.listas)
        }));
      }
    };
    window.addEventListener('igc-catalogs-updated', onCatEvent);
    return () => window.removeEventListener('igc-catalogs-updated', onCatEvent);
  }, []);

  const enrichedEquipment = useMemo(
    () =>
      enrichEquipmentWithContext(
        bundle.equipment,
        bundle.zones,
        bundle.workOrders,
        bundle.preventivePlans
      ),
    [bundle.equipment, bundle.preventivePlans, bundle.workOrders, bundle.zones]
  );

  // Compatibilidad con deep-link de escaneo QR directo (?equipoId= o ?qr=)
  useEffect(() => {
    if (selectedEqUrlId || enrichedEquipment.length === 0) return;
    const legacyEqId = readUrlParam('equipoId');
    const qrTag = readUrlParam('qr');
    if (!legacyEqId && !qrTag) return;

    const matched = enrichedEquipment.find(
      (item) =>
        (legacyEqId && item.id === legacyEqId) ||
        (qrTag && item.codigo.toUpperCase() === qrTag.trim().toUpperCase())
    );
    if (matched) {
      setSelectedEqUrlId(matched.id);
    }
  }, [enrichedEquipment, selectedEqUrlId, setSelectedEqUrlId]);

  const scopedBySedeItems = useMemo(
    () =>
      filterEquipment(enrichedEquipment, {
        activeSedeId: globalActiveSedeId
      }),
    [enrichedEquipment, globalActiveSedeId]
  );

  const filteredItems = useMemo(
    () =>
      filterEquipment(enrichedEquipment, {
        ...filters,
        activeSedeId: globalActiveSedeId
      }),
    [enrichedEquipment, filters, globalActiveSedeId]
  );

  const kpis = useMemo(
    () => computeEquipmentKpis(scopedBySedeItems),
    [scopedBySedeItems]
  );

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(bundle.catalogs.clasificacion1Equipos);
    for (const eq of scopedBySedeItems) {
      if (eq.categoria) set.add(eq.categoria);
    }
    return Array.from(set);
  }, [bundle.catalogs.clasificacion1Equipos, scopedBySedeItems]);

  const activeDrawerEquipment = useMemo(() => {
    if (!selectedEqUrlId) return null;
    return (
      enrichedEquipment.find((item) => item.id === selectedEqUrlId) ?? null
    );
  }, [enrichedEquipment, selectedEqUrlId]);

  const handleToggleSelectId = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleSelectAllVisible = useCallback(
    (visibleIds: string[], selectAll: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of visibleIds) {
          if (selectAll) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
    []
  );

  const handleClearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleOpenNewEquipment = useCallback(() => {
    if (!canManageEquipment) return;
    setEquipmentToEdit(null);
    setFormModalOpen(true);
  }, [canManageEquipment]);

  const handleOpenEditEquipment = useCallback(
    (equipment: EnrichedEquipmentRecord) => {
      if (!canManageEquipment) return;
      setEquipmentToEdit(equipment);
      setFormModalOpen(true);
    },
    [canManageEquipment]
  );

  const handleSaveEquipment = useCallback(
    async (
      payload: EquipmentUpsertPayload,
      existingRawDoc?: Record<string, unknown> | null
    ) => {
      const saved = await saveEquipmentRecord(
        payload,
        existingRawDoc,
        effectiveUser
      );
      const nextBundle = await fetchEquipmentWorkspaceBundle();
      setBundle(nextBundle);
      const savedId = typeof saved.id === 'string' ? saved.id : '';
      if (!existingRawDoc && savedId) {
        setSelectedEqUrlId(savedId);
      }
    },
    [effectiveUser, setSelectedEqUrlId]
  );

  const handleOpenReadingModal = useCallback(
    (equipment: EnrichedEquipmentRecord) => {
      if (!canRecordReadings) return;
      setReadingTarget(equipment);
      setReadingModalOpen(true);
    },
    [canRecordReadings]
  );

  const handleSubmitReading = useCallback(
    async (equipmentId: string, payload: ReadingCreatePayload) => {
      await recordOperationalReading(equipmentId, payload, effectiveUser);
      const nextBundle = await fetchEquipmentWorkspaceBundle();
      setBundle(nextBundle);
    },
    [effectiveUser]
  );

  const handleOpenSingleQr = useCallback(
    (equipment: EnrichedEquipmentRecord) => {
      setQrTargetItems([equipment]);
      setQrModalOpen(true);
    },
    []
  );

  const handleOpenBatchQr = useCallback(() => {
    const batch =
      selectedIds.size > 0
        ? enrichedEquipment.filter((item) => selectedIds.has(item.id))
        : filteredItems;

    if (batch.length === 0) {
      toast.info('No hay activos disponibles para generar stickers QR.');
      return;
    }
    setQrTargetItems(batch);
    setQrModalOpen(true);
  }, [enrichedEquipment, filteredItems, selectedIds]);

  const handleRequestDelete = useCallback(
    (equipment: EnrichedEquipmentRecord) => {
      if (!canManageEquipment) return;
      setEquipmentToDelete(equipment);
      setDeleteModalOpen(true);
    },
    [canManageEquipment]
  );

  const handleConfirmDelete = useCallback(
    async (equipment: EnrichedEquipmentRecord) => {
      await deleteEquipmentRecord(
        equipment,
        effectiveUser,
        registrarAuditoriaBorrado ?? null
      );
      setSelectedIds((prev) => {
        if (!prev.has(equipment.id)) return prev;
        const next = new Set(prev);
        next.delete(equipment.id);
        return next;
      });
      if (selectedEqUrlId === equipment.id) {
        setSelectedEqUrlId('');
      }
      const nextBundle = await fetchEquipmentWorkspaceBundle();
      setBundle(nextBundle);
    },
    [
      effectiveUser,
      registrarAuditoriaBorrado,
      selectedEqUrlId,
      setSelectedEqUrlId
    ]
  );

  const handleExportExcel = useCallback(async () => {
    if (filteredItems.length === 0) {
      toast.info('No hay activos visibles para exportar.');
      return;
    }
    try {
      setExporting(true);
      const sheets = buildEquipmentExportSheets(filteredItems);
      await exportSheetsToExcel(
        `IGC_Parque_Tecnologico_${hoyCaracasISO()}`,
        sheets
      );
      toast.success(
        'Libro Excel exportado (Parque Tecnológico e Historial de Lecturas).'
      );
    } catch {
      toast.error('Error al generar el archivo Excel.');
    } finally {
      setExporting(false);
    }
  }, [filteredItems]);

  const sedeSubtitleLabel = isFilteredByGlobalSede
    ? sedeActivaNombre && sedeActivaNombre !== 'Todas las Sedes Consolidado'
      ? `Sede activa: ${sedeActivaNombre}`
      : scopedBySedeItems[0]?.sedeNombre
      ? `Sede activa: ${scopedBySedeItems[0].sedeNombre}`
      : 'Filtrado por sede activa'
    : 'Consolidado todas las sedes';

  const roleBadge = !canManageEquipment ? (
    canRecordReadings ? (
      <Badge variant="sky">Lectura y bitácora operativa</Badge>
    ) : (
      <Badge variant="neutral">Solo lectura</Badge>
    )
  ) : undefined;

  return (
    <div className={cn('space-y-4', qrModalOpen && 'print:hidden')}>
      <PageHeader
        title="Parque Tecnológico y QR"
        subtitle={`${kpis.totalEquipment} activos registrados · Hojas de vida 360° y etiquetas QR · ${sedeSubtitleLabel}`}
        badge={roleBadge}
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
              disabled={filteredItems.length === 0 && selectedIds.size === 0}
              leftIcon={<QrCode className="h-3.5 w-3.5" />}
              onClick={handleOpenBatchQr}
            >
              Imprimir QR ({selectedIds.size > 0 ? selectedIds.size : 'Todos'})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              disabled={filteredItems.length === 0}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>
            {canManageEquipment && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenNewEquipment}
              >
                Nuevo equipo
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="Activos Registrados"
          value={kpis.totalEquipment}
          subtext={<span className="truncate block">{sedeSubtitleLabel}</span>}
          icon={<Cpu className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Disponibilidad Operativa"
          value={`${kpis.operationalPct}%`}
          delta={{
            label: `${kpis.operationalCount} operativos`,
            tone: kpis.operationalPct >= 85 ? 'positive' : 'neutral'
          }}
          subtext="Activos en servicio normal"
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Críticos / Con Falla"
          value={kpis.criticalOrFaultCount}
          delta={
            kpis.criticalOrFaultCount > 0
              ? { label: 'Atención prioritaria', tone: 'negative' }
              : { label: 'Sin alertas', tone: 'positive' }
          }
          subtext="NFPA 99 Cat. 1 o fuera de servicio"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="OTs y Lecturas"
          value={`${kpis.withOpenOtsCount} con OT`}
          delta={{
            label: `${kpis.totalReadingsCount} lecturas`,
            tone: 'neutral'
          }}
          subtext={
            <span className="tabular-nums whitespace-nowrap">
              {kpis.withOpenOtsCount} con OT abierta · {kpis.totalReadingsCount}{' '}
              lecturas
            </span>
          }
          icon={<Gauge className="h-4 w-4" />}
        />
      </div>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : (
        <EquipmentTable
          items={filteredItems}
          totalInScopeCount={scopedBySedeItems.length}
          categories={categoryOptions}
          filters={filters}
          onFiltersChange={setFilters}
          selectedIds={selectedIds}
          onToggleSelectId={handleToggleSelectId}
          onToggleSelectAllVisible={handleToggleSelectAllVisible}
          onClearSelection={handleClearSelection}
          canManageEquipment={canManageEquipment}
          canRecordReadings={canRecordReadings}
          onOpenDetail={(eqId) => setSelectedEqUrlId(eqId)}
          onOpenNewEquipment={handleOpenNewEquipment}
          onOpenReadingModal={handleOpenReadingModal}
          onOpenSingleQrModal={handleOpenSingleQr}
        />
      )}

      <EquipmentDetailDrawer
        equipment={activeDrawerEquipment}
        open={Boolean(activeDrawerEquipment)}
        onOpenChange={(open) => {
          if (!open) setSelectedEqUrlId('');
        }}
        canManageEquipment={canManageEquipment}
        canRecordReadings={canRecordReadings}
        onEditEquipment={handleOpenEditEquipment}
        onDeleteEquipment={handleRequestDelete}
        onRecordReading={handleOpenReadingModal}
        onPrintStickerQr={handleOpenSingleQr}
      />

      <EquipmentFormModal
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        equipmentToEdit={equipmentToEdit}
        zones={bundle.zones}
        defaultSedeId={isFilteredByGlobalSede ? globalActiveSedeId : null}
        nextSuggestedNumber={enrichedEquipment.length + 1}
        catalogs={bundle.catalogs}
        onCatalogsUpdated={(rawLists) =>
          setBundle((prev) => ({
            ...prev,
            catalogs: extractEquipmentCatalogLists(rawLists)
          }))
        }
        onSaveEquipment={handleSaveEquipment}
      />

      <ReadingFormModal
        open={readingModalOpen}
        onOpenChange={setReadingModalOpen}
        equipment={readingTarget}
        unitOptions={bundle.catalogs.unidadesLectura}
        canManageCatalogs={canManageEquipment}
        onCatalogsUpdated={(rawLists) =>
          setBundle((prev) => ({
            ...prev,
            catalogs: extractEquipmentCatalogLists(rawLists)
          }))
        }
        onSubmitReading={handleSubmitReading}
      />

      <QrStickersPrintModal
        open={qrModalOpen}
        onOpenChange={setQrModalOpen}
        items={qrTargetItems}
      />

      <DeleteEquipmentModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        equipment={equipmentToDelete}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}

export default EquipmentWorkspace;
