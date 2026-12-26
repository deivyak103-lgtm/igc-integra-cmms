import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  FileSpreadsheet,
  Kanban,
  List,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { normalizeSedeReference } from '../../domain/cmms/cmmsCore';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  KpiCard,
  PageHeader,
  Skeleton
} from '../../shared/ui';
import { DeletePreventiveModal } from './components/DeletePreventiveModal';
import { ExecutePlanModal } from './components/ExecutePlanModal';
import { PreventiveDetailDrawer } from './components/PreventiveDetailDrawer';
import { PreventiveFormModal } from './components/PreventiveFormModal';
import { PreventiveScheduleBoard } from './components/PreventiveScheduleBoard';
import { PreventiveTable } from './components/PreventiveTable';
import { ReliabilityOverview } from './components/ReliabilityOverview';
import {
  deletePreventivePlanRecord,
  fetchPreventiveWorkspaceBundle,
  markPlanExecutedRecord,
  registerPreventiveSpecialtyRecord,
  savePreventivePlanRecord,
  togglePreventivePlanActiveRecord,
  triggerWorkOrderFromPlan,
  type MarkPlanExecutedInput,
  type SavePreventivePlanInput
} from './preventiveRepository';
import {
  buildPreventiveExportSheets,
  buildPreventiveZonesMap,
  canUserManagePreventive,
  canUserTriggerPreventiveOt,
  computeReliabilityMetrics,
  deduplicatePreventiveSpecialties,
  DEFAULT_PREVENTIVE_SPECIALTIES,
  enrichPreventivePlans,
  filterPreventivePlans,
  type EnrichedPreventivePlanRecord,
  type PreventiveDirectoryStaffMember,
  type PreventiveScopeFilter,
  type PreventiveUrgencyKey,
  type PreventiveUserSessionLike,
  type RawPreventivePlanDocument,
  type RawZoneDocument
} from './preventiveViewModel';

export interface PreventiveWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string; nombre?: string } | null;
  sedesGlobales?: RawZoneDocument[];
  usuarioActivo?: PreventiveUserSessionLike | null;
  esCEO?: boolean;
}

const EMPTY_PREVENTIVE_ZONES: RawZoneDocument[] = [];

type PreventiveViewMode = 'schedule' | 'table';

const URGENCY_FILTER_PILLS: ReadonlyArray<{
  key: 'ALL' | PreventiveUrgencyKey;
  label: string;
}> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'VENCIDO', label: 'Vencidos' },
  { key: 'PROXIMO_7D', label: 'Próx. 7d' },
  { key: 'PROXIMO_30D', label: 'Próx. 30d' },
  { key: 'AL_DIA', label: 'Al día' },
  { key: 'SIN_FECHA', label: 'Horómetro / S/F' },
  { key: 'PAUSADO', label: 'Pausados' }
];

const SCOPE_FILTER_OPTIONS: ReadonlyArray<{
  key: PreventiveScopeFilter;
  label: string;
}> = [
  { key: 'ALL', label: 'Todo alcance' },
  { key: 'EQUIPO', label: 'Equipo' },
  { key: 'INDEPENDIENTE', label: 'Sede / Área' }
];

function sanitizePreventiveView(raw: string | null): PreventiveViewMode {
  return raw === 'table' ? 'table' : 'schedule';
}

