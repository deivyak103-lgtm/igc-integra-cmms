import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  TrendingUp
} from 'lucide-react';
import { formatRate, formatUSD } from '../../domain/finance/formatters';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import {
  enrichBudgetsWithTreasury,
  getMasterBudgetsV3,
  getTasaBcvActual,
  getTreasuryMovementsV3
} from '../../services/treasuryV3Service';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  KpiCard,
  MoneyText,
  PageHeader
} from '../../shared/ui';
import {
  buildPortfolioExportSheets,
  canUserWriteBudget,
  canUserWriteFiscal,
  computeBudgetsKpis,
  filterBudgets,
  type BudgetFilterCriteria,
  type BudgetWorkspaceMode,
  type EnrichedMasterBudget,
  type LinkedTreasuryMovement
} from './budgetsViewModel';
import { BudgetDetailDrawer } from './components/BudgetDetailDrawer';
import {
  BudgetFormModal,
  type BudgetUserIdentity
} from './components/BudgetFormModal';
import { BudgetsTable } from './components/BudgetsTable';
import { SeniatInvoiceModal } from './components/SeniatInvoiceModal';

export interface BudgetsWorkspaceProps {
  modoInicial?: BudgetWorkspaceMode;
  modoModulo?: string;
  usuarioActivo?: BudgetUserIdentity | null;
  esCEO?: boolean;
  sedeActiva?: unknown;
}

