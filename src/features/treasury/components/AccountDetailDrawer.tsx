import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Landmark,
  Pencil,
  RotateCcw,
  Search,
  Wallet
} from 'lucide-react';
import { formatRate, formatUSD, formatVES } from '../../../domain/finance/formatters';
import { fromMinorUnits, toMinorUnits } from '../../../domain/finance/treasuryMath.js';
import { cn } from '../../../shared/lib/cn';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  MoneyText
} from '../../../shared/ui';
import {
  ACCOUNT_GROUP_LABELS,
  getAccountMovements,
  type MovementTypeKey,
  type TreasuryAccountComputed,
  type TreasuryMovementRecord
} from '../treasuryViewModel';

export interface AccountDetailDrawerProps {
  account: TreasuryAccountComputed | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  movements: TreasuryMovementRecord[];
  allAccounts: TreasuryAccountComputed[];
  tasaBcvValida: boolean;
  canWriteTreasury: boolean;
  onQuickMovement: (account: TreasuryAccountComputed, presetType: MovementTypeKey) => void;
  onEditAccount: (account: TreasuryAccountComputed) => void;
  onReverseMovement: (movement: TreasuryMovementRecord) => void;
}

function safeNetTransfers(account: TreasuryAccountComputed): number {
  try {
    const inCents = toMinorUnits(account.transferenciasEntrantes ?? 0);
    const outCents = toMinorUnits(account.transferenciasSalientes ?? 0);
    return fromMinorUnits(inCents - outCents);
  } catch {
    return 0;
  }
}

