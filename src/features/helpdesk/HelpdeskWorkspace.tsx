import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  LifeBuoy,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Wrench,
  X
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
  PageHeader
} from '../../shared/ui';
import { HelpdeskQrLinksModal } from './components/HelpdeskQrLinksModal';
import { HelpdeskTable } from './components/HelpdeskTable';
import {
  TicketDetailDrawer,
  type TicketResolutionPatch
} from './components/TicketDetailDrawer';
import { TicketFormModal } from './components/TicketFormModal';
import {
  deleteTicketRecord,
  escalateTicketToWorkOrder,
  fetchHelpdeskWorkspaceBundle,
  saveTicketRecord,
  type EscalateTicketOptions,
  type SaveTicketInput
} from './helpdeskRepository';
import {
  buildHelpdeskExportSheets,
  buildHelpdeskSedeOptions,
  CANONICAL_TICKET_PRIORITIES,
  CANONICAL_TICKET_STATUSES,
  canUserConvertTicketToOt,
  canUserDeleteTicket,
  canUserManageHelpdesk,
  computeHelpdeskKpis,
  enrichTicketsWithContext,
  filterTickets,
  resolveActiveSedeIdFromProps,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type EnrichedTicketRecord,
  type HelpdeskDirectoryStaffMember,
  type TicketPriorityKey,
  type TicketStatusKey
} from './helpdeskViewModel';

export interface HelpdeskWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string | null; nombre?: string | null } | null;
  sedesDisponibles?: Array<Record<string, unknown>>;
  usuarioActivo?: Record<string, unknown> | null;
  currentUser?: Record<string, unknown> | null;
  esCEO?: boolean;
}

const EMPTY_RECORDS: Array<Record<string, unknown>> = [];

const STATUS_FILTER_PILLS: Array<{
  key: 'ALL' | TicketStatusKey;
  label: string;
}> = [
  { key: 'ALL', label: 'Todos' },
  ...CANONICAL_TICKET_STATUSES.map((key) => ({
    key,
    label: TICKET_STATUS_META[key].shortLabel
  }))
];

