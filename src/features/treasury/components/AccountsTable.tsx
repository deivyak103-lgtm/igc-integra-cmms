import React from 'react';
import { Eye, Plus, Sparkles, Wallet } from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  EmptyState,
  MoneyText
} from '../../../shared/ui';
import {
  ACCOUNT_GROUP_LABELS,
  type AccountTypeKey,
  type TreasuryAccountComputed
} from '../treasuryViewModel';

export interface AccountsTableProps {
  accounts: TreasuryAccountComputed[];
  totalAccountsCount: number;
  tasaBcvValida: boolean;
  canWriteTreasury: boolean;
  seedingDefaults?: boolean;
  onSeedDefaults: () => void;
  onOpenAccount: (accountId: string) => void;
  onQuickMovement: (account: TreasuryAccountComputed) => void;
}

const GROUP_BADGE_VARIANT: Record<AccountTypeKey, BadgeVariant> = {
  CAJA_USD: 'success',
  CAJA_BS: 'warning',
  BANCO_BS: 'sky',
  CUSTODIA_ACCIONISTA: 'indigo',
  PLATAFORMA_DIGITAL: 'neutral'
};

export function AccountsTable({
  accounts,
  totalAccountsCount,
  tasaBcvValida,
  canWriteTreasury,
  seedingDefaults = false,
  onSeedDefaults,
  onOpenAccount,
  onQuickMovement
}: AccountsTableProps) {
  if (accounts.length === 0) {
    if (totalAccountsCount === 0) {
      return (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="No hay cuentas configuradas en Tesorería"
          description="Inicializa las 9 cuentas corporativas base (Caja Efectivo USD, Caja Bs, Bancos Nacionales, Custodia de Socios y Plataformas Digitales) o crea una cuenta personalizada."
          action={
            canWriteTreasury ? (
              <Button
                variant="primary"
                size="md"
                loading={seedingDefaults}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={onSeedDefaults}
              >
                Inicializar 9 cuentas base
              </Button>
            ) : undefined
          }
        />
      );
    }

    return (
      <EmptyState
        icon={<Wallet className="h-5 w-5" />}
        title="Sin cuentas en esta categoría"
        description="No existen cuentas registradas bajo el filtro seleccionado."
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-5 pr-3">Cuenta / Titular</th>
              <th className="px-3 py-3 whitespace-nowrap">Grupo</th>
              <th className="px-3 py-3 whitespace-nowrap">Moneda</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Saldo nativo</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Equiv. USD</th>
              <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {accounts.map((account) => {
              const isInactive = account.activa === false;
              const sinTasaBs =
                account.moneda === 'BS' &&
                !tasaBcvValida &&
                account.saldoActual !== 0;

              return (
                <tr
                  key={account.id}
                  tabIndex={0}
                  onClick={() => onOpenAccount(account.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenAccount(account.id);
                    }
                  }}
                  className={cn(
                    'group cursor-pointer transition-colors hover:bg-slate-50/90 focus-visible:bg-indigo-50/40 focus-visible:outline-none',
                    isInactive && 'opacity-65 bg-slate-50/40'
                  )}
                >
                  <td className="py-3 pl-5 pr-3 max-w-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 truncate group-hover:text-indigo-600 transition-colors">
                        {account.nombre}
                      </span>
                      {isInactive && <Badge variant="neutral">Inactiva</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {[account.titular, account.detalle].filter(Boolean).join(' · ') ||
                        'Cuenta corporativa'}
                    </p>
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap">
                    <Badge variant={GROUP_BADGE_VARIANT[account.tipo] ?? 'neutral'}>
                      {ACCOUNT_GROUP_LABELS[account.tipo] ?? account.tipo}
                    </Badge>
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap">
                    <Badge variant={account.moneda === 'USD' ? 'indigo' : 'sky'}>
                      {account.moneda}
                    </Badge>
                  </td>

                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <MoneyText
                      amount={account.saldoActual}
                      currency={account.moneda === 'BS' ? 'VES' : 'USD'}
                      tone="auto"
                      className="text-sm font-semibold"
                    />
                  </td>

                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    {sinTasaBs ? (
                      <span className="text-xs font-medium text-amber-700 tabular-nums whitespace-nowrap">
                        Sin tasa BCV
                      </span>
                    ) : (
                      <MoneyText
                        amount={account.equivalenteUsd}
                        currency="USD"
                        className="text-sm font-semibold text-slate-800"
                      />
                    )}
                  </td>

                  <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenAccount(account.id);
                        }}
                      >
                        Ver detalle
                      </Button>

                      {canWriteTreasury && !isInactive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800"
                          leftIcon={<Plus className="h-3.5 w-3.5" />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickMovement(account);
                          }}
                        >
                          + Mov.
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
