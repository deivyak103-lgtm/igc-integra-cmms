import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Kanban,
  List,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert
} from 'lucide-react';
import { toast } from 'sonner';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { useUrlState } from '../../shared/hooks/useUrlState';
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
import { DeleteWorkOrderModal } from './components/DeleteWorkOrderModal';
import { WorkOrderDetailDrawer } from './components/WorkOrderDetailDrawer';
import { WorkOrderFormModal } from './components/WorkOrderFormModal';
import { WorkOrderPrintModal } from './components/WorkOrderPrintModal';
import { WorkOrdersKanban } from './components/WorkOrdersKanban';
import { WorkOrdersTable } from './components/WorkOrdersTable';
import {
  consumePartOnWorkOrder,
  deleteWorkOrderRecord,
  fetchWorkOrdersWorkspaceBundle,
  saveWorkOrderRecord,
  updateWorkOrderExecution,
  type ConsumePartInput,
  type WorkOrderExecutionPatch,
  type WorkOrderUpsertPayload,
  type WorkOrdersWorkspaceBundle
} from './workOrdersRepository';
import {
  CANONICAL_WORK_ORDER_PRIORITIES,
  CANONICAL_WORK_ORDER_STATUSES,
  CANONICAL_WORK_ORDER_TYPES,
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  buildWorkOrdersExportSheets,
  canUserDeleteWorkOrders,
  canUserExecuteWorkOrders,
  canUserManageWorkOrders,
  computeWorkOrdersKpis,
  enrichWorkOrdersWithContext,
  filterWorkOrders,
  generateNextWorkOrderFolio,
  normalizeDirectoryStaffList,
  type EnrichedWorkOrderRecord,
  type WorkOrderFilterCriteria,
  type WorkOrderPriorityKey,
  type WorkOrderStatusKey,
  type WorkOrderTypeKey
} from './workOrdersViewModel';

export interface WorkOrdersWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  sedeActiva?: string | null;
  selectedZoneId?: string | null;
  usuarioActivo?: Record<string, unknown> | null;
  currentUser?: Record<string, unknown> | null;
  usuariosDirectorio?: Array<Record<string, unknown>>;
  esCEO?: boolean;
  registrarAuditoriaBorrado?: (
    payload: Record<string, unknown>
  ) => Promise<unknown>;
}

type WorkOrdersViewMode = 'kanban' | 'table';

const INITIAL_BUNDLE: WorkOrdersWorkspaceBundle = {
  workOrders: [],
  zones: [],
  equipment: [],
  kardexParts: [],
  directoryStaff: []
};

const STATUS_FILTER_PILLS: Array<{
  key: 'ALL' | WorkOrderStatusKey;
  label: string;
}> = [
  { key: 'ALL', label: 'Todos' },
  ...CANONICAL_WORK_ORDER_STATUSES.map((k) => ({
    key: k,
    label: WORK_ORDER_STATUS_META[k].shortLabel
  }))
];

