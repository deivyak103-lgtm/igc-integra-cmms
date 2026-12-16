import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Banknote,
  BarChart3,
  DollarSign,
  Landmark,
  ShieldCheck,
  Smartphone
} from 'lucide-react';
import { formatUSD, formatVES } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from '../../../shared/ui';
import type {
  AccountTypeKey,
  LiquidityGroupSeriesItem,
  MonthlyCashflowPoint,
  TreasuryTabKey
} from '../treasuryViewModel';

export interface TreasuryAnalyticsProps {
  groupSeries: LiquidityGroupSeriesItem[];
  cashflowSeries: MonthlyCashflowPoint[];
  tasaBcvValida: boolean;
  activeTab: TreasuryTabKey;
  onSelectTab: (tab: TreasuryTabKey) => void;
}

type AnalyticsMode = 'LIQUIDITY' | 'CASHFLOW';

const GROUP_ICONS: Record<AccountTypeKey, React.ReactNode> = {
  CAJA_USD: <DollarSign className="h-4 w-4" />,
  CAJA_BS: <Banknote className="h-4 w-4" />,
  BANCO_BS: <Landmark className="h-4 w-4" />,
  CUSTODIA_ACCIONISTA: <ShieldCheck className="h-4 w-4" />,
  PLATAFORMA_DIGITAL: <Smartphone className="h-4 w-4" />
};

interface LiquidityTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: LiquidityGroupSeriesItem }>;
  tasaBcvValida: boolean;
}

function LiquidityTooltip({ active, payload, tasaBcvValida }: LiquidityTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const item = payload[0].payload;
  const sinTasa = item.currency === 'BS' && !tasaBcvValida;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-slate-900">{item.label}</p>
      <p className="mt-1 text-slate-600 tabular-nums whitespace-nowrap">
        Equiv. USD:{' '}
        <span className="font-semibold text-slate-900">
          {sinTasa ? 'Sin tasa BCV' : formatUSD(item.usdValue)}
        </span>
      </p>
      {item.nativeBsValue !== null && (
        <p className="text-slate-500 tabular-nums whitespace-nowrap">
          Saldo nativo: {formatVES(item.nativeBsValue)}
        </p>
      )}
      <p className="text-slate-500 tabular-nums whitespace-nowrap">
        Participación: {item.sharePct.toFixed(1)}% · {item.accountCount}{' '}
        {item.accountCount === 1 ? 'cuenta' : 'cuentas'}
      </p>
    </div>
  );
}

interface CashflowTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: MonthlyCashflowPoint }>;
}

function CashflowTooltip({ active, payload }: CashflowTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs space-y-1">
      <p className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
        {point.label} ({point.monthKey})
      </p>
      <p className="text-emerald-700 tabular-nums whitespace-nowrap">
        Ingresos: <span className="font-semibold">{formatUSD(point.ingresosUsd)}</span>
      </p>
      <p className="text-rose-600 tabular-nums whitespace-nowrap">
        Egresos: <span className="font-semibold">{formatUSD(point.egresosUsd)}</span>
      </p>
      <p className="border-t border-slate-100 pt-1 text-slate-700 tabular-nums whitespace-nowrap">
        Flujo neto:{' '}
        <span className="font-semibold">
          {formatUSD(point.netoUsd, { showSign: true })}
        </span>
      </p>
    </div>
  );
}

