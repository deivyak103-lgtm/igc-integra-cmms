import React from 'react';
import { cn } from '../lib/cn';
import { Card } from './Card';
import { Skeleton } from './Skeleton';

export interface KpiDelta {
  label: string;
  tone?: 'positive' | 'negative' | 'neutral';
}

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  delta?: KpiDelta | string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  loading?: boolean;
  className?: string;
}

const DELTA_TONE_CLASSES: Record<NonNullable<KpiDelta['tone']>, string> = {
  positive: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  negative: 'bg-red-50 text-red-700 ring-red-200',
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200'
};

export function KpiCard({
  label,
  value,
  subtext,
  delta,
  icon,
  action,
  loading = false,
  className
}: KpiCardProps) {
  const normalizedDelta: KpiDelta | null =
    typeof delta === 'string'
      ? { label: delta, tone: 'neutral' }
      : delta
      ? { label: delta.label, tone: delta.tone ?? 'neutral' }
      : null;

  return (
    <Card className={cn('p-4 flex flex-col justify-between gap-2', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {icon && (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {icon}
            </span>
          )}
          <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {loading ? (
        <div className="space-y-2 pt-1">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-36" />
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-xl font-bold tracking-tight text-slate-900 tabular-nums whitespace-nowrap">
              {value}
            </div>
            {normalizedDelta && (
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset tabular-nums whitespace-nowrap',
                  DELTA_TONE_CLASSES[normalizedDelta.tone ?? 'neutral']
                )}
              >
                {normalizedDelta.label}
              </span>
            )}
          </div>
          {subtext && <div className="text-xs text-slate-500 leading-snug">{subtext}</div>}
        </div>
      )}
    </Card>
  );
}
