import React from 'react';
import { cn } from '../lib/cn';

export interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
  className
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'bg-white border border-slate-200/90 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3',
        className
      )}
    >
      <div className="min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-base font-semibold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>
      )}
    </div>
  );
}
