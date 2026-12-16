import React from 'react';
import { formatUSD, formatVES } from '../../domain/finance/formatters';
import { cn } from '../lib/cn';

export type MoneyTone = 'default' | 'auto' | 'positive' | 'negative' | 'muted';

export interface MoneyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  amount: number | string | null | undefined;
  currency?: 'USD' | 'VES';
  showSign?: boolean;
  fromCents?: boolean;
  tone?: MoneyTone;
}

export function MoneyText({
  amount,
  currency = 'USD',
  showSign = false,
  fromCents = false,
  tone = 'default',
  className,
  ...props
}: MoneyTextProps) {
  const formatted =
    currency === 'VES'
      ? formatVES(amount, { showSign, fromCents })
      : formatUSD(amount, { showSign, fromCents });

  const numericValue =
    amount === null || amount === undefined || amount === '' ? 0 : Number(amount);

  let toneClass = 'text-slate-900';
  if (tone === 'positive') {
    toneClass = 'text-emerald-700';
  } else if (tone === 'negative') {
    toneClass = 'text-red-600';
  } else if (tone === 'muted') {
    toneClass = 'text-slate-500';
  } else if (tone === 'auto') {
    if (numericValue > 0) toneClass = 'text-emerald-700';
    else if (numericValue < 0) toneClass = 'text-red-600';
  }

  return (
    <span
      className={cn('tabular-nums whitespace-nowrap font-medium', toneClass, className)}
      {...props}
    >
      {formatted}
    </span>
  );
}