export function BudgetsWorkspace({
  modoInicial,
  modoModulo,
  usuarioActivo = null,
  esCEO = false
}: BudgetsWorkspaceProps) {
  const mode: BudgetWorkspaceMode =
    modoInicial === 'FISCAL' || modoModulo === 'FISCAL'
      ? 'FISCAL'
      : 'COMERCIAL';

  const canWriteBudget = canUserWriteBudget(usuarioActivo?.rol, esCEO);
  const canWriteFiscal = canUserWriteFiscal(usuarioActivo?.rol, esCEO);

  const [selectedBudgetId, setSelectedBudgetId] = useUrlState<string>(
    'budget',
    ''
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const [rawBudgets, setRawBudgets] = useState<unknown[]>([]);
  const [rawMovements, setRawMovements] = useState<LinkedTreasuryMovement[]>(
    []
  );
  const [tasaBcv, setTasaBcv] = useState<number | null>(null);

  const [filters, setFilters] = useState<BudgetFilterCriteria>({
    origin: 'ALL',
    state: 'ALL',
    onlyWithBalance: false,
    onlyWithInvoices: false,
    search: ''
  });

  const [budgetModal, setBudgetModal] = useState<{
    open: boolean;
    budget: EnrichedMasterBudget | null;
  }>({
    open: false,
    budget: null
  });

  const [invoiceModalBudget, setInvoiceModalBudget] =
    useState<EnrichedMasterBudget | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [budgetsData, movementsData, currentRate] = await Promise.all([
        getMasterBudgetsV3(),
        getTreasuryMovementsV3(),
        getTasaBcvActual().catch(() => null)
      ]);

      setRawBudgets(Array.isArray(budgetsData) ? budgetsData : []);
      setRawMovements(
        Array.isArray(movementsData)
          ? (movementsData as LinkedTreasuryMovement[])
          : []
      );
      setTasaBcv(currentRate);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la Cartera Maestra de Presupuestos.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    const onExternalUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ source?: string }>).detail;
      if (detail?.source === 'budgets-workspace') return;
      void loadData(true);
    };
    window.addEventListener('igc-treasury-v3-updated', onExternalUpdate);
    return () =>
      window.removeEventListener('igc-treasury-v3-updated', onExternalUpdate);
  }, [loadData]);

  const notifyAndReload = useCallback(async () => {
    await loadData(true);
    window.dispatchEvent(
      new CustomEvent('igc-treasury-v3-updated', {
        detail: { source: 'budgets-workspace' }
      })
    );
  }, [loadData]);

  const enrichedBudgets = useMemo<EnrichedMasterBudget[]>(
    () =>
      enrichBudgetsWithTreasury(
        rawBudgets as never[],
        rawMovements as never[]
      ) as unknown as EnrichedMasterBudget[],
    [rawBudgets, rawMovements]
  );

  const filteredBudgets = useMemo(
    () => filterBudgets(enrichedBudgets, filters),
    [enrichedBudgets, filters]
  );

  const kpis = useMemo(
    () => computeBudgetsKpis(enrichedBudgets),
    [enrichedBudgets]
  );

  const selectedBudget = useMemo(
    () =>
      selectedBudgetId
        ? enrichedBudgets.find((b) => b.id === selectedBudgetId) || null
        : null,
    [selectedBudgetId, enrichedBudgets]
  );

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const sheets = buildPortfolioExportSheets(filteredBudgets);
      await exportSheetsToExcel(
        `Cartera_SENIAT_IGC_${hoyCaracasISO()}`,
        sheets
      );
      toast.success('Libro Excel de Cartera Maestra y SENIAT generado.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar la cartera a Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const headerBadge = !canWriteBudget ? (
    <Badge variant="neutral">
      <Lock className="h-3 w-3" />
      Solo lectura
    </Badge>
  ) : !canWriteFiscal ? (
    <Badge variant="neutral">
      <Lock className="h-3 w-3" />
      Solo lectura fiscal
    </Badge>
  ) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          mode === 'FISCAL'
            ? 'Administración Fiscal y SENIAT'
            : 'Cartera Maestra de Presupuestos'
        }
        subtitle={
          mode === 'FISCAL'
            ? 'Control de facturas, N° de control, retenciones IVA/ISLR e IGTF 3%'
            : 'Servicios APU, venta de equipos e históricos · Rentabilidad neta sin IVA'
        }
        badge={headerBadge}
        actions={
          <>
            {tasaBcv !== null ? (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                <span className="text-slate-500 font-medium">Tasa BCV:</span>
                <span>Bs. {formatRate(tasaBcv)}</span>
              </span>
            ) : (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 whitespace-nowrap">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>Sin tasa BCV</span>
              </span>
            )}

            <Button
              variant="ghost"
              size="sm"
              leftIcon={
                <RefreshCw
                  className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
                />
              }
              onClick={() => void loadData(true)}
            >
              Actualizar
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

            {canWriteBudget && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setBudgetModal({ open: true, budget: null })}
              >
                Nuevo presupuesto
              </Button>
            )}
          </>
        }
      />

      {mode === 'FISCAL' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            loading={loading}
            label="Total Facturado SENIAT"
            icon={<Receipt className="h-4 w-4" />}
            value={formatUSD(kpis.totalFacturadoSeniatUsd)}
            delta={{
              label: `${kpis.totalInvoicesCount} ${
                kpis.totalInvoicesCount === 1 ? 'doc.' : 'docs.'
              }`,
              tone: 'neutral'
            }}
            subtext="Facturas y notas fiscales activas en cartera"
          />

          <KpiCard
            loading={loading}
            label="Retenciones IVA + ISLR"
            icon={<FileText className="h-4 w-4" />}
            value={formatUSD(kpis.totalRetencionesUsd)}
            subtext={
              <span className="tabular-nums">
                IVA {formatUSD(kpis.totalRetencionesIvaUsd)} · ISLR{' '}
                {formatUSD(kpis.totalRetencionesIslrUsd)}
              </span>
            }
          />

          <KpiCard
            loading={loading}
            label="Pendiente por Cobrar (CxC)"
            icon={<DollarSign className="h-4 w-4" />}
            value={formatUSD(kpis.totalPendingUsd)}
            delta={
              kpis.pendingCount > 0
                ? { label: `${kpis.pendingCount} con saldo`, tone: 'neutral' }
                : { label: 'Al día', tone: 'positive' }
            }
            subtext="Neto exigible tras abonos, retenciones y NC"
          />

          <KpiCard
            loading={loading}
            label="Aprobados sin Facturar"
            icon={<Clock className="h-4 w-4" />}
            value={String(kpis.approvedPendingInvoiceCount)}
            delta={
              kpis.approvedPendingInvoiceCount > 0
                ? { label: 'Por facturar', tone: 'neutral' }
                : { label: 'Al día', tone: 'positive' }
            }
            subtext="Proyectos aprobados o en ejecución sin factura SENIAT"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            loading={loading}
            label="Cartera Activa"
            icon={<FileText className="h-4 w-4" />}
            value={formatUSD(kpis.totalPortfolioUsd)}
            delta={{
              label: `${kpis.activeCount} ${
                kpis.activeCount === 1 ? 'activo' : 'activos'
              }`,
              tone: 'neutral'
            }}
            subtext={
              <span className="tabular-nums">
                Base sin IVA: {formatUSD(kpis.totalBaseSinIvaUsd)}
              </span>
            }
          />

          <KpiCard
            loading={loading}
            label="Cobrado + Retenciones"
            icon={<CheckCircle2 className="h-4 w-4" />}
            value={formatUSD(kpis.totalCollectedPlusRetUsd)}
            delta={{
              label: `${kpis.globalCollectionPct.toFixed(1)}%`,
              tone: kpis.globalCollectionPct > 0 ? 'positive' : 'neutral'
            }}
            subtext={
              <span className="tabular-nums">
                Retenciones fiscales: {formatUSD(kpis.totalRetencionesUsd)}
              </span>
            }
          />

          <KpiCard
            loading={loading}
            label="Saldo Pendiente (CxC)"
            icon={<DollarSign className="h-4 w-4" />}
            value={formatUSD(kpis.totalPendingUsd)}
            delta={
              kpis.pendingCount > 0
                ? { label: `${kpis.pendingCount} con saldo`, tone: 'neutral' }
                : { label: 'Al día', tone: 'positive' }
            }
            subtext={
              <span className="tabular-nums">
                {kpis.pendingCount}{' '}
                {kpis.pendingCount === 1
                  ? 'presupuesto activo con saldo'
                  : 'presupuestos activos con saldo'}
              </span>
            }
          />

          <KpiCard
            loading={loading}
            label="Utilidad Neta Real (s/IVA)"
            icon={<TrendingUp className="h-4 w-4" />}
            value={
              <MoneyText
                amount={kpis.totalUtilityUsd}
                currency="USD"
                showSign
                tone="auto"
                className="text-xl font-bold"
              />
            }
            delta={
              kpis.weightedMarginPct !== null
                ? {
                    label: `${kpis.weightedMarginPct.toFixed(1)}% pond.`,
                    tone: kpis.weightedMarginPct >= 0 ? 'positive' : 'negative'
                  }
                : { label: 'Sin base', tone: 'neutral' }
            }
            subtext={
              <span className="tabular-nums">
                Sobre {kpis.measuredUtilityCount}{' '}
                {kpis.measuredUtilityCount === 1
                  ? 'proyecto con desglose'
                  : 'proyectos con desglose'}
              </span>
            }
          />
        </div>
      )}

      <BudgetsTable
        mode={mode}
        budgets={filteredBudgets}
        totalBudgetsCount={enrichedBudgets.length}
        filters={filters}
        onFiltersChange={setFilters}
        canWriteBudget={canWriteBudget}
        canWriteFiscal={canWriteFiscal}
        onOpenBudget={(id) => setSelectedBudgetId(id)}
        onNewBudget={() => setBudgetModal({ open: true, budget: null })}
        onIssueInvoice={(budget) => setInvoiceModalBudget(budget)}
      />

      <BudgetDetailDrawer
        budget={selectedBudget}
        open={Boolean(selectedBudget)}
        onOpenChange={(open) => {
          if (!open) setSelectedBudgetId('');
        }}
        movements={rawMovements}
        canWriteBudget={canWriteBudget}
        canWriteFiscal={canWriteFiscal}
        onEditBudget={(budget) => setBudgetModal({ open: true, budget })}
        onIssueInvoice={(budget) => setInvoiceModalBudget(budget)}
      />

      <BudgetFormModal
        open={budgetModal.open}
        onOpenChange={(open) => setBudgetModal((prev) => ({ ...prev, open }))}
        budgetToEdit={budgetModal.budget}
        nextSequenceHint={enrichedBudgets.length + 1}
        usuarioActivo={usuarioActivo}
        onSuccess={notifyAndReload}
      />

      <SeniatInvoiceModal
        budget={invoiceModalBudget}
        tasaBcvActual={tasaBcv}
        open={Boolean(invoiceModalBudget)}
        onOpenChange={(open) => {
          if (!open) setInvoiceModalBudget(null);
        }}
        usuarioActivo={usuarioActivo}
        onSuccess={notifyAndReload}
      />
    </div>
  );
}

export default BudgetsWorkspace;