export function AccountDetailDrawer({
  account,
  open,
  onOpenChange,
  movements,
  allAccounts,
  tasaBcvValida,
  canWriteTreasury,
  onQuickMovement,
  onEditAccount,
  onReverseMovement
}: AccountDetailDrawerProps) {
  const [search, setSearch] = useState('');

  const accountNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of allAccounts) {
      map.set(acc.id, acc.nombre);
    }
    return map;
  }, [allAccounts]);

  const accountMovements = useMemo(() => {
    if (!account) return [];
    const base = getAccountMovements(movements, account.id);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((m) =>
      [
        m.concepto,
        m.categoria,
        m.referencia,
        m.presupuestoCodigo,
        m.clienteNombre,
        m.fecha
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [account, movements, search]);

  if (!account) {
    return (
      <Drawer
        open={false}
        onOpenChange={onOpenChange}
        title="Detalle de cuenta"
        size="xl"
      >
        <div />
      </Drawer>
    );
  }

  const isBs = account.moneda === 'BS';
  const currencyProp = isBs ? 'VES' : 'USD';
  const isInactive = account.activa === false;
  const sinTasaBs = isBs && !tasaBcvValida && account.saldoActual !== 0;
  const netTransfers = safeNetTransfers(account);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={account.nombre}
      description={
        [account.titular, account.detalle].filter(Boolean).join(' · ') ||
        'Estado de cuenta y libro mayor auxiliar'
      }
      headerActions={
        <div className="flex items-center gap-1.5">
          <Badge variant="indigo">
            {ACCOUNT_GROUP_LABELS[account.tipo] ?? account.tipo}
          </Badge>
          <Badge variant={isBs ? 'sky' : 'success'}>{account.moneda}</Badge>
          {isInactive && <Badge variant="neutral">Inactiva</Badge>}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-slate-500 block">
                Saldo disponible actual
              </span>
              <MoneyText
                amount={account.saldoActual}
                currency={currencyProp}
                tone="auto"
                className="text-2xl font-bold tracking-tight"
              />
            </div>

            <div className="text-right">
              <span className="text-xs font-medium text-slate-500 block">
                Equivalente a tasa vigente
              </span>
              {sinTasaBs ? (
                <span className="text-sm font-semibold text-amber-700 tabular-nums whitespace-nowrap">
                  Sin tasa BCV configurada
                </span>
              ) : (
                <MoneyText
                  amount={account.equivalenteUsd}
                  currency="USD"
                  className="text-base font-bold text-slate-800"
                />
              )}
              {account.tipo === 'CAJA_USD' &&
                typeof account.baseMinimaUsd === 'number' && (
                  <span className="block text-[11px] text-slate-500 tabular-nums whitespace-nowrap mt-0.5">
                    Reserva mínima: {formatUSD(account.baseMinimaUsd)}
                  </span>
                )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/80">
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Inicial</span>
              <MoneyText
                amount={account.saldoInicial}
                currency={currencyProp}
                className="text-xs font-semibold text-slate-800"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">+ Ingresos</span>
              <MoneyText
                amount={account.ingresos}
                currency={currencyProp}
                tone="positive"
                className="text-xs font-semibold"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">- Egresos</span>
              <MoneyText
                amount={account.egresos}
                currency={currencyProp}
                tone={account.egresos > 0 ? 'negative' : 'default'}
                className="text-xs font-semibold"
              />
            </div>
            <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
              <span className="text-[11px] text-slate-500 block">Transf. netas</span>
              <MoneyText
                amount={netTransfers}
                currency={currencyProp}
                showSign
                tone="auto"
                className="text-xs font-semibold"
              />
            </div>
          </div>
        </div>

        {canWriteTreasury && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="primary"
                size="sm"
                disabled={isInactive}
                leftIcon={<ArrowDownLeft className="h-3.5 w-3.5" />}
                onClick={() => onQuickMovement(account, 'INGRESO')}
              >
                + Ingreso
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isInactive}
                leftIcon={<ArrowUpRight className="h-3.5 w-3.5 text-rose-600" />}
                onClick={() => onQuickMovement(account, 'EGRESO')}
              >
                - Egreso
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isInactive}
                leftIcon={<ArrowLeftRight className="h-3.5 w-3.5 text-sky-600" />}
                onClick={() => onQuickMovement(account, 'TRANSFERENCIA')}
              >
                Transferir
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isInactive}
                leftIcon={<Landmark className="h-3.5 w-3.5" />}
                onClick={() => onQuickMovement(account, 'SALDO_INICIAL')}
              >
                Saldo inicial
              </Button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => onEditAccount(account)}
            >
              Editar cuenta
            </Button>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Movimientos de la cuenta ({accountMovements.length})
            </h4>
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar en esta cuenta..."
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {accountMovements.length === 0 ? (
            <EmptyState
              icon={search ? <BookOpen className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
              title={
                search
                  ? 'Sin coincidencias en esta cuenta'
                  : 'Esta cuenta aún no registra asientos'
              }
              description={
                search
                  ? 'Limpia el término de búsqueda para ver todos los asientos registrados.'
                  : 'Usa los botones superiores para cargar el saldo inicial o registrar ingresos, egresos y transferencias.'
              }
              className="py-8"
            />
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
              {accountMovements.map((m) => {
                const isIncomingTransfer =
                  m.tipo === 'TRANSFERENCIA' && m.cuentaDestinoId === account.id;
                const localAmount =
                  isIncomingTransfer && Number(m.montoDestino) > 0
                    ? Number(m.montoDestino)
                    : m.montoOriginal;
                const localCurrency = isIncomingTransfer
                  ? m.monedaDestino || account.moneda
                  : m.moneda;
                const localUsd =
                  isIncomingTransfer &&
                  typeof m.equivalenteUsdDestino === 'number'
                    ? m.equivalenteUsdDestino
                    : m.equivalenteUsd;

                const isPositive =
                  m.tipo === 'INGRESO' ||
                  m.tipo === 'SALDO_INICIAL' ||
                  isIncomingTransfer;
                const formattedLocal =
                  localCurrency === 'BS'
                    ? formatVES(localAmount)
                    : formatUSD(localAmount);

                const counterpartName =
                  m.tipo === 'TRANSFERENCIA'
                    ? isIncomingTransfer
                      ? `Desde: ${accountNames.get(m.cuentaId) || m.cuentaId}`
                      : `Hacia: ${
                          accountNames.get(m.cuentaDestinoId || '') ||
                          m.cuentaDestinoId
                        }`
                    : null;

                return (
                  <div
                    key={m.id}
                    className={cn(
                      'px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors',
                      m.anulado && 'bg-slate-50/50 opacity-70'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                          {m.fecha}
                        </span>
                        <Badge
                          variant={
                            m.anulado
                              ? 'neutral'
                              : isPositive
                              ? 'success'
                              : 'danger'
                          }
                        >
                          {m.tipo === 'TRANSFERENCIA'
                            ? isIncomingTransfer
                              ? 'Transf. recibida'
                              : 'Transf. enviada'
                            : m.tipo === 'SALDO_INICIAL'
                            ? 'Saldo inicial'
                            : m.tipo === 'INGRESO'
                            ? 'Ingreso'
                            : 'Egreso'}
                        </Badge>
                        {m.vinculadoPresupuesto && m.presupuestoCodigo && (
                          <Badge variant="indigo">{m.presupuestoCodigo}</Badge>
                        )}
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
                          counterpartName,
                          m.categoria,
                          m.referencia ? `Ref: ${m.referencia}` : null,
                          m.anulado && m.motivoAnulacion
                            ? `Motivo: ${m.motivoAnulacion}`
                            : null
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div
                        className={cn(
                          'text-xs font-bold tabular-nums whitespace-nowrap',
                          m.anulado
                            ? 'line-through text-slate-400'
                            : isPositive
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        )}
                      >
                        {isPositive ? '+' : '-'}
                        {formattedLocal}
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          Eq. {formatUSD(localUsd)}
                        </span>
                        {(localCurrency === 'BS' || m.moneda === 'BS') &&
                          Number(m.tasaBcvAplicada) > 0 && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 tabular-nums whitespace-nowrap">
                              BCV {formatRate(m.tasaBcvAplicada)}
                            </span>
                          )}
                      </div>

                      {!m.anulado && canWriteTreasury && (
                        <div>
                          <button
                            type="button"
                            onClick={() => onReverseMovement(m)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Revertir
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