export function TreasuryAnalytics({
  groupSeries,
  cashflowSeries,
  tasaBcvValida,
  activeTab,
  onSelectTab
}: TreasuryAnalyticsProps) {
  const [mode, setMode] = useState<AnalyticsMode>('LIQUIDITY');

  const hasCashflowActivity = cashflowSeries.some(
    (point) => point.ingresosUsd !== 0 || point.egresosUsd !== 0
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <Card className="xl:col-span-7 flex flex-col justify-between">
        <CardHeader className="flex-wrap">
          <div className="min-w-0">
            <CardTitle>
              {mode === 'LIQUIDITY'
                ? 'Distribución de Liquidez por Grupo (USD)'
                : 'Flujo Operativo Mensual (Últimos 6 meses)'}
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'LIQUIDITY'
                ? 'Saldos consolidados por naturaleza de caja, custodia y bancos'
                : 'Ingresos vs. egresos reales excluyendo saldos iniciales y traspasos'}
            </p>
          </div>

          <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setMode('LIQUIDITY')}
              className={cn(
                'px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                mode === 'LIQUIDITY'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Liquidez por grupo
            </button>
            <button
              type="button"
              onClick={() => setMode('CASHFLOW')}
              className={cn(
                'px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                mode === 'CASHFLOW'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Flujo mensual (6m)
            </button>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {mode === 'LIQUIDITY' ? (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={groupSeries}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 6, bottom: 6 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tickFormatter={(val) => formatUSD(Number(val))}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={108}
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1} />
                  <Tooltip
                    content={<LiquidityTooltip tasaBcvValida={tasaBcvValida} />}
                    cursor={{ fill: '#f8fafc' }}
                  />
                  <Bar dataKey="usdValue" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {groupSeries.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={entry.usdValue < 0 ? '#e11d48' : '#4f46e5'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : !hasCashflowActivity ? (
            <div className="h-72 w-full flex items-center justify-center">
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="Sin flujo operativo registrado en 6 meses"
                description="Al registrar ingresos o egresos operativos en cualquiera de las cajas o cuentas bancarias, verás la evolución comparativa aquí."
                className="w-full py-8"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-end gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 inline-block" />
                  Ingresos
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-600 inline-block" />
                  Egresos
                </span>
              </div>
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={cashflowSeries}
                    margin={{ top: 6, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e2e8f0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      width={80}
                      tickFormatter={(val) => formatUSD(Number(val))}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<CashflowTooltip />}
                      cursor={{ fill: '#f8fafc' }}
                    />
                    <Bar
                      dataKey="ingresosUsd"
                      name="Ingresos"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="egresosUsd"
                      name="Egresos"
                      fill="#e11d48"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="xl:col-span-5 p-3.5 flex flex-col justify-between gap-2">
        <div className="px-1 pb-1 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            Grupos de Tesorería
          </span>
          <span className="text-[11px] text-slate-500">
            Clic para filtrar cuentas
          </span>
        </div>

        <div className="flex flex-col gap-2 flex-1 justify-between">
          {groupSeries.map((group) => {
            const isSelected = activeTab === group.tabKey;
            const sinTasaBs =
              group.currency === 'BS' &&
              !tasaBcvValida &&
              (group.nativeBsValue ?? 0) !== 0;

            return (
              <button
                key={group.key}
                type="button"
                onClick={() => onSelectTab(group.tabKey)}
                className={cn(
                  'w-full text-left rounded-xl border px-3.5 py-2.5 transition-all',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/25'
                    : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {GROUP_ICONS[group.key]}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {group.label}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          ({group.accountCount})
                        </span>
                      </div>
                      {group.nativeBsValue !== null && (
                        <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap truncate">
                          {formatVES(group.nativeBsValue)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={cn(
                        'text-xs font-bold tabular-nums whitespace-nowrap',
                        sinTasaBs
                          ? 'text-amber-700'
                          : group.usdValue < 0
                          ? 'text-rose-600'
                          : 'text-slate-900'
                      )}
                    >
                      {sinTasaBs ? 'Sin tasa BCV' : formatUSD(group.usdValue)}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                      {group.sharePct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <svg
                  viewBox="0 0 100 3"
                  preserveAspectRatio="none"
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                  aria-hidden="true"
                >
                  <rect
                    x={0}
                    y={0}
                    width={Math.max(0, Math.min(100, group.sharePct))}
                    height={3}
                    className={cn(
                      group.usdValue < 0
                        ? 'fill-rose-500'
                        : isSelected
                        ? 'fill-indigo-600'
                        : 'fill-indigo-500'
                    )}
                  />
                </svg>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
