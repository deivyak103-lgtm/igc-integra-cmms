import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ShieldCheck
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState } from '../../../shared/ui';
import type {
  ReliabilityChartDatum,
  ReliabilityMetricsSummary
} from '../preventiveViewModel';

export interface ReliabilityOverviewProps {
  metrics: ReliabilityMetricsSummary;
  isFilteringOverdue: boolean;
  onFilterOverdue: () => void;
}

type ChartMode = 'URGENCY' | 'MP_VS_MC';

interface CustomChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ReliabilityChartDatum }>;
}

function ReliabilityBarTooltip({ active, payload }: CustomChartTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const datum = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-slate-900">{datum.label}</p>
      <p className="mt-0.5 text-slate-600 tabular-nums whitespace-nowrap">
        Registros: <span className="font-semibold text-slate-900">{datum.count}</span>
      </p>
    </div>
  );
}

export function ReliabilityOverview({
  metrics,
  isFilteringOverdue,
  onFilterOverdue
}: ReliabilityOverviewProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('URGENCY');

  const activeSeries =
    chartMode === 'URGENCY' ? metrics.urgencyChartSeries : metrics.mpVsMcChartSeries;
  const hasChartData = activeSeries.some((item) => item.count > 0);

  const mpWidth =
    metrics.totalAnalyzedOtsCount > 0
      ? Math.max(0, Math.min(100, metrics.preventiveRatioPct))
      : 0;
  const mcWidth =
    metrics.totalAnalyzedOtsCount > 0 ? Math.max(0, 100 - mpWidth) : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <Card className="xl:col-span-7 flex flex-col justify-between">
        <CardHeader className="flex-wrap">
          <div className="min-w-0">
            <CardTitle>
              {chartMode === 'URGENCY'
                ? 'Distribución del Cronograma Preventivo'
                : 'Balance Operativo: Preventivo vs. Correctivo'}
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              {chartMode === 'URGENCY'
                ? 'Planes clasificados por ventana de vencimiento y estado operativo'
                : 'Órdenes de trabajo acumuladas en la sede activa'}
            </p>
          </div>

          <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setChartMode('URGENCY')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                chartMode === 'URGENCY'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Semáforo de Planes
            </button>
            <button
              type="button"
              onClick={() => setChartMode('MP_VS_MC')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                chartMode === 'MP_VS_MC'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Preventivo vs. Correctivo
            </button>
          </div>
        </CardHeader>

        <CardContent>
          {hasChartData ? (
            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeSeries}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={126}
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    cursor={{ fill: '#f8fafc' }}
                    content={<ReliabilityBarTooltip />}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {activeSeries.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex items-center justify-center">
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title={
                  chartMode === 'URGENCY'
                    ? 'Sin planes preventivos en este filtro'
                    : 'Sin órdenes de trabajo registradas en esta sede'
                }
                description={
                  chartMode === 'URGENCY'
                    ? 'Registra un plan maestro para visualizar la distribución por ventanas.'
                    : 'Las OTs preventivas disparadas se reflejarán automáticamente aquí.'
                }
                className="py-4"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="xl:col-span-5 flex flex-col justify-between">
        <CardHeader>
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>Salud Preventiva</span>
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Índice RCM, cobertura de OTs activas y atención de vencimientos
            </p>
          </div>
          <Badge variant={metrics.scheduleCompliancePct >= 85 ? 'success' : 'warning'}>
            {metrics.scheduleCompliancePct.toFixed(1)}% al día
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                Mezcla Preventivo (MP) vs. Correctivo (MC)
              </span>
              <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                {metrics.preventiveRatioPct.toFixed(1)}% MP
              </span>
            </div>

            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              aria-label="Proporción Preventivo vs Correctivo"
              className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200"
            >
              {mpWidth > 0 && (
                <rect x="0" y="0" width={mpWidth} height="6" className="fill-emerald-600" />
              )}
              {mcWidth > 0 && (
                <rect
                  x={mpWidth}
                  y="0"
                  width={mcWidth}
                  height="6"
                  className="fill-amber-500"
                />
              )}
            </svg>

            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-emerald-600 shrink-0" />
                Preventivas: <strong className="text-slate-900">{metrics.preventiveOtsCount}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                Correctivas: <strong className="text-slate-900">{metrics.correctiveOtsCount}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-500">Planes con OT abierta</p>
              <p className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums whitespace-nowrap flex items-center gap-1.5">
                <ClipboardCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                {metrics.withOpenOtCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-500">Cobertura por alcance</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                {metrics.equipmentPlansCount} eq. · {metrics.standalonePlansCount} sede
              </p>
            </div>
          </div>

          {metrics.overdueCount > 0 ? (
            <button
              type="button"
              onClick={onFilterOverdue}
              className={cn(
                'w-full flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                isFilteringOverdue
                  ? 'border-rose-300 bg-rose-100/80 text-rose-950'
                  : 'border-rose-200 bg-rose-50/80 text-rose-900 hover:bg-rose-100/70'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate tabular-nums">
                    {metrics.overdueCount}{' '}
                    {metrics.overdueCount === 1
                      ? 'plan preventivo vencido requiere OT'
                      : 'planes preventivos vencidos requieren OT'}
                  </p>
                  <p className="text-[11px] text-rose-700 truncate">
                    {isFilteringOverdue
                      ? 'Filtro de vencidos activo · Clic para mostrar todos'
                      : 'Clic para filtrar los planes atrasados'}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-rose-600 shrink-0" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">Cero planes vencidos en la sede activa</p>
                <p className="text-[11px] text-emerald-700 tabular-nums">
                  {metrics.dueSoon7dCount} programados para los próximos 7 días
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