export function HelpdeskWorkspace(props: HelpdeskWorkspaceProps) {
  const activeSedeId = resolveActiveSedeIdFromProps(props);
  const activeUser = props.usuarioActivo ?? props.currentUser ?? null;
  const isCeo = Boolean(props.esCEO);

  const canManage = useMemo(
    () => canUserManageHelpdesk(activeUser, isCeo),
    [activeUser, isCeo]
  );
  const canConvert = useMemo(
    () => canUserConvertTicketToOt(activeUser, isCeo),
    [activeUser, isCeo]
  );
  const canDelete = useMemo(
    () => canUserDeleteTicket(activeUser, isCeo),
    [activeUser, isCeo]
  );

  const sedesFallbackRef = useRef<Array<Record<string, unknown>>>(
    props.sedesDisponibles ?? EMPTY_RECORDS
  );
  useEffect(() => {
    sedesFallbackRef.current = props.sedesDisponibles ?? EMPTY_RECORDS;
  }, [props.sedesDisponibles]);

  const [rawTickets, setRawTickets] = useState<Array<Record<string, unknown>>>(
    EMPTY_RECORDS
  );
  const [zones, setZones] = useState<Array<Record<string, unknown>>>(
    EMPTY_RECORDS
  );
  const [equipment, setEquipment] = useState<Array<Record<string, unknown>>>(
    EMPTY_RECORDS
  );
  const [workOrders, setWorkOrders] = useState<Array<Record<string, unknown>>>(
    EMPTY_RECORDS
  );
  const [directoryStaff, setDirectoryStaff] = useState<
    HelpdeskDirectoryStaffMember[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filtros
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatusKey>(
    'ALL'
  );
  const [priorityFilter, setPriorityFilter] = useState<
    'ALL' | TicketPriorityKey
  >('ALL');
  const [onlySlaBreached, setOnlySlaBreached] = useState(false);

  // Estado sincronizado en URL (?ticket=) y modales
  const [selectedTicketId, setSelectedTicketId] = useUrlState<string>(
    'ticket',
    ''
  );
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTicket, setEditingTicket] =
    useState<EnrichedTicketRecord | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  // Indicadores de mutaciones en vuelo
  const [savingForm, setSavingForm] = useState(false);
  const [savingResolution, setSavingResolution] = useState(false);
  const [convertingTicketId, setConvertingTicketId] = useState<string | null>(
    null
  );
  const [deletingTicket, setDeletingTicket] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const loadBundle = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const bundle = await fetchHelpdeskWorkspaceBundle(
        sedesFallbackRef.current
      );
      setRawTickets(bundle.tickets);
      setZones(bundle.zones);
      setEquipment(bundle.equipment);
      setWorkOrders(bundle.workOrders);
      setDirectoryStaff(bundle.directoryStaff);
      setNowMs(Date.now());
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Error al cargar la Mesa de Ayuda QR.'
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBundle(false);
  }, [loadBundle]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const sedeOptions = useMemo(() => buildHelpdeskSedeOptions(zones), [zones]);

  const enrichedTickets = useMemo(
    () =>
      enrichTicketsWithContext(rawTickets, zones, equipment, workOrders, nowMs),
    [rawTickets, zones, equipment, workOrders, nowMs]
  );

  const sedeScopedTickets = useMemo(
    () => filterTickets(enrichedTickets, { activeSedeId }),
    [enrichedTickets, activeSedeId]
  );

  const kpis = useMemo(
    () => computeHelpdeskKpis(sedeScopedTickets),
    [sedeScopedTickets]
  );

  const visibleTickets = useMemo(
    () =>
      filterTickets(enrichedTickets, {
        activeSedeId,
        search,
        status: statusFilter,
        priority: priorityFilter,
        onlySlaBreached
      }),
    [
      enrichedTickets,
      activeSedeId,
      search,
      statusFilter,
      priorityFilter,
      onlySlaBreached
    ]
  );

  const selectedTicket = useMemo(
    () =>
      selectedTicketId
        ? enrichedTickets.find((t) => t.id === selectedTicketId) || null
        : null,
    [enrichedTickets, selectedTicketId]
  );

  const handleOpenNewTicket = useCallback(() => {
    setEditingTicket(null);
    setFormModalOpen(true);
  }, []);

  const handleOpenEditTicket = useCallback((ticket: EnrichedTicketRecord) => {
    setEditingTicket(ticket);
    setFormModalOpen(true);
  }, []);

  const handleSubmitTicketForm = useCallback(
    async (input: SaveTicketInput) => {
      setSavingForm(true);
      try {
        const saved = await saveTicketRecord(
          input,
          editingTicket?.rawDoc ?? null,
          activeUser,
          rawTickets,
          isCeo
        );
        const savedId = String(saved.id || '');
        setRawTickets((prev) => [
          saved,
          ...prev.filter((item) => String(item.id || '') !== savedId)
        ]);
        setNowMs(Date.now());
        setFormModalOpen(false);
        setEditingTicket(null);
        toast.success(
          editingTicket
            ? `Ticket ${String(saved.codigoTicket || '')} actualizado.`
            : `Ticket ${String(saved.codigoTicket || '')} creado con control SLA.`
        );
      } finally {
        setSavingForm(false);
      }
    },
    [editingTicket, activeUser, rawTickets, isCeo]
  );

  const handleSaveResolution = useCallback(
    async (ticket: EnrichedTicketRecord, patch: TicketResolutionPatch) => {
      setSavingResolution(true);
      try {
        const saved = await saveTicketRecord(
          {
            id: ticket.id,
            codigoTicket: ticket.codigoTicket,
            sedeId: ticket.sedeId || sedeOptions[0]?.id || 'SEDE-GENERAL',
            sedeNombre: ticket.sedeNombre,
            sedeCodigo: ticket.sedeCodigo,
            areaNombre: ticket.areaNombre,
            ubicacionFisica: ticket.ubicacionFisica,
            equipoId: ticket.equipoId,
            equipoCodigo: ticket.equipoCodigo,
            equipoNombre: ticket.equipoNombre,
            priorityKey: ticket.priorityKey,
            statusKey: patch.statusKey,
            titulo: ticket.titulo,
            descripcion: ticket.descripcion,
            solicitanteNombre: ticket.solicitanteNombre,
            solicitanteCargo: ticket.solicitanteCargo,
            solicitanteTelefono: ticket.solicitanteTelefono,
            solicitanteEmail: ticket.solicitanteEmail,
            tecnicoAsignadoUid: patch.tecnicoAsignadoUid,
            tecnicoAsignado: patch.tecnicoAsignado,
            respuestaTecnica: patch.respuestaTecnica,
            fotoEvidenciaUrl: ticket.fotoEvidenciaUrl
          },
          ticket.rawDoc,
          activeUser,
          rawTickets,
          isCeo
        );
        const savedId = String(saved.id || '');
        setRawTickets((prev) =>
          prev.map((item) => (String(item.id || '') === savedId ? saved : item))
        );
        setNowMs(Date.now());
        toast.success(`Seguimiento de ${ticket.codigoTicket} actualizado.`);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el seguimiento.'
        );
      } finally {
        setSavingResolution(false);
      }
    },
    [activeUser, rawTickets, sedeOptions, isCeo]
  );

  const handleEscalateTicket = useCallback(
    async (
      ticket: EnrichedTicketRecord,
      options: EscalateTicketOptions = {}
    ) => {
      setConvertingTicketId(ticket.id);
      try {
        const defaultAssignee =
          options.tecnicoAsignado ||
          (ticket.tecnicoAsignado !== 'Sin asignar'
            ? ticket.tecnicoAsignado
            : directoryStaff[0]?.displayLabel || 'Especialista de Guardia');

        const { workOrder, updatedTicket } = await escalateTicketToWorkOrder(
          ticket,
          workOrders,
          activeUser,
          {
            ...options,
            tecnicoAsignado: defaultAssignee
          },
          isCeo
        );

        setWorkOrders((prev) => [workOrder, ...prev]);
        setRawTickets((prev) =>
          prev.map((item) =>
            String(item.id || '') === ticket.id ? updatedTicket : item
          )
        );
        setNowMs(Date.now());
        toast.success(
          `Ticket ${ticket.codigoTicket} escalado a ${String(workOrder.folio)} (Por Hacer).`
        );
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : 'No se pudo escalar el ticket a Orden de Trabajo.'
        );
      } finally {
        setConvertingTicketId(null);
      }
    },
    [directoryStaff, workOrders, activeUser, isCeo]
  );

  const handleDeleteTicket = useCallback(
    async (ticket: EnrichedTicketRecord, motivo: string) => {
      setDeletingTicket(true);
      try {
        await deleteTicketRecord(ticket, activeUser, motivo, isCeo);
        setRawTickets((prev) =>
          prev.filter((item) => String(item.id || '') !== ticket.id)
        );
        setSelectedTicketId('');
        toast.success(
          `Ticket ${ticket.codigoTicket} eliminado y auditado en bitácora.`
        );
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo eliminar el ticket.'
        );
      } finally {
        setDeletingTicket(false);
      }
    },
    [activeUser, isCeo, setSelectedTicketId]
  );

  const handleExportExcel = useCallback(async () => {
    if (visibleTickets.length === 0) {
      toast.info('No hay tickets visibles para exportar.');
      return;
    }
    setExportingExcel(true);
    try {
      const sheets = buildHelpdeskExportSheets(visibleTickets);
      await exportSheetsToExcel(
        `IGC_Mesa_Ayuda_SLA_${hoyCaracasISO()}.xlsx`,
        sheets
      );
      toast.success('Reporte Excel de Mesa de Ayuda y SLA descargado.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al exportar a Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  }, [visibleTickets]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    onlySlaBreached;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mesa de Ayuda QR"
        subtitle={
          <span className="tabular-nums">
            {kpis.openTicketsCount} solicitudes abiertas · Control de SLA y
            escalamiento a OTs
          </span>
        }
        badge={
          !canManage ? <Badge variant="neutral">Solo lectura</Badge> : undefined
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadBundle(false)}
            >
              Actualizar
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<QrCode className="h-3.5 w-3.5 text-indigo-600" />}
              onClick={() => setQrModalOpen(true)}
            >
              QR de Soporte
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exportingExcel}
              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenNewTicket}
              >
                + Nuevo ticket
              </Button>
            )}
          </>
        }
      />

      {/* Fila simétrica de 4 KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard
          label="Tickets Abiertos"
          value={kpis.openTicketsCount}
          subtext={
            <span className="tabular-nums">
              De {kpis.totalTickets} solicitudes totales en alcance
            </span>
          }
          icon={<LifeBuoy className="h-4 w-4 text-indigo-600" />}
          loading={loading}
        />
        <KpiCard
          label="SLA Vencido / Crítico"
          value={kpis.slaBreachedCount}
          delta={
            kpis.slaBreachedCount > 0
              ? { label: 'Atención prioritaria', tone: 'negative' }
              : { label: '0 vencidos', tone: 'positive' }
          }
          subtext="Superan tiempo objetivo NFPA 99"
          icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
          loading={loading}
        />
        <KpiCard
          label="Escalados a OT"
          value={kpis.escalatedToOtCount}
          subtext="Vinculados con Órdenes de Trabajo"
          icon={<Wrench className="h-4 w-4 text-sky-600" />}
          loading={loading}
        />
        <KpiCard
          label="Cumplimiento SLA"
          value={`${kpis.slaCompliancePct.toFixed(1)}%`}
          delta={{
            label: kpis.slaCompliancePct >= 90 ? 'Meta >= 90%' : 'Bajo meta',
            tone: kpis.slaCompliancePct >= 90 ? 'positive' : 'negative'
          }}
          subtext="Efectividad de respuesta técnica"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          loading={loading}
        />
      </div>

      {/* Barra unificada de filtros */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por folio TKT-00100, falla, solicitante, equipo, sede u OT..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'ALL' | TicketPriorityKey)
              }
              aria-label="Filtrar por prioridad"
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">Todas las prioridades</option>
              {CANONICAL_TICKET_PRIORITIES.map((pKey) => (
                <option key={pKey} value={pKey}>
                  {TICKET_PRIORITY_META[pKey].shortLabel} (
                  {TICKET_PRIORITY_META[pKey].targetHours}h)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlySlaBreached((prev) => !prev)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap',
                onlySlaBreached
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>SLA vencido</span>
            </button>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setPriorityFilter('ALL');
                  setOnlySlaBreached(false);
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap border-t border-slate-100 pt-2.5">
          <div className="flex items-center gap-1 flex-wrap">
            {STATUS_FILTER_PILLS.map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                    active
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
            Mostrando <strong>{visibleTickets.length}</strong> de{' '}
            <strong>{sedeScopedTickets.length}</strong> tickets
          </span>
        </div>
      </Card>

      <HelpdeskTable
        tickets={visibleTickets}
        canManage={canManage}
        canConvert={canConvert}
        convertingTicketId={convertingTicketId}
        onOpenDetail={(id) => setSelectedTicketId(id)}
        onQuickConvertToOt={(ticket) => void handleEscalateTicket(ticket)}
        onOpenNewTicket={handleOpenNewTicket}
      />

      <TicketDetailDrawer
        open={Boolean(selectedTicket)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedTicketId('');
        }}
        ticket={selectedTicket}
        directoryStaff={directoryStaff}
        canManage={canManage}
        canConvert={canConvert}
        canDelete={canDelete}
        savingResolution={savingResolution}
        escalatingOt={convertingTicketId === selectedTicket?.id}
        deletingTicket={deletingTicket}
        onEditTicket={(ticket) => {
          handleOpenEditTicket(ticket);
        }}
        onSaveResolution={handleSaveResolution}
        onEscalateToOt={handleEscalateTicket}
        onDeleteTicket={handleDeleteTicket}
      />

      <TicketFormModal
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        editingTicket={editingTicket}
        activeSedeId={activeSedeId}
        sedeOptions={sedeOptions}
        zones={zones}
        equipment={equipment}
        saving={savingForm}
        onSubmitTicket={handleSubmitTicketForm}
      />

      <HelpdeskQrLinksModal
        open={qrModalOpen}
        onOpenChange={setQrModalOpen}
        activeSedeId={activeSedeId}
        sedeOptions={sedeOptions}
        zones={zones}
        equipment={equipment}
      />
    </div>
  );
}