export function WorkOrdersWorkspace({
  sedeActivaId,
  sedeActivaNombre,
  sedeActiva,
  selectedZoneId,
  usuarioActivo,
  currentUser,
  usuariosDirectorio = [],
  esCEO = false,
  registrarAuditoriaBorrado
}: WorkOrdersWorkspaceProps) {
  const effectiveUser = usuarioActivo ?? currentUser ?? null;

  const canManageWorkOrders = useMemo(
    () => canUserManageWorkOrders(effectiveUser, Boolean(esCEO)),
    [effectiveUser, esCEO]
  );
  const canExecuteWorkOrders = useMemo(
    () => canUserExecuteWorkOrders(effectiveUser, Boolean(esCEO)),
    [effectiveUser, esCEO]
  );
  const canDeleteWorkOrders = useMemo(
    () => canUserDeleteWorkOrders(effectiveUser, Boolean(esCEO)),
    [effectiveUser, esCEO]
  );

  const globalActiveSedeId =
    sedeActivaId ?? selectedZoneId ?? sedeActiva ?? 'TODAS';
  const isFilteredByGlobalSede =
    Boolean(globalActiveSedeId) &&
    String(globalActiveSedeId).trim().toUpperCase() !== 'TODAS' &&
    String(globalActiveSedeId).trim().toUpperCase() !== 'GLOBAL';

  const [viewMode, setViewMode] = useUrlState<WorkOrdersViewMode>(
    'wview',
    'kanban',
    {
      sanitize: (val) => (val === 'table' ? 'table' : 'kanban')
    }
  );
  const [selectedOtUrlId, setSelectedOtUrlId] = useUrlState<string>('ot', '');

  const [bundle, setBundle] =
    useState<WorkOrdersWorkspaceBundle>(INITIAL_BUNDLE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [filters, setFilters] = useState<WorkOrderFilterCriteria>({
    search: '',
    status: 'ALL',
    priority: 'ALL',
    type: 'ALL',
    assignee: 'ALL',
    onlyOverdue: false
  });

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [otToEdit, setOtToEdit] = useState<EnrichedWorkOrderRecord | null>(
    null
  );

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [otToPrint, setOtToPrint] = useState<EnrichedWorkOrderRecord | null>(
    null
  );

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [otToDelete, setOtToDelete] = useState<EnrichedWorkOrderRecord | null>(
    null
  );

  const loadData = useCallback(async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
      if (isManual) toast.success('Órdenes de trabajo actualizadas.');
    } catch {
      toast.error('No fue posible cargar las órdenes de trabajo.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Directorio interno sin PII combinado con la prop segura del Shell
  const combinedDirectoryStaff = useMemo(
    () => [...bundle.directoryStaff, ...(Array.isArray(usuariosDirectorio) ? usuariosDirectorio : [])],
    [bundle.directoryStaff, usuariosDirectorio]
  );

  const staffOptions = useMemo(
    () => normalizeDirectoryStaffList(combinedDirectoryStaff),
    [combinedDirectoryStaff]
  );

  const enrichedWorkOrders = useMemo(
    () =>
      enrichWorkOrdersWithContext(
        bundle.workOrders,
        bundle.zones,
        bundle.equipment,
        combinedDirectoryStaff
      ),
    [
      bundle.equipment,
      bundle.workOrders,
      bundle.zones,
      combinedDirectoryStaff
    ]
  );

  const scopedBySedeOts = useMemo(
    () =>
      filterWorkOrders(enrichedWorkOrders, {
        activeSedeId: globalActiveSedeId
      }),
    [enrichedWorkOrders, globalActiveSedeId]
  );

  const filteredOts = useMemo(
    () =>
      filterWorkOrders(enrichedWorkOrders, {
        ...filters,
        activeSedeId: globalActiveSedeId
      }),
    [enrichedWorkOrders, filters, globalActiveSedeId]
  );

  const kpis = useMemo(
    () => computeWorkOrdersKpis(scopedBySedeOts),
    [scopedBySedeOts]
  );

  const nextSuggestedFolio = useMemo(
    () => generateNextWorkOrderFolio(bundle.workOrders),
    [bundle.workOrders]
  );

  const activeDrawerOt = useMemo(() => {
    if (!selectedOtUrlId) return null;
    return (
      enrichedWorkOrders.find(
        (item) => item.id === selectedOtUrlId || item.folio === selectedOtUrlId
      ) ?? null
    );
  }, [enrichedWorkOrders, selectedOtUrlId]);

  const hasActiveLocalFilters =
    Boolean(filters.search?.trim()) ||
    (filters.status && filters.status !== 'ALL') ||
    (filters.priority && filters.priority !== 'ALL') ||
    (filters.type && filters.type !== 'ALL') ||
    (filters.assignee && filters.assignee !== 'ALL') ||
    Boolean(filters.onlyOverdue);

  const resetLocalFilters = useCallback(() => {
    setFilters({
      search: '',
      status: 'ALL',
      priority: 'ALL',
      type: 'ALL',
      assignee: 'ALL',
      onlyOverdue: false
    });
  }, []);

  const handleOpenNewOt = useCallback(() => {
    if (!canManageWorkOrders) return;
    setOtToEdit(null);
    setFormModalOpen(true);
  }, [canManageWorkOrders]);

  const handleOpenEditOt = useCallback(
    (ot: EnrichedWorkOrderRecord) => {
      if (!canManageWorkOrders) return;
      setOtToEdit(ot);
      setFormModalOpen(true);
    },
    [canManageWorkOrders]
  );

  const handleSaveWorkOrder = useCallback(
    async (
      payload: WorkOrderUpsertPayload,
      existingRawDoc?: Record<string, unknown> | null
    ) => {
      const saved = await saveWorkOrderRecord(
        payload,
        existingRawDoc,
        bundle.workOrders,
        effectiveUser,
        Boolean(esCEO)
      );
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
      const savedId = typeof saved.id === 'string' ? saved.id : '';
      if (!existingRawDoc && savedId) {
        setSelectedOtUrlId(savedId);
      }
    },
    [bundle.workOrders, effectiveUser, esCEO, setSelectedOtUrlId]
  );

  const handleSaveExecution = useCallback(
    async (ot: EnrichedWorkOrderRecord, patch: WorkOrderExecutionPatch) => {
      await updateWorkOrderExecution(
        ot,
        patch,
        effectiveUser,
        Boolean(esCEO)
      );
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
    },
    [effectiveUser, esCEO]
  );

  const handleQuickTransition = useCallback(
    async (ot: EnrichedWorkOrderRecord, targetStatus: WorkOrderStatusKey) => {
      await updateWorkOrderExecution(
        ot,
        { statusKey: targetStatus },
        effectiveUser,
        Boolean(esCEO)
      );
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
    },
    [effectiveUser, esCEO]
  );

  const handleConsumePart = useCallback(
    async (ot: EnrichedWorkOrderRecord, input: ConsumePartInput) => {
      await consumePartOnWorkOrder(
        ot,
        input,
        bundle.kardexParts,
        effectiveUser,
        Boolean(esCEO)
      );
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
    },
    [bundle.kardexParts, effectiveUser, esCEO]
  );

  const handleOpenPrint = useCallback((ot: EnrichedWorkOrderRecord) => {
    setOtToPrint(ot);
    setPrintModalOpen(true);
  }, []);

  const handleRequestDelete = useCallback(
    (ot: EnrichedWorkOrderRecord) => {
      if (!canDeleteWorkOrders) return;
      setOtToDelete(ot);
      setDeleteModalOpen(true);
    },
    [canDeleteWorkOrders]
  );

  const handleConfirmDelete = useCallback(
    async (ot: EnrichedWorkOrderRecord) => {
      await deleteWorkOrderRecord(
        ot,
        effectiveUser,
        registrarAuditoriaBorrado ?? null
      );
      if (selectedOtUrlId === ot.id || selectedOtUrlId === ot.folio) {
        setSelectedOtUrlId('');
      }
      const nextBundle = await fetchWorkOrdersWorkspaceBundle();
      setBundle(nextBundle);
    },
    [
      effectiveUser,
      registrarAuditoriaBorrado,
      selectedOtUrlId,
      setSelectedOtUrlId
    ]
  );

  const handleExportExcel = useCallback(async () => {
    if (filteredOts.length === 0) {
      toast.info('No hay órdenes visibles para exportar.');
      return;
    }
    try {
      setExporting(true);
      const sheets = buildWorkOrdersExportSheets(filteredOts);
      await exportSheetsToExcel(
        `IGC_Ordenes_Trabajo_${hoyCaracasISO()}`,
        sheets
      );
      toast.success(
        'Libro Excel exportado (Órdenes de Trabajo y Repuestos Consumidos).'
      );
    } catch {
      toast.error('Error al generar el archivo Excel.');
    } finally {
      setExporting(false);
    }
  }, [filteredOts]);

  const sedeContextText = isFilteredByGlobalSede
    ? sedeActivaNombre && sedeActivaNombre !== 'Todas las Sedes Consolidado'
      ? `Sede activa: ${sedeActivaNombre}`
      : scopedBySedeOts[0]?.sedeNombre
      ? `Sede activa: ${scopedBySedeOts[0].sedeNombre}`
      : 'Filtrado por sede activa'
    : 'Consolidado todas las sedes';

  const roleBadge = !canManageWorkOrders ? (
    canExecuteWorkOrders ? (
      <Badge variant="sky">Ejecución técnica</Badge>
    ) : (
      <Badge variant="neutral">Solo lectura</Badge>
    )
  ) : undefined;

  return (
    <div className={cn('space-y-4', printModalOpen && 'print:hidden')}>
      <PageHeader
        title="Órdenes de Trabajo"
        subtitle={`${kpis.totalOts} OTs registradas · Gestión correctiva, preventiva y consumo de Kardex · ${sedeContextText}`}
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
              loading={exporting}
              disabled={filteredOts.length === 0}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>
            {canManageWorkOrders && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenNewOt}
              >
                Nueva OT
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="OTs Activas / Abiertas"
          value={kpis.openCount}
          delta={{
            label: `${kpis.inProgressCount} en ejecución`,
            tone: 'neutral'
          }}
          subtext={
            <span className="tabular-nums whitespace-nowrap">
              {kpis.openCount} abiertas · {kpis.inProgressCount} en ejecución
            </span>
          }
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Críticas / Vencidas"
          value={kpis.criticalOpenCount}
          delta={
            kpis.overdueCount > 0
              ? { label: `${kpis.overdueCount} vencidas`, tone: 'negative' }
              : { label: '0 vencidas', tone: 'positive' }
          }
          subtext={
            <span className="tabular-nums whitespace-nowrap">
              {kpis.criticalOpenCount} críticas · {kpis.overdueCount} vencidas
            </span>
          }
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Tasa de Cierre"
          value={`${kpis.completionRatePct}%`}
          delta={{
            label: `${kpis.completedCount} cerradas`,
            tone: kpis.completionRatePct >= 75 ? 'positive' : 'neutral'
          }}
          subtext="Cumplimiento de órdenes ejecutadas"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <KpiCard
          loading={loading}
          label="Repuestos Imputados"
          value={kpis.totalPartsConsumed}
          subtext="Ítems de Kardex vinculados a OTs"
          icon={<Package className="h-4 w-4" />}
        />
      </div>

      <Card className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
                viewMode === 'kanban'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Tablero Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
                viewMode === 'table'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <List className="h-3.5 w-3.5" />
              <span>Vista Tabla</span>
            </button>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5">
            {STATUS_FILTER_PILLS.map((pill) => {
              const active = (filters.status ?? 'ALL') === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilters({ ...filters, status: pill.key })}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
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

          <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search ?? ''}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
              placeholder="Folio, título, equipo, sede o técnico..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por prioridad"
              value={filters.priority ?? 'ALL'}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  priority: e.target.value as 'ALL' | WorkOrderPriorityKey
                })
              }
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todas las prioridades</option>
              {CANONICAL_WORK_ORDER_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {WORK_ORDER_PRIORITY_META[p].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por tipo de OT"
              value={filters.type ?? 'ALL'}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  type: e.target.value as 'ALL' | WorkOrderTypeKey
                })
              }
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todos los tipos</option>
              {CANONICAL_WORK_ORDER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {WORK_ORDER_TYPE_META[t].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por responsable"
              value={filters.assignee ?? 'ALL'}
              onChange={(e) =>
                setFilters({ ...filters, assignee: e.target.value })
              }
              className="h-8 max-w-[210px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todos los técnicos</option>
              {staffOptions.map((st) => (
                <option key={st.uid} value={st.uid}>
                  {st.nombre}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap pl-1">
              <input
                type="checkbox"
                checked={Boolean(filters.onlyOverdue)}
                onChange={(e) =>
                  setFilters({ ...filters, onlyOverdue: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Solo vencidas</span>
            </label>
          </div>

          {hasActiveLocalFilters && (
            <button
              type="button"
              onClick={resetLocalFilters}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : viewMode === 'kanban' ? (
        <WorkOrdersKanban
          items={filteredOts}
          canExecuteWorkOrders={canExecuteWorkOrders}
          onOpenDetail={(otId) => setSelectedOtUrlId(otId)}
          onQuickTransition={handleQuickTransition}
        />
      ) : (
        <WorkOrdersTable
          items={filteredOts}
          totalInScopeCount={scopedBySedeOts.length}
          hasActiveFilters={hasActiveLocalFilters}
          onResetFilters={resetLocalFilters}
          canManageWorkOrders={canManageWorkOrders}
          onOpenDetail={(otId) => setSelectedOtUrlId(otId)}
          onOpenEdit={handleOpenEditOt}
          onOpenPrint={handleOpenPrint}
          onOpenNewWorkOrder={handleOpenNewOt}
        />
      )}

      <WorkOrderDetailDrawer
        workOrder={activeDrawerOt}
        open={Boolean(activeDrawerOt)}
        onOpenChange={(open) => {
          if (!open) setSelectedOtUrlId('');
        }}
        availableParts={bundle.kardexParts}
        canManageWorkOrders={canManageWorkOrders}
        canExecuteWorkOrders={canExecuteWorkOrders}
        canDeleteWorkOrders={canDeleteWorkOrders}
        onSaveExecution={handleSaveExecution}
        onConsumePart={handleConsumePart}
        onOpenEdit={handleOpenEditOt}
        onOpenPrint={handleOpenPrint}
        onOpenDelete={handleRequestDelete}
      />

      <WorkOrderFormModal
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        workOrderToEdit={otToEdit}
        suggestedFolio={nextSuggestedFolio}
        zones={bundle.zones}
        equipment={bundle.equipment}
        directoryStaff={combinedDirectoryStaff}
        defaultSedeId={isFilteredByGlobalSede ? globalActiveSedeId : null}
        onSaveWorkOrder={handleSaveWorkOrder}
      />

      <WorkOrderPrintModal
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
        workOrder={otToPrint}
      />

      <DeleteWorkOrderModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        workOrder={otToDelete}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}

export default WorkOrdersWorkspace;