export function PreventiveWorkspace({
  sedeActivaId,
  sedeActivaNombre,
  selectedZoneId,
  sedeActiva = 'TODAS',
  sedesGlobales = EMPTY_PREVENTIVE_ZONES,
  usuarioActivo = null,
  esCEO = false
}: PreventiveWorkspaceProps) {
  const resolvedActiveSedeId = useMemo(() => {
    const raw =
      sedeActivaId ??
      selectedZoneId ??
      (typeof sedeActiva === 'string' ? sedeActiva : sedeActiva?.id) ??
      'TODAS';
    const clean = String(raw || '').trim();
    return clean || 'TODAS';
  }, [sedeActiva, sedeActivaId, selectedZoneId]);

  const sedesGlobalesRef = useRef(sedesGlobales);
  sedesGlobalesRef.current = sedesGlobales;
  const [viewMode, setViewMode] = useUrlState<PreventiveViewMode>('pview', 'schedule', {
    sanitize: sanitizePreventiveView
  });
  const [selectedPlanId, setSelectedPlanId] = useUrlState<string>('plan', '');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [plans, setPlans] = useState<RawPreventivePlanDocument[]>([]);
  const [workOrders, setWorkOrders] = useState<Array<Record<string, unknown>>>([]);
  const [zones, setZones] = useState<RawZoneDocument[]>(sedesGlobales);
  const [equipment, setEquipment] = useState<Array<Record<string, unknown>>>([]);
  const [directoryStaff, setDirectoryStaff] = useState<PreventiveDirectoryStaffMember[]>([]);
  const [specialties, setSpecialties] = useState<string[]>([
    ...DEFAULT_PREVENTIVE_SPECIALTIES
  ]);

  const [searchQuery, setSearchQuery] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | PreventiveUrgencyKey>('ALL');
  const [scopeFilter, setScopeFilter] = useState<PreventiveScopeFilter>('ALL');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<EnrichedPreventivePlanRecord | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);

  const [executeTarget, setExecuteTarget] = useState<EnrichedPreventivePlanRecord | null>(null);
  const [executingPlan, setExecutingPlan] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EnrichedPreventivePlanRecord | null>(null);
  const [deletingPlan, setDeletingPlan] = useState(false);

  const [triggeringPlanId, setTriggeringPlanId] = useState<string | null>(null);
  const [togglingActiveId, setTogglingActiveId] = useState<string | null>(null);

  const canManagePreventive = useMemo(
    () => canUserManagePreventive(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );

  const canTriggerOt = useMemo(
    () => canUserTriggerPreventiveOt(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );

  const loadWorkspaceData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const bundle = await fetchPreventiveWorkspaceBundle(sedesGlobalesRef.current);
        setPlans(bundle.plans);
        setWorkOrders(bundle.workOrders);
        setZones(bundle.zones);
        setEquipment(bundle.equipment);
        setDirectoryStaff(bundle.directoryStaff);
        setSpecialties(bundle.specialties);
        if (isManualRefresh) {
          toast.success('Cronograma preventivo actualizado.');
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'No fue posible cargar los planes preventivos.';
        toast.error(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadWorkspaceData(false);
  }, [loadWorkspaceData]);

  const zonesLookup = useMemo(() => buildPreventiveZonesMap(zones), [zones]);

  const activeSedeLabel = useMemo(() => {
    if (!resolvedActiveSedeId || resolvedActiveSedeId === 'TODAS') return '';
    if (sedeActivaNombre && sedeActivaNombre !== 'Todas las Sedes Consolidado') {
      return sedeActivaNombre;
    }
    if (sedeActiva && typeof sedeActiva === 'object' && sedeActiva.nombre) {
      return sedeActiva.nombre;
    }
    const ref = normalizeSedeReference({ sedeId: resolvedActiveSedeId }, zonesLookup);
    return ref.sedeNombre || resolvedActiveSedeId;
  }, [resolvedActiveSedeId, sedeActiva, sedeActivaNombre, zonesLookup]);

  const allEnrichedPlans = useMemo(
    () =>
      enrichPreventivePlans(
        plans,
        zones,
        equipment,
        workOrders,
        directoryStaff,
        hoyCaracasISO()
      ),
    [directoryStaff, equipment, plans, workOrders, zones]
  );

  const plansInActiveSede = useMemo(
    () =>
      filterPreventivePlans(
        allEnrichedPlans,
        { activeSedeId: resolvedActiveSedeId },
        zonesLookup
      ),
    [allEnrichedPlans, resolvedActiveSedeId, zonesLookup]
  );

  const scheduleScopePlans = useMemo(
    () =>
      filterPreventivePlans(
        allEnrichedPlans,
        {
          activeSedeId: resolvedActiveSedeId,
          search: searchQuery,
          urgency: 'ALL',
          scope: scopeFilter
        },
        zonesLookup
      ),
    [allEnrichedPlans, resolvedActiveSedeId, scopeFilter, searchQuery, zonesLookup]
  );

  const visiblePlans = useMemo(
    () =>
      filterPreventivePlans(
        allEnrichedPlans,
        {
          activeSedeId: resolvedActiveSedeId,
          search: searchQuery,
          urgency: urgencyFilter,
          scope: scopeFilter
        },
        zonesLookup
      ),
    [allEnrichedPlans, resolvedActiveSedeId, scopeFilter, searchQuery, urgencyFilter, zonesLookup]
  );

  const reliabilityMetrics = useMemo(
    () =>
      computeReliabilityMetrics(
        plansInActiveSede,
        workOrders,
        resolvedActiveSedeId,
        zonesLookup
      ),
    [plansInActiveSede, resolvedActiveSedeId, workOrders, zonesLookup]
  );

  const selectedPlan = useMemo(
    () => allEnrichedPlans.find((p) => p.id === selectedPlanId) || null,
    [allEnrichedPlans, selectedPlanId]
  );

  const handleOpenNewPlan = () => {
    if (!canManagePreventive) return;
    setEditingPlan(null);
    setFormModalOpen(true);
  };

  const handleOpenEditPlan = (plan: EnrichedPreventivePlanRecord) => {
    if (!canManagePreventive) return;
    setEditingPlan(plan);
    setFormModalOpen(true);
  };

  const handleRegisterSpecialty = useCallback(
    async (newSpecialty: string) => {
      const result = await registerPreventiveSpecialtyRecord(newSpecialty, specialties);
      setSpecialties(result.specialties);
      toast.success(`Especialidad «${result.specialty}» disponible.`);
      return result;
    },
    [specialties]
  );

  const handleSavePlan = async (
    input: SavePreventivePlanInput,
    existingRawDoc?: RawPreventivePlanDocument | null
  ) => {
    setSavingPlan(true);
    try {
      const saved = await savePreventivePlanRecord(input, plans, existingRawDoc);
      setPlans((prev) => [
        saved,
        ...prev.filter((item) => String(item.id || '') !== String(saved.id || ''))
      ]);
      if (saved.especialidad) {
        setSpecialties((prev) =>
          deduplicatePreventiveSpecialties(prev, [saved.especialidad])
        );
      }
      setFormModalOpen(false);
      setEditingPlan(null);
      toast.success(
        existingRawDoc
          ? `Plan ${saved.codigo} actualizado.`
          : `Plan preventivo ${saved.codigo} creado.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Error al guardar el plan preventivo.';
      toast.error(msg);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTriggerOt = async (plan: EnrichedPreventivePlanRecord) => {
    if (!canTriggerOt) {
      toast.error('Tu perfil actual no tiene permisos para generar órdenes preventivas.');
      return;
    }
    if (!plan.isActive) {
      toast.warning('Reactiva el plan preventivo antes de generar una Orden de Trabajo.');
      return;
    }
    if (plan.hasActiveOpenOt) {
      toast.warning(
        `Ya existe la orden abierta ${plan.latestOpenOtFolio} para ${plan.codigo}. Ciérrala antes de generar otra.`
      );
      return;
    }

    setTriggeringPlanId(plan.id);
    try {
      const { workOrder, updatedPlan } = await triggerWorkOrderFromPlan(
        plan,
        workOrders,
        usuarioActivo
      );
      setWorkOrders((prev) => [workOrder, ...prev]);
      setPlans((prev) =>
        prev.map((item) => (String(item.id) === plan.id ? updatedPlan : item))
      );
      toast.success(
        `Orden Preventiva ${String(workOrder.folio)} generada en estado Por Hacer.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No fue posible generar la OT preventiva.';
      toast.error(msg);
    } finally {
      setTriggeringPlanId(null);
    }
  };

  const handleToggleActive = async (
    plan: EnrichedPreventivePlanRecord,
    nextActive: boolean
  ) => {
    if (!canManagePreventive) return;
    setTogglingActiveId(plan.id);
    try {
      const updated = await togglePreventivePlanActiveRecord(plan, nextActive);
      setPlans((prev) =>
        prev.map((item) => (String(item.id) === plan.id ? updated : item))
      );
      toast.success(
        nextActive
          ? `Plan ${plan.codigo} reactivado.`
          : `Plan ${plan.codigo} puesto en pausa.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Error al actualizar el estado del plan.';
      toast.error(msg);
    } finally {
      setTogglingActiveId(null);
    }
  };

  const handleConfirmExecute = async (
    plan: EnrichedPreventivePlanRecord,
    input: MarkPlanExecutedInput
  ) => {
    setExecutingPlan(true);
    try {
      const updated = await markPlanExecutedRecord(plan, input, usuarioActivo);
      setPlans((prev) =>
        prev.map((item) => (String(item.id) === plan.id ? updated : item))
      );
      setExecuteTarget(null);
      toast.success(
        `Ejecución registrada en ${plan.codigo}. Próxima fecha actualizada.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No fue posible registrar la ejecución.';
      toast.error(msg);
    } finally {
      setExecutingPlan(false);
    }
  };

  const handleConfirmDelete = async (
    plan: EnrichedPreventivePlanRecord,
    motivo: string
  ) => {
    setDeletingPlan(true);
    try {
      await deletePreventivePlanRecord(plan, motivo, usuarioActivo);
      setPlans((prev) => prev.filter((item) => String(item.id) !== plan.id));
      if (selectedPlanId === plan.id) {
        setSelectedPlanId('');
      }
      setDeleteTarget(null);
      toast.success(`Plan ${plan.codigo} eliminado y auditado.`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No fue posible eliminar el plan preventivo.';
      toast.error(msg);
    } finally {
      setDeletingPlan(false);
    }
  };

  const handleExportExcel = async () => {
    if (visiblePlans.length === 0) {
      toast.warning('No hay planes preventivos en la vista actual para exportar.');
      return;
    }
    setExporting(true);
    try {
      const sheets = buildPreventiveExportSheets(visiblePlans);
      await exportSheetsToExcel(`IGC_Planes_Preventivos_${hoyCaracasISO()}.xlsx`, sheets);
      toast.success('Libro Excel de planes preventivos y checklists descargado.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No fue posible exportar el archivo Excel.';
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || urgencyFilter !== 'ALL' || scopeFilter !== 'ALL';

  const subtitleText = `${reliabilityMetrics.activePlansCount} planes activos · Cronograma preventivo y generación de OTs${
    activeSedeLabel ? ` · Sede: ${activeSedeLabel}` : ''
  }`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Confiabilidad y MP"
        subtitle={subtitleText}
        badge={
          !canManagePreventive ? (
            canTriggerOt ? (
              <Badge variant="sky">Solo lectura de planes · Ejecución OT</Badge>
            ) : (
              <Badge variant="neutral">Solo lectura</Badge>
            )
          ) : undefined
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadWorkspaceData(true)}
            >
              Actualizar
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>

            {canManagePreventive && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenNewPlan}
              >
                Nuevo plan MP
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label="Planes Activos"
              value={String(reliabilityMetrics.activePlansCount)}
              subtext={`${reliabilityMetrics.pausedPlansCount} en pausa · ${reliabilityMetrics.totalPlans} totales`}
              icon={<CalendarClock className="h-4 w-4" />}
            />

            <KpiCard
              label="Cumplimiento MP"
              value={`${reliabilityMetrics.scheduleCompliancePct.toFixed(1)}%`}
              subtext={`${
                reliabilityMetrics.activePlansCount - reliabilityMetrics.overdueCount
              } planes dentro de cronograma`}
              icon={<ShieldCheck className="h-4 w-4" />}
              delta={{
                label: reliabilityMetrics.overdueCount === 0 ? 'Óptimo' : 'Con atraso',
                tone: reliabilityMetrics.overdueCount === 0 ? 'positive' : 'negative'
              }}
            />

            <KpiCard
              label="Vencidos / Próx. 7 días"
              value={`${reliabilityMetrics.overdueCount} / ${reliabilityMetrics.dueSoon7dCount}`}
              subtext={`${reliabilityMetrics.overdueCount} vencidos · ${reliabilityMetrics.dueSoon7dCount} vencen en ≤ 7d`}
              icon={<AlertTriangle className="h-4 w-4" />}
              delta={
                reliabilityMetrics.overdueCount > 0
                  ? { label: `${reliabilityMetrics.overdueCount} venc.`, tone: 'negative' }
                  : { label: '0 venc.', tone: 'positive' }
              }
            />

            <KpiCard
              label="Proporción Preventiva"
              value={`${reliabilityMetrics.preventiveRatioPct.toFixed(1)}%`}
              subtext={`${reliabilityMetrics.preventiveOtsCount} OTs MP vs. ${reliabilityMetrics.correctiveOtsCount} correctivas`}
              icon={<TrendingUp className="h-4 w-4" />}
            />
          </div>

          <ReliabilityOverview
            metrics={reliabilityMetrics}
            isFilteringOverdue={urgencyFilter === 'VENCIDO'}
            onFilterOverdue={() =>
              setUrgencyFilter((prev) => (prev === 'VENCIDO' ? 'ALL' : 'VENCIDO'))
            }
          />

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por código MP, título, activo, sede, área o responsable..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-8 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                  {SCOPE_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setScopeFilter(opt.key)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                        scopeFilter === opt.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setViewMode('schedule')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                      viewMode === 'schedule'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    <Kanban className="h-3.5 w-3.5" />
                    Cronograma
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                      viewMode === 'table'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    Vista Tabla
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                {URGENCY_FILTER_PILLS.map((pill) => {
                  const active = urgencyFilter === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setUrgencyFilter(pill.key)}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      )}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="tabular-nums whitespace-nowrap">
                  Mostrando <strong className="text-slate-800">{visiblePlans.length}</strong> de{' '}
                  {plansInActiveSede.length} planes
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setUrgencyFilter('ALL');
                      setScopeFilter('ALL');
                    }}
                    className="text-indigo-600 hover:text-indigo-800 font-medium whitespace-nowrap"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {viewMode === 'schedule' ? (
            <PreventiveScheduleBoard
              plans={scheduleScopePlans}
              activeSedeId={resolvedActiveSedeId}
              urgencyFilter={urgencyFilter}
              onResetUrgencyFilter={() => setUrgencyFilter('ALL')}
              canManagePreventive={canManagePreventive}
              canTriggerOt={canTriggerOt}
              triggeringPlanId={triggeringPlanId}
              onOpenDetail={(planId) => setSelectedPlanId(planId)}
              onTriggerOt={(plan) => void handleTriggerOt(plan)}
              onOpenNewPlan={handleOpenNewPlan}
            />
          ) : (
            <PreventiveTable
              plans={visiblePlans}
              canManagePreventive={canManagePreventive}
              canTriggerOt={canTriggerOt}
              triggeringPlanId={triggeringPlanId}
              onOpenDetail={(planId) => setSelectedPlanId(planId)}
              onOpenEdit={handleOpenEditPlan}
              onTriggerOt={(plan) => void handleTriggerOt(plan)}
              onOpenNewPlan={handleOpenNewPlan}
            />
          )}
        </>
      )}

      <PreventiveDetailDrawer
        plan={selectedPlan}
        open={Boolean(selectedPlan)}
        onOpenChange={(open) => {
          if (!open) setSelectedPlanId('');
        }}
        canManagePreventive={canManagePreventive}
        canTriggerOt={canTriggerOt}
        triggeringOt={Boolean(selectedPlan && triggeringPlanId === selectedPlan.id)}
        togglingActive={Boolean(selectedPlan && togglingActiveId === selectedPlan.id)}
        onTriggerOt={(plan) => void handleTriggerOt(plan)}
        onOpenExecuteModal={(plan) => setExecuteTarget(plan)}
        onOpenEditModal={handleOpenEditPlan}
        onToggleActive={(plan, nextActive) => void handleToggleActive(plan, nextActive)}
        onOpenDeleteModal={(plan) => setDeleteTarget(plan)}
      />

      {canManagePreventive && (
        <PreventiveFormModal
          open={formModalOpen}
          onOpenChange={(open) => {
            setFormModalOpen(open);
            if (!open) setEditingPlan(null);
          }}
          editingPlan={editingPlan}
          allPlans={plans}
          zones={zones}
          equipment={equipment}
          directoryStaff={directoryStaff}
          specialties={specialties}
          activeSedeId={resolvedActiveSedeId}
          saving={savingPlan}
          onRegisterSpecialty={handleRegisterSpecialty}
          onSubmit={handleSavePlan}
        />
      )}

      {canTriggerOt && (
        <ExecutePlanModal
          plan={executeTarget}
          open={Boolean(executeTarget)}
          onOpenChange={(open) => {
            if (!open) setExecuteTarget(null);
          }}
          saving={executingPlan}
          onConfirm={handleConfirmExecute}
        />
      )}

      {canManagePreventive && (
        <DeletePreventiveModal
          plan={deleteTarget}
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          deleting={deletingPlan}
          onConfirmDelete={handleConfirmDelete}
        />
      )}
    </div>
  );
}

export default PreventiveWorkspace;
