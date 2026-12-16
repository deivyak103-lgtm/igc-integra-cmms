import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Check,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import { formatRate, formatUSD } from '../../domain/finance/formatters';
import {
  fromMinorUnits,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import {
  DEFAULT_CATALOGS,
  getMasterCatalogs
} from '../../services/catalogsService';
import {
  computeTreasurySnapshotV3,
  getMasterBudgetsV3,
  getTasaBcvActual,
  getTreasuryAccountsV3,
  getTreasuryMovementsV3,
  saveTasaBcvActual,
  seedDefaultTreasuryAccountsV3
} from '../../services/treasuryV3Service';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  KpiCard,
  MoneyText,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shared/ui';
import { AccountDetailDrawer } from './components/AccountDetailDrawer';
import { AccountFormModal } from './components/AccountFormModal';
import { AccountsTable } from './components/AccountsTable';
import { LedgerTable } from './components/LedgerTable';
import {
  MovementFormDrawer,
  type TreasuryUserIdentity
} from './components/MovementFormDrawer';
import { ReverseMovementModal } from './components/ReverseMovementModal';
import { TreasuryAnalytics } from './components/TreasuryAnalytics';
import {
  ACCOUNT_GROUP_LABELS,
  buildLiquidityGroupSeries,
  buildMonthlyCashflowSeries,
  canUserWriteTreasury,
  filterAccountsByTab,
  filterLedgerMovements,
  sanitizeTreasuryTab,
  type LedgerFilterCriteria,
  type MovementTypeKey,
  type TreasuryAccountComputed,
  type TreasuryMovementRecord,
  type TreasurySnapshotData,
  type TreasuryTabKey
} from './treasuryViewModel';

export interface TreasuryWorkspaceProps {
  usuarioActivo?: TreasuryUserIdentity | null;
  esCEO?: boolean;
  registrarAuditoriaBorrado?: unknown;
}

const CATALOG_MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

const ACTIVE_CXC_STATES = new Set([
  'APROBADO',
  'EN_EJECUCION',
  'EJECUTADO',
  'FACTURADO'
]);

function describeIntegrityAlert(code: string): string {
  if (code === 'TASA_BCV_NO_CONFIGURADA') {
    return 'No hay tasa BCV oficial configurada; los saldos en bolívares requieren tasa vigente para consolidarse en USD.';
  }
  if (code === 'TRANSFERENCIA_MULTIMONEDA_SIN_DESTINO') {
    return 'Se detectó al menos una transferencia multimoneda histórica sin monto destino válido.';
  }
  if (code.startsWith('MOVIMIENTOS_CUENTA_HUERFANA')) {
    return 'Existen movimientos asociados a un identificador de cuenta no presente en el catálogo actual.';
  }
  if (code.startsWith('SALDO_EN_CUENTAS_INACTIVAS')) {
    return 'Hay cuentas marcadas como inactivas que aún conservan saldo contable distinto de cero.';
  }
  return code;
}

export function TreasuryWorkspace({
  usuarioActivo = null,
  esCEO = false
}: TreasuryWorkspaceProps) {
  const canWriteTreasury = canUserWriteTreasury(usuarioActivo?.rol, esCEO);
  const canManageCatalogs =
    Boolean(esCEO) ||
    CATALOG_MANAGEMENT_ROLES.has(String(usuarioActivo?.rol || '').trim());

  const [activeTab, setActiveTab] = useUrlState<TreasuryTabKey>('ttab', 'ALL', {
    sanitize: sanitizeTreasuryTab
  });
  const [selectedAccountId, setSelectedAccountId] = useUrlState<string>(
    'account',
    ''
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const [rawTasaBcv, setRawTasaBcv] = useState<number | null>(null);
  const [rawAccounts, setRawAccounts] = useState<unknown[]>([]);
  const [rawMovements, setRawMovements] = useState<TreasuryMovementRecord[]>([]);
  const [rawBudgets, setRawBudgets] = useState<unknown[]>([]);
  const [catalogLists, setCatalogLists] = useState<{
    categoriasIngreso?: string[];
    categoriasEgreso?: string[];
  }>({
    categoriasIngreso: DEFAULT_CATALOGS.categoriasIngreso,
    categoriasEgreso: DEFAULT_CATALOGS.categoriasEgreso
  });

  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  const [ledgerFilters, setLedgerFilters] = useState<LedgerFilterCriteria>({
    period: 'CURRENT_MONTH',
    type: 'ALL',
    accountId: 'ALL',
    includeAnnulled: true,
    search: ''
  });

  const [movementDrawer, setMovementDrawer] = useState<{
    open: boolean;
    initialType: MovementTypeKey;
    initialAccountId: string;
  }>({
    open: false,
    initialType: 'INGRESO',
    initialAccountId: ''
  });

  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    account: TreasuryAccountComputed | null;
  }>({
    open: false,
    account: null
  });

  const [reverseModalMov, setReverseModalMov] =
    useState<TreasuryMovementRecord | null>(null);

  const loadWorkspaceData = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [tasa, cuentas, movimientos, presupuestos, catData] =
        await Promise.all([
          getTasaBcvActual(),
          getTreasuryAccountsV3(),
          getTreasuryMovementsV3(),
          getMasterBudgetsV3().catch(() => []),
          getMasterCatalogs().catch(() => null)
        ]);

      setRawTasaBcv(tasa);
      setRawAccounts(Array.isArray(cuentas) ? cuentas : []);
      setRawMovements(
        Array.isArray(movimientos)
          ? (movimientos as TreasuryMovementRecord[])
          : []
      );
      setRawBudgets(Array.isArray(presupuestos) ? presupuestos : []);

      if (catData && typeof catData === 'object' && 'listas' in catData) {
        const listas = (
          catData as {
            listas?: {
              categoriasIngreso?: string[];
              categoriasEgreso?: string[];
            };
          }
        ).listas;
        if (listas) {
          setCatalogLists({
            categoriasIngreso:
              listas.categoriasIngreso || DEFAULT_CATALOGS.categoriasIngreso,
            categoriasEgreso:
              listas.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso
          });
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Error al consultar los saldos de Tesorería.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData(false);
  }, [loadWorkspaceData]);

  useEffect(() => {
    const onExternalTreasuryUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ source?: string }>).detail;
      if (detail?.source === 'treasury-workspace') return;
      void loadWorkspaceData(true);
    };
    const onCatalogsUpdated = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          listas?: {
            categoriasIngreso?: string[];
            categoriasEgreso?: string[];
          };
        }>
      ).detail;
      if (detail?.listas) {
        setCatalogLists({
          categoriasIngreso:
            detail.listas.categoriasIngreso ||
            DEFAULT_CATALOGS.categoriasIngreso,
          categoriasEgreso:
            detail.listas.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso
        });
      }
    };

    window.addEventListener('igc-treasury-v3-updated', onExternalTreasuryUpdate);
    window.addEventListener('igc-catalogs-updated', onCatalogsUpdated);
    return () => {
      window.removeEventListener(
        'igc-treasury-v3-updated',
        onExternalTreasuryUpdate
      );
      window.removeEventListener('igc-catalogs-updated', onCatalogsUpdated);
    };
  }, [loadWorkspaceData]);

  const notifyAndReload = useCallback(async () => {
    await loadWorkspaceData(true);
    window.dispatchEvent(
      new CustomEvent('igc-treasury-v3-updated', {
        detail: { source: 'treasury-workspace' }
      })
    );
  }, [loadWorkspaceData]);

  const snapshot = useMemo<TreasurySnapshotData>(
    () =>
      computeTreasurySnapshotV3(
        rawAccounts as never[],
        rawMovements as never[],
        rawTasaBcv as never,
        rawBudgets as never[]
      ) as unknown as TreasurySnapshotData,
    [rawAccounts, rawMovements, rawTasaBcv, rawBudgets]
  );

  const groupSeries = useMemo(
    () => buildLiquidityGroupSeries(snapshot),
    [snapshot]
  );

  const cashflowSeries = useMemo(
    () => buildMonthlyCashflowSeries(rawMovements, 6),
    [rawMovements]
  );

  const filteredLedgerMovements = useMemo(
    () => filterLedgerMovements(rawMovements, ledgerFilters),
    [rawMovements, ledgerFilters]
  );

  const accountsByTab = useMemo(
    () => ({
      ALL: snapshot.cuentas,
      EFECTIVO: filterAccountsByTab(snapshot.cuentas, 'EFECTIVO'),
      BANCOS_BS: filterAccountsByTab(snapshot.cuentas, 'BANCOS_BS'),
      CUSTODIA: filterAccountsByTab(snapshot.cuentas, 'CUSTODIA'),
      DIGITAL: filterAccountsByTab(snapshot.cuentas, 'DIGITAL')
    }),
    [snapshot.cuentas]
  );

  const activeAccountsCount = useMemo(
    () => snapshot.cuentas.filter((c) => c.activa !== false).length,
    [snapshot.cuentas]
  );

  const primaryCajaUsd = useMemo(
    () =>
      snapshot.cuentas.find(
        (c) => c.tipo === 'CAJA_USD' && c.activa !== false
      ) ||
      snapshot.cuentas.find((c) => c.tipo === 'CAJA_USD') ||
      null,
    [snapshot.cuentas]
  );

  const selectedAccount = useMemo(
    () =>
      selectedAccountId
        ? snapshot.cuentas.find((c) => c.id === selectedAccountId) || null
        : null,
    [selectedAccountId, snapshot.cuentas]
  );

  const accountNamesMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of snapshot.cuentas) {
      map.set(c.id, c.nombre);
    }
    return map;
  }, [snapshot.cuentas]);

  const pendingBudgetsCount = useMemo(
    () =>
      snapshot.presupuestosEnriquecidos.filter(
        (b) => ACTIVE_CXC_STATES.has(b.estado) && b.saldoPendienteUsd > 0
      ).length,
    [snapshot.presupuestosEnriquecidos]
  );

  const totalBsEquivalentUsd = useMemo(() => {
    try {
      return fromMinorUnits(
        toMinorUnits(snapshot.totalesGrupo.cajaBsUsd) +
          toMinorUnits(snapshot.totalesGrupo.bancosBsUsd)
      );
    } catch {
      return 0;
    }
  }, [snapshot.totalesGrupo.bancosBsUsd, snapshot.totalesGrupo.cajaBsUsd]);

  const startEditingRate = () => {
    if (!canWriteTreasury) return;
    setRateDraft(
      snapshot.tasaBcvActual !== null ? String(snapshot.tasaBcvActual) : ''
    );
    setEditingRate(true);
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRate) return;

    setSavingRate(true);
    try {
      const saved = await saveTasaBcvActual(rateDraft, usuarioActivo as never);
      toast.success(`Tasa BCV actualizada a Bs. ${formatRate(saved)}.`);
      setEditingRate(false);
      await notifyAndReload();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la tasa BCV.'
      );
    } finally {
      setSavingRate(false);
    }
  };

  const handleSeedDefaultAccounts = async () => {
    if (!canWriteTreasury || seedingDefaults) return;
    setSeedingDefaults(true);
    try {
      await seedDefaultTreasuryAccountsV3();
      toast.success('Se inicializaron las 9 cuentas corporativas base.');
      await notifyAndReload();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudieron inicializar las cuentas base.'
      );
    } finally {
      setSeedingDefaults(false);
    }
  };

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const accountRows = snapshot.cuentas.map((c) => ({
        nombre: c.nombre,
        grupo: ACCOUNT_GROUP_LABELS[c.tipo] ?? c.tipo,
        moneda: c.moneda,
        estado: c.activa === false ? 'INACTIVA' : 'ACTIVA',
        titular: c.titular || '',
        saldoInicial: c.saldoInicial,
        ingresos: c.ingresos,
        egresos: c.egresos,
        saldoNativo: c.saldoActual,
        equivalenteUsd:
          c.moneda === 'BS' && !snapshot.tasaBcvValida ? '' : c.equivalenteUsd
      }));

      const ledgerRows = filteredLedgerMovements.map((m) => ({
        fecha: m.fecha,
        tipo: m.tipo,
        estado: m.anulado ? 'ANULADO' : 'VIGENTE',
        cuentaOrigen: accountNamesMap.get(m.cuentaId) || m.cuentaId,
        cuentaDestino: m.cuentaDestinoId
          ? accountNamesMap.get(m.cuentaDestinoId) || m.cuentaDestinoId
          : '',
        concepto: m.concepto,
        categoria: m.categoria || '',
        presupuesto: m.presupuestoCodigo || '',
        referencia: m.referencia || '',
        moneda: m.moneda,
        montoNativo: m.montoOriginal,
        tasaBcv: m.moneda === 'BS' || m.monedaDestino === 'BS'
          ? Number(m.tasaBcvAplicada || 0)
          : 1,
        equivalenteUsd: m.equivalenteUsd,
        usuario: m.usuarioNombre || m.usuarioEmail || ''
      }));

      await exportSheetsToExcel(`Tesoreria_IGC_${hoyCaracasISO()}`, [
        {
          name: 'Resumen y Cuentas',
          columns: [
            { header: 'Cuenta', key: 'nombre', width: 32 },
            { header: 'Grupo', key: 'grupo', width: 20 },
            { header: 'Moneda', key: 'moneda', width: 10 },
            { header: 'Estado', key: 'estado', width: 12 },
            { header: 'Titular', key: 'titular', width: 24 },
            {
              header: 'Saldo Inicial',
              key: 'saldoInicial',
              width: 16,
              numFmt: '#,##0.00'
            },
            {
              header: 'Ingresos',
              key: 'ingresos',
              width: 16,
              numFmt: '#,##0.00'
            },
            {
              header: 'Egresos',
              key: 'egresos',
              width: 16,
              numFmt: '#,##0.00'
            },
            {
              header: 'Saldo Actual Nativo',
              key: 'saldoNativo',
              width: 20,
              numFmt: '#,##0.00'
            },
            {
              header: 'Equivalente USD',
              key: 'equivalenteUsd',
              width: 18,
              numFmt: '#,##0.00'
            }
          ],
          rows: accountRows
        },
        {
          name: 'Libro Diario Filtrado',
          columns: [
            { header: 'Fecha', key: 'fecha', width: 13 },
            { header: 'Tipo', key: 'tipo', width: 16 },
            { header: 'Estado', key: 'estado', width: 12 },
            { header: 'Cuenta Origen', key: 'cuentaOrigen', width: 28 },
            { header: 'Cuenta Destino', key: 'cuentaDestino', width: 28 },
            { header: 'Concepto', key: 'concepto', width: 36 },
            { header: 'Categoría', key: 'categoria', width: 24 },
            { header: 'Presupuesto', key: 'presupuesto', width: 18 },
            { header: 'Referencia', key: 'referencia', width: 18 },
            { header: 'Moneda', key: 'moneda', width: 10 },
            {
              header: 'Monto Nativo',
              key: 'montoNativo',
              width: 16,
              numFmt: '#,##0.00'
            },
            {
              header: 'Tasa BCV',
              key: 'tasaBcv',
              width: 14,
              numFmt: '#,##0.0000'
            },
            {
              header: 'Equivalente USD',
              key: 'equivalenteUsd',
              width: 18,
              numFmt: '#,##0.00'
            },
            { header: 'Registrado Por', key: 'usuario', width: 24 }
          ],
          rows: ledgerRows
        }
      ]);

      toast.success('Libro Excel de Tesorería generado.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar el archivo Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const openMovementDrawer = (
    initialType: MovementTypeKey = 'INGRESO',
    initialAccountId = ''
  ) => {
    setMovementDrawer({
      open: true,
      initialType,
      initialAccountId
    });
  };

  const showIntegrityBanner =
    !loading &&
    (!snapshot.tasaBcvValida ||
      snapshot.alertasIntegridad.length > 0 ||
      snapshot.movimientosCuentaHuerfana.length > 0);

  const accountModalHasMovements = useMemo(() => {
    const targetId = accountModal.account?.id;
    if (!targetId) return false;
    return rawMovements.some(
      (m) => m.cuentaId === targetId || m.cuentaDestinoId === targetId
    );
  }, [accountModal.account?.id, rawMovements]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tesorería Multi-Caja"
        subtitle={`${activeAccountsCount} ${
          activeAccountsCount === 1 ? 'cuenta activa' : 'cuentas activas'
        } · Contabilidad bimonetaria sin duplicación`}
        badge={
          !canWriteTreasury ? (
            <Badge variant="neutral">
              <Lock className="h-3 w-3" />
              Solo lectura
            </Badge>
          ) : undefined
        }
        actions={
          <>
            {editingRate && canWriteTreasury ? (
              <form
                onSubmit={handleSaveRate}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50/70 px-2 py-1"
              >
                <span className="text-xs font-semibold text-indigo-900 whitespace-nowrap">
                  BCV Bs.
                </span>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  value={rateDraft}
                  onChange={(e) => setRateDraft(e.target.value)}
                  autoFocus
                  required
                  placeholder="Tasa"
                  className="h-6 w-24 rounded border border-indigo-300 bg-white px-2 text-xs font-bold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingRate}
                  aria-label="Guardar tasa BCV"
                  className="inline-flex h-6 w-6 items-center justify-center rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={savingRate}
                  aria-label="Cancelar edición de tasa"
                  onClick={() => setEditingRate(false)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-200/70"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : snapshot.tasaBcvValida && snapshot.tasaBcvActual !== null ? (
              <button
                type="button"
                disabled={!canWriteTreasury}
                onClick={startEditingRate}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap',
                  canWriteTreasury &&
                    'hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-800 transition-colors cursor-pointer'
                )}
              >
                <span className="text-slate-500 font-medium">Tasa BCV:</span>
                <span>Bs. {formatRate(snapshot.tasaBcvActual)}</span>
                {canWriteTreasury && (
                  <Pencil className="h-3 w-3 text-slate-400" />
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canWriteTreasury}
                onClick={startEditingRate}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 whitespace-nowrap',
                  canWriteTreasury && 'hover:bg-amber-100 cursor-pointer'
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>
                  {canWriteTreasury ? 'Fijar tasa BCV' : 'Sin tasa BCV'}
                </span>
              </button>
            )}

            <Button
              variant="ghost"
              size="sm"
              aria-label="Actualizar saldos"
              leftIcon={
                <RefreshCw
                  className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
                />
              }
              onClick={() => void loadWorkspaceData(true)}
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

            {canWriteTreasury && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Landmark className="h-3.5 w-3.5" />}
                  onClick={() => openMovementDrawer('SALDO_INICIAL')}
                >
                  Saldo inicial
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => openMovementDrawer('INGRESO')}
                >
                  + Registrar movimiento
                </Button>
              </>
            )}
          </>
        }
      />

      {showIntegrityBanner && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {snapshot.alertasIntegridad.map((code) => (
              <p key={code} className="font-medium">
                {describeIntegrityAlert(code)}
              </p>
            ))}
            {snapshot.alertasIntegridad.length === 0 &&
              !snapshot.tasaBcvValida && (
                <p className="font-medium">
                  {describeIntegrityAlert('TASA_BCV_NO_CONFIGURADA')}
                </p>
              )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="Liquidez Total Consolidada"
          icon={<DollarSign className="h-4 w-4" />}
          value={formatUSD(snapshot.liquidezTotalUsd)}
          delta={
            snapshot.variacionCambiariaNoRealizadaUsd === null
              ? { label: 'Sin tasa BCV', tone: 'neutral' }
              : {
                  label: `Var. ${formatUSD(
                    snapshot.variacionCambiariaNoRealizadaUsd,
                    { showSign: true }
                  )}`,
                  tone:
                    snapshot.variacionCambiariaNoRealizadaUsd > 0
                      ? 'positive'
                      : snapshot.variacionCambiariaNoRealizadaUsd < 0
                      ? 'negative'
                      : 'neutral'
                }
          }
          subtext={
            <span className="tabular-nums">
              Caja USD {formatUSD(snapshot.totalesGrupo.cajaUsd)} · Custodia{' '}
              {formatUSD(snapshot.totalesGrupo.custodiaUsd)} · Bs eq.{' '}
              {snapshot.tasaBcvValida
                ? formatUSD(totalBsEquivalentUsd)
                : 'Sin tasa'}
            </span>
          }
        />

        <KpiCard
          loading={loading}
          label="Reserva Caja USD vs. Libre"
          icon={<ShieldCheck className="h-4 w-4" />}
          action={
            canWriteTreasury && primaryCajaUsd ? (
              <button
                type="button"
                title="Ajustar base mínima de Caja Principal USD"
                aria-label="Ajustar base mínima de Caja Principal USD"
                onClick={() =>
                  setAccountModal({ open: true, account: primaryCajaUsd })
                }
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            ) : undefined
          }
          value={
            snapshot.deficitReservaCajaUsd > 0 ? (
              <span className="text-rose-600 tabular-nums whitespace-nowrap">
                Déficit -{formatUSD(snapshot.deficitReservaCajaUsd)}
              </span>
            ) : (
              <span className="text-emerald-700 tabular-nums whitespace-nowrap">
                Libre +{formatUSD(snapshot.efectivoLibreCajaUsd)}
              </span>
            )
          }
          delta={
            snapshot.deficitReservaCajaUsd > 0
              ? { label: 'Bajo base', tone: 'negative' }
              : { label: 'Cubierta', tone: 'positive' }
          }
          subtext={
            <span className="tabular-nums">
              Base: {formatUSD(snapshot.baseMinimaUsd)} · Libre consolidado:{' '}
              {formatUSD(snapshot.liquidezLibreConsolidadaUsd)}
            </span>
          }
        />

        <KpiCard
          loading={loading}
          label="Cuentas por Cobrar (CxC)"
          icon={<FileText className="h-4 w-4" />}
          value={formatUSD(snapshot.totalPorCobrarUsd)}
          delta={
            pendingBudgetsCount > 0
              ? {
                  label: `${pendingBudgetsCount} ${
                    pendingBudgetsCount === 1 ? 'activo' : 'activos'
                  }`,
                  tone: 'neutral'
                }
              : { label: 'Al día', tone: 'positive' }
          }
          subtext={
            <span className="tabular-nums">
              {pendingBudgetsCount}{' '}
              {pendingBudgetsCount === 1
                ? 'presupuesto aprobado/facturado con saldo'
                : 'presupuestos aprobados/facturados con saldo'}
            </span>
          }
        />

        <KpiCard
          loading={loading}
          label="Flujo Neto Operativo"
          icon={<TrendingUp className="h-4 w-4" />}
          value={
            <MoneyText
              amount={snapshot.utilidadOperativaCajaUsd}
              currency="USD"
              showSign
              tone="auto"
              className="text-xl font-bold"
            />
          }
          subtext={
            <span className="tabular-nums">
              Ing. {formatUSD(snapshot.ingresosOperativosUsd)} · Egr.{' '}
              {formatUSD(snapshot.egresosOperativosUsd)}
            </span>
          }
        />
      </div>

      <TreasuryAnalytics
        groupSeries={groupSeries}
        cashflowSeries={cashflowSeries}
        tasaBcvValida={snapshot.tasaBcvValida}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(sanitizeTreasuryTab(val))}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border border-slate-200/90 bg-white px-4">
          <TabsList className="border-b-0 w-auto">
            <TabsTrigger value="ALL" count={accountsByTab.ALL.length}>
              Todas las cuentas
            </TabsTrigger>
            <TabsTrigger value="EFECTIVO" count={accountsByTab.EFECTIVO.length}>
              Efectivo (USD / Bs)
            </TabsTrigger>
            <TabsTrigger
              value="BANCOS_BS"
              count={accountsByTab.BANCOS_BS.length}
            >
              Bancos Bs
            </TabsTrigger>
            <TabsTrigger value="CUSTODIA" count={accountsByTab.CUSTODIA.length}>
              Custodia Socios
            </TabsTrigger>
            <TabsTrigger value="DIGITAL" count={accountsByTab.DIGITAL.length}>
              Digital
            </TabsTrigger>
            <TabsTrigger value="LEDGER" count={filteredLedgerMovements.length}>
              Libro Diario
            </TabsTrigger>
          </TabsList>

          {canWriteTreasury && activeTab !== 'LEDGER' && (
            <Button
              variant="ghost"
              size="sm"
              className="text-indigo-700 hover:bg-indigo-50"
              leftIcon={<Wallet className="h-3.5 w-3.5" />}
              onClick={() => setAccountModal({ open: true, account: null })}
            >
              + Cuenta
            </Button>
          )}
        </div>

        {(
          ['ALL', 'EFECTIVO', 'BANCOS_BS', 'CUSTODIA', 'DIGITAL'] as const
        ).map((tabKey) => (
          <TabsContent key={tabKey} value={tabKey} className="pt-3">
            <AccountsTable
              accounts={accountsByTab[tabKey]}
              totalAccountsCount={snapshot.cuentas.length}
              tasaBcvValida={snapshot.tasaBcvValida}
              canWriteTreasury={canWriteTreasury}
              seedingDefaults={seedingDefaults}
              onSeedDefaults={() => void handleSeedDefaultAccounts()}
              onOpenAccount={(accountId) => setSelectedAccountId(accountId)}
              onQuickMovement={(acc) => openMovementDrawer('INGRESO', acc.id)}
            />
          </TabsContent>
        ))}

        <TabsContent value="LEDGER" className="pt-3">
          <LedgerTable
            movements={filteredLedgerMovements}
            accounts={snapshot.cuentas}
            filters={ledgerFilters}
            onFiltersChange={setLedgerFilters}
            canWriteTreasury={canWriteTreasury}
            onReverseMovement={(mov) => setReverseModalMov(mov)}
            onOpenAccount={(accountId) => setSelectedAccountId(accountId)}
          />
        </TabsContent>
      </Tabs>

      <AccountDetailDrawer
        account={selectedAccount}
        open={Boolean(selectedAccount)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedAccountId('');
        }}
        movements={rawMovements}
        allAccounts={snapshot.cuentas}
        tasaBcvValida={snapshot.tasaBcvValida}
        canWriteTreasury={canWriteTreasury}
        onQuickMovement={(acc, presetType) =>
          openMovementDrawer(presetType, acc.id)
        }
        onEditAccount={(acc) => setAccountModal({ open: true, account: acc })}
        onReverseMovement={(mov) => setReverseModalMov(mov)}
      />

      <MovementFormDrawer
        open={movementDrawer.open}
        onOpenChange={(open) =>
          setMovementDrawer((prev) => ({ ...prev, open }))
        }
        initialType={movementDrawer.initialType}
        initialAccountId={movementDrawer.initialAccountId}
        accounts={snapshot.cuentas}
        tasaBcvActual={snapshot.tasaBcvActual}
        budgets={snapshot.presupuestosEnriquecidos}
        catalogs={catalogLists}
        canManageCatalogs={canManageCatalogs}
        onCatalogUpdated={(updated) => {
          if (updated && typeof updated === 'object' && 'listas' in updated) {
            const listas = (
              updated as {
                listas?: {
                  categoriasIngreso?: string[];
                  categoriasEgreso?: string[];
                };
              }
            ).listas;
            if (listas) {
              setCatalogLists({
                categoriasIngreso:
                  listas.categoriasIngreso ||
                  DEFAULT_CATALOGS.categoriasIngreso,
                categoriasEgreso:
                  listas.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso
              });
            }
          }
        }}
        usuarioActivo={usuarioActivo}
        onSuccess={notifyAndReload}
      />

      <AccountFormModal
        open={accountModal.open}
        onOpenChange={(open) =>
          setAccountModal((prev) => ({ ...prev, open }))
        }
        accountToEdit={accountModal.account}
        hasMovements={accountModalHasMovements}
        onSuccess={notifyAndReload}
      />

      <ReverseMovementModal
        movement={reverseModalMov}
        accountName={
          reverseModalMov
            ? accountNamesMap.get(reverseModalMov.cuentaId)
            : undefined
        }
        open={Boolean(reverseModalMov)}
        onOpenChange={(open) => {
          if (!open) setReverseModalMov(null);
        }}
        usuarioActivo={usuarioActivo}
        onSuccess={notifyAndReload}
      />
    </div>
  );
}

export default TreasuryWorkspace;
