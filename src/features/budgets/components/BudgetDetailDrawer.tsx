import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  HelpCircle,
  Info,
  Lock,
  Pencil,
  Receipt,
  Wallet
} from 'lucide-react';
import { formatRate, formatUSD, formatVES } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  MoneyText,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip
} from '../../../shared/ui';
import {
  BUDGET_ORIGIN_META,
  COST_SOURCE_META,
  classifyBudgetOrigin,
  getBudgetLinkedMovements,
  getBudgetStateBadgeMeta,
  normalizeBudgetState,
  type BudgetCostSource,
  type EnrichedMasterBudget,
  type LinkedTreasuryMovement
} from '../budgetsViewModel';

export interface BudgetDetailDrawerProps {
  budget: EnrichedMasterBudget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  movements: LinkedTreasuryMovement[];
  canWriteBudget: boolean;
  canWriteFiscal: boolean;
  onEditBudget: (budget: EnrichedMasterBudget) => void;
  onIssueInvoice: (budget: EnrichedMasterBudget) => void;
}

export function BudgetDetailDrawer({
  budget,
  open,
  onOpenChange,
  movements,
  canWriteBudget,
  canWriteFiscal,
  onEditBudget,
  onIssueInvoice
}: BudgetDetailDrawerProps) {
  const [innerTab, setInnerTab] = useState<'treasury' | 'seniat' | 'meta'>('treasury');

  const linkedMovements = useMemo(
    () => getBudgetLinkedMovements(movements, budget),
    [movements, budget]
  );

  if (!budget) {
    return (
      <Drawer
        open={false}
        onOpenChange={onOpenChange}
        size="2xl"
        title="Detalle 360° de presupuesto"
      >
        <div />
      </Drawer>
    );
  }

  const origin = classifyBudgetOrigin(budget);
  const originMeta = BUDGET_ORIGIN_META[origin];
  const stateMeta = getBudgetStateBadgeMeta(budget.estado);
  const normState = normalizeBudgetState(budget.estado);
  const isBlockedForInvoice =
    normState === 'ANULADO' || normState === 'RECHAZADO';

  const costMeta =
    COST_SOURCE_META[budget.origenCosto as BudgetCostSource] ??
    COST_SOURCE_META.SIN_COSTOS;

  const pct = Math.max(0, Math.min(100, Number(budget.avanceCobroPct || 0)));
  const invoices = Array.isArray(budget.facturasSeniat)
    ? budget.facturasSeniat
    : [];

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={`${budget.codigo} · ${budget.clienteNombre}`}
      description={
        [
          budget.clienteRif ? `RIF ${budget.clienteRif}` : null,
          `Emisión ${budget.fechaEmision}`,
          budget.titulo
        ]
          .filter(Boolean)
          .join(' · ')
      }
      headerActions={
        <div className="flex items-center gap-1.5">
          <Badge variant={originMeta.variant}>{originMeta.shortLabel}</Badge>
          <Badge variant={stateMeta.variant}>{stateMeta.label}</Badge>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {canWriteBudget && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => onEditBudget(budget)}
              >
                Editar presupuesto
              </Button>
            )}

            {canWriteFiscal && !isBlockedForInvoice && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Receipt className="h-3.5 w-3.5" />}
                onClick={() => onIssueInvoice(budget)}
              >
                + Factura SENIAT
              </Button>
            )}

            {!canWriteFiscal && (
              <Badge variant="neutral">
                <Lock className="h-3 w-3" />
                Solo lectura fiscal
              </Badge>
            )}
          </div>

          {budget.soloLecturaLegacy && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
              Al editar o facturar se promueve a Cartera Maestra conservando abonos
            </span>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-700">
                Avance financiero de cobro y retenciones
              </span>
              <p className="text-[11px] text-slate-500">
                (Cobrado en Tesorería + Retenciones SENIAT) / Total exigible
              </p>
            </div>
            <span className="text-sm font-bold text-indigo-700 tabular-nums whitespace-nowrap">
              {pct.toFixed(1)}%
            </span>
          </div>

          <svg
            viewBox="0 0 100 4"
            preserveAspectRatio="none"
            className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
            aria-hidden="true"
          >
            <rect
              x={0}
              y={0}
              width={pct}
              height={4}
              className="fill-indigo-600"
            />
          </svg>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Total oferta</span>
              <MoneyText
                amount={budget.totalUsd}
                currency="USD"
                className="text-sm font-bold text-slate-900"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Cobrado caja</span>
              <MoneyText
                amount={budget.cobradoTotalUsd}
                currency="USD"
                tone="positive"
                className="text-sm font-bold"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Retenciones</span>
              <MoneyText
                amount={budget.totalRetencionesUsd}
                currency="USD"
                className="text-sm font-bold text-amber-800"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Saldo pendiente</span>
              <MoneyText
                amount={budget.saldoPendienteUsd}
                currency="USD"
                className={cn(
                  'text-sm font-bold',
                  budget.saldoPendienteUsd > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                )}
              />
            </div>
          </div>

          {budget.sobrepagoUsd > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="tabular-nums">
                Sobrepago detectado por{' '}
                <strong>{formatUSD(budget.sobrepagoUsd)}</strong> respecto al total exigible neto.
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
            <span className="text-xs font-medium text-slate-500 block">
              Base sin IVA
            </span>
            <MoneyText
              amount={budget.baseIngresoSinIvaUsd}
              currency="USD"
              className="text-base font-bold text-slate-900"
            />
            <span className="text-[11px] text-slate-400 tabular-nums block">
              IVA: {formatUSD(budget.ivaUsd)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-slate-500">
                Costo Imputado
              </span>
              <Badge variant={costMeta.variant}>{budget.origenCosto}</Badge>
            </div>
            <MoneyText
              amount={budget.costoTotalImputadoUsd}
              currency="USD"
              className="text-base font-bold text-slate-900"
            />
            <span className="text-[11px] text-slate-400 block">
              {costMeta.label}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
            <span className="text-xs font-medium text-slate-500 block">
              Utilidad Real (s/IVA)
            </span>
            {budget.sinDesgloseHistorico || budget.utilidadNetaUsd === null ? (
              <>
                <span className="text-xs font-semibold text-slate-400 block pt-1">
                  Sin desglose histórico
                </span>
                <span className="text-[11px] text-slate-400 block">
                  No altera margen global
                </span>
              </>
            ) : (
              <>
                <MoneyText
                  amount={budget.utilidadNetaUsd}
                  currency="USD"
                  showSign
                  tone="auto"
                  className="text-base font-bold"
                />
                <span
                  className={cn(
                    'text-[11px] font-semibold tabular-nums block',
                    (budget.margenRealPct ?? 0) >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  )}
                >
                  Margen: {(budget.margenRealPct ?? 0).toFixed(2)}%
                </span>
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-slate-500">
                Flujo de Caja Proyecto
              </span>
              <Tooltip
                side="top"
                content="Mide el efectivo realmente cobrado menos los costos desembolsados a la fecha, independiente de la utilidad económica sin IVA."
              >
                <button
                  type="button"
                  aria-label="Explicación de flujo de caja del proyecto"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>
            <MoneyText
              amount={budget.flujoCajaProyectoUsd}
              currency="USD"
              showSign
              tone="auto"
              className="text-base font-bold"
            />
            <span className="text-[11px] text-slate-400 block">
              Cobrado - Costos ejecutados
            </span>
          </div>
        </div>

        <Tabs
          value={innerTab}
          onValueChange={(v) =>
            setInnerTab(v as 'treasury' | 'seniat' | 'meta')
          }
        >
          <TabsList>
            <TabsTrigger value="treasury" count={linkedMovements.length}>
              Tesorería vinculada
            </TabsTrigger>
            <TabsTrigger value="seniat" count={invoices.length}>
              Facturas SENIAT
            </TabsTrigger>
            <TabsTrigger value="meta">Ficha y Trazabilidad</TabsTrigger>
          </TabsList>

          <TabsContent value="treasury" className="pt-3">
            {linkedMovements.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-5 w-5" />}
                title="Sin asientos vinculados en Tesorería"
                description={
                  (budget.cobradoPrevioUsd ?? 0) > 0
                    ? `Este presupuesto registra un cobro histórico previo de ${formatUSD(
                        budget.cobradoPrevioUsd
                      )} sin asientos posteriores en el libro diario.`
                    : 'Vincula ingresos (anticipos/abonos) o egresos (costos directos) desde Tesorería Multi-Caja seleccionando este código de presupuesto.'
                }
                className="py-7"
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {linkedMovements.map((m) => {
                  const isIncome = m.tipo === 'INGRESO';
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        'px-4 py-2.5 flex items-start justify-between gap-3',
                        m.anulado && 'bg-slate-50/60 opacity-65'
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                            {m.fecha}
                          </span>
                          <Badge
                            variant={
                              m.anulado
                                ? 'neutral'
                                : isIncome
                                ? 'success'
                                : 'danger'
                            }
                          >
                            {isIncome
                              ? m.tipoPago || 'Ingreso'
                              : 'Costo directo'}
                          </Badge>
                          {m.anulado && <Badge variant="danger">Anulado</Badge>}
                        </div>
                        <p
                          className={cn(
                            'text-xs font-semibold text-slate-900',
                            m.anulado && 'line-through text-slate-400'
                          )}
                        >
                          {m.concepto}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {[
                            m.categoria,
                            m.cuentaId ? `Cuenta: ${m.cuentaId}` : null,
                            m.referencia ? `Ref: ${m.referencia}` : null
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="text-right shrink-0 whitespace-nowrap">
                        <div
                          className={cn(
                            'text-xs font-bold tabular-nums',
                            m.anulado
                              ? 'line-through text-slate-400'
                              : isIncome
                              ? 'text-emerald-700'
                              : 'text-rose-600'
                          )}
                        >
                          {isIncome ? '+' : '-'}
                          {m.moneda === 'BS'
                            ? formatVES(m.montoOriginal)
                            : formatUSD(m.montoOriginal)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          Eq. {formatUSD(m.equivalenteUsd)}
                          {m.moneda === 'BS' && Number(m.tasaBcvAplicada) > 0
                            ? ` · BCV ${formatRate(m.tasaBcvAplicada)}`
                            : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="seniat" className="pt-3">
            {invoices.length === 0 ? (
              <EmptyState
                icon={<Receipt className="h-5 w-5" />}
                title="Sin documentos fiscales SENIAT asociados"
                description="Emite o vincula facturas, notas de crédito o notas de débito con su N° de Control, retenciones IVA/ISLR e IGTF 3%."
                action={
                  canWriteFiscal && !isBlockedForInvoice ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Receipt className="h-3.5 w-3.5" />}
                      onClick={() => onIssueInvoice(budget)}
                    >
                      + Emitir documento SENIAT
                    </Button>
                  ) : undefined
                }
                className="py-7"
              />
            ) : (
              <div className="space-y-2.5">
                {invoices.map((inv) => {
                  const docType = String(
                    inv.tipoDocumento || 'FACTURA'
                  ).toUpperCase();
                  const isCreditNote = docType === 'NOTA_CREDITO';

                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant={isCreditNote ? 'warning' : 'indigo'}
                          >
                            {docType}
                          </Badge>
                          <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            N° {inv.numeroFactura}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            · Control {inv.numeroControl}
                          </span>
                          {inv.facturaAfectada && (
                            <Badge variant="neutral">
                              Afecta: {inv.facturaAfectada}
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {inv.fechaEmision} · BCV Bs. {formatRate(inv.tasaBcv)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1 border-t border-slate-100">
                        <div>
                          <span className="text-slate-500 block">
                            Base / Exento
                          </span>
                          <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                            {formatUSD(inv.baseImponibleUsd)} /{' '}
                            {formatUSD(inv.montoExentoUsd ?? 0)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">
                            IVA / IGTF 3%
                          </span>
                          <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                            {formatUSD(inv.ivaUsd)} /{' '}
                            {formatUSD(inv.igtfUsd ?? 0)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">
                            Ret. IVA / ISLR
                          </span>
                          <span className="font-semibold text-amber-800 tabular-nums whitespace-nowrap">
                            -{formatUSD(inv.retencionIvaUsd ?? 0)} / -
                            {formatUSD(inv.retencionIslrUsd ?? 0)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500 block">
                            Total / Neto a cobrar
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatUSD(inv.totalFacturadoUsd)}
                          </span>
                          <span className="block text-[11px] font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                            Neto {formatUSD(inv.netoACobrarUsd)} (
                            {formatVES(inv.totalFacturadoBs)})
                          </span>
                        </div>
                      </div>

                      {(inv.comprobanteRetIva || inv.comprobanteRetIslr) && (
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 flex flex-wrap gap-3 tabular-nums">
                          {inv.comprobanteRetIva && (
                            <span>
                              Comp. IVA: {inv.comprobanteRetIva}{' '}
                              {inv.fechaRetIva ? `(${inv.fechaRetIva})` : ''}
                            </span>
                          )}
                          {inv.comprobanteRetIslr && (
                            <span>
                              Comp. ISLR: {inv.comprobanteRetIslr}{' '}
                              {inv.fechaRetIslr ? `(${inv.fechaRetIslr})` : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="meta" className="pt-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div>
                <span className="font-semibold text-slate-700 block">
                  Alcance / Título
                </span>
                <p className="text-slate-800 mt-0.5">{budget.titulo}</p>
              </div>
              {budget.observaciones && (
                <div>
                  <span className="font-semibold text-slate-700 block">
                    Notas internas
                  </span>
                  <p className="text-slate-600 mt-0.5">{budget.observaciones}</p>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block">Cobrado previo histórico</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatUSD(budget.cobradoPrevioUsd ?? 0)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Costo estimado base</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatUSD(budget.costoHistoricoEstimadoUsd ?? 0)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">ID Trazabilidad</span>
                  <span className="font-mono text-[11px] text-slate-700 break-all">
                    {budget.id}
                    {budget.legacySourceId
                      ? ` (origen: ${budget.legacySourceId})`
                      : ''}
                  </span>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </Drawer>
  );
}
