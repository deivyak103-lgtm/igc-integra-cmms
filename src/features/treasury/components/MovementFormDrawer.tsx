import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  Link2
} from 'lucide-react';
import DynamicCatalogSelect from '../../../components/DynamicCatalogSelect';
import { formatUSD, formatVES } from '../../../domain/finance/formatters';
import {
  generateEntityId,
  hoyCaracasISO
} from '../../../domain/finance/treasuryMath.js';
import { registerTreasuryMovementV3 } from '../../../services/treasuryV3Service';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Drawer } from '../../../shared/ui';
import {
  computeMovementLivePreview,
  type EnrichedBudgetSummary,
  type MovementTypeKey,
  type TreasuryAccountComputed
} from '../treasuryViewModel';

export interface TreasuryUserIdentity {
  uid?: string;
  email?: string;
  nombre?: string;
  rol?: string;
}

interface DynamicCatalogSelectBridgeProps {
  catalogKey: string;
  value: string;
  onChange: (next: string) => void;
  options: string[];
  onCatalogUpdated?: (updated: unknown) => void;
  emptyOptionLabel?: string | null;
  placeholder?: string;
  allowAdd?: boolean;
  disabled?: boolean;
}

interface RegisterMovementBridgeParams {
  tipo: MovementTypeKey;
  fecha: string;
  cuentaId: string;
  cuentaDestinoId?: string;
  moneda: string;
  monedaDestino?: string;
  montoOriginal: string | number;
  montoDestino?: string | number;
  tasaBcvAplicada?: string | number | null;
  categoria?: string;
  concepto: string;
  referencia?: string;
  vinculadoPresupuesto?: boolean;
  presupuestoId?: string;
  presupuestoCodigo?: string;
  clienteNombre?: string;
  tipoPago?: string;
  idempotencyKey?: string | null;
  usuarioActivo?: TreasuryUserIdentity | null;
}

const CatalogSelect =
  DynamicCatalogSelect as unknown as React.ComponentType<DynamicCatalogSelectBridgeProps>;
const registerMovement =
  registerTreasuryMovementV3 as unknown as (
    params: RegisterMovementBridgeParams
  ) => Promise<unknown>;

export interface MovementFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType?: MovementTypeKey;
  initialAccountId?: string;
  accounts: TreasuryAccountComputed[];
  tasaBcvActual: number | null;
  budgets: EnrichedBudgetSummary[];
  catalogs: {
    categoriasIngreso?: string[];
    categoriasEgreso?: string[];
  };
  canManageCatalogs: boolean;
  onCatalogUpdated: (updated: unknown) => void;
  usuarioActivo: TreasuryUserIdentity | null;
  onSuccess: () => Promise<void> | void;
}

const TYPE_OPTIONS: Array<{
  key: MovementTypeKey;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    key: 'INGRESO',
    label: 'Ingreso / Abono',
    icon: <ArrowDownLeft className="h-3.5 w-3.5" />
  },
  {
    key: 'EGRESO',
    label: 'Egreso / Costo',
    icon: <ArrowUpRight className="h-3.5 w-3.5" />
  },
  {
    key: 'TRANSFERENCIA',
    label: 'Transferencia / Cambio',
    icon: <ArrowLeftRight className="h-3.5 w-3.5" />
  },
  {
    key: 'SALDO_INICIAL',
    label: 'Saldo Inicial',
    icon: <Landmark className="h-3.5 w-3.5" />
  }
];

export function MovementFormDrawer({
  open,
  onOpenChange,
  initialType = 'INGRESO',
  initialAccountId = '',
  accounts,
  tasaBcvActual,
  budgets,
  catalogs,
  canManageCatalogs,
  onCatalogUpdated,
  usuarioActivo,
  onSuccess
}: MovementFormDrawerProps) {
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.activa !== false),
    [accounts]
  );

  const eligibleBudgets = useMemo(
    () =>
      budgets.filter(
        (b) => b.estado !== 'ANULADO' && b.estado !== 'RECHAZADO'
      ),
    [budgets]
  );

  const [tipo, setTipo] = useState<MovementTypeKey>(initialType);
  const [fecha, setFecha] = useState<string>(() => hoyCaracasISO());
  const [cuentaId, setCuentaId] = useState<string>('');
  const [cuentaDestinoId, setCuentaDestinoId] = useState<string>('');
  const [montoOriginal, setMontoOriginal] = useState<string>('');
  const [montoDestino, setMontoDestino] = useState<string>('');
  const [tasaBcvInput, setTasaBcvInput] = useState<string>('');
  const [categoria, setCategoria] = useState<string>('');
  const [concepto, setConcepto] = useState<string>('');
  const [referencia, setReferencia] = useState<string>('');
  const [vinculadoPresupuesto, setVinculadoPresupuesto] = useState<boolean>(false);
  const [budgetSearch, setBudgetSearch] = useState<string>('');
  const [presupuestoId, setPresupuestoId] = useState<string>('');
  const [tipoPago, setTipoPago] = useState<string>('ABONO');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateEntityId('ui')
  );
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;

    const firstAccount =
      activeAccounts.find((a) => a.id === initialAccountId) || activeAccounts[0];
    const origId = firstAccount?.id || '';
    const secondAccount = activeAccounts.find((a) => a.id !== origId);

    setTipo(initialType);
    setFecha(hoyCaracasISO());
    setCuentaId(origId);
    setCuentaDestinoId(secondAccount?.id || '');
    setMontoOriginal('');
    setMontoDestino('');
    setTasaBcvInput(tasaBcvActual !== null ? String(tasaBcvActual) : '');
    setCategoria(
      initialType === 'EGRESO'
        ? catalogs.categoriasEgreso?.[0] || ''
        : catalogs.categoriasIngreso?.[0] || ''
    );
    setConcepto('');
    setReferencia('');
    setVinculadoPresupuesto(false);
    setBudgetSearch('');
    setPresupuestoId('');
    setTipoPago(initialType === 'EGRESO' ? 'COSTO_PROYECTO' : 'ABONO');
    setIdempotencyKey(generateEntityId('ui'));
    setSubmitting(false);
  }, [
    open,
    initialType,
    initialAccountId,
    activeAccounts,
    tasaBcvActual,
    catalogs.categoriasEgreso,
    catalogs.categoriasIngreso
  ]);

  const originAccount = useMemo(
    () => activeAccounts.find((a) => a.id === cuentaId) || null,
    [activeAccounts, cuentaId]
  );

  const destinationOptions = useMemo(
    () => activeAccounts.filter((a) => a.id !== cuentaId),
    [activeAccounts, cuentaId]
  );

  useEffect(() => {
    if (tipo === 'TRANSFERENCIA' && cuentaDestinoId === cuentaId) {
      setCuentaDestinoId(destinationOptions[0]?.id || '');
    }
  }, [tipo, cuentaId, cuentaDestinoId, destinationOptions]);

  const destinationAccount = useMemo(
    () => destinationOptions.find((a) => a.id === cuentaDestinoId) || null,
    [destinationOptions, cuentaDestinoId]
  );

  const monedaOrigen = originAccount?.moneda ?? 'USD';
  const monedaDestino =
    tipo === 'TRANSFERENCIA'
      ? destinationAccount?.moneda ?? monedaOrigen
      : monedaOrigen;

  const preview = useMemo(
    () =>
      computeMovementLivePreview({
        tipo,
        monedaOrigen,
        monedaDestino,
        montoOriginalInput: montoOriginal,
        montoDestinoInput: montoDestino,
        tasaBcvInput
      }),
    [
      tipo,
      monedaOrigen,
      monedaDestino,
      montoOriginal,
      montoDestino,
      tasaBcvInput
    ]
  );

  const filteredBudgets = useMemo(() => {
    const q = budgetSearch.trim().toLowerCase();
    if (!q) return eligibleBudgets;
    return eligibleBudgets.filter((b) =>
      [b.codigo, b.clienteNombre, b.titulo]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [eligibleBudgets, budgetSearch]);

  const selectedBudget = useMemo(
    () => eligibleBudgets.find((b) => b.id === presupuestoId) || null,
    [eligibleBudgets, presupuestoId]
  );

  const handleSelectType = (nextType: MovementTypeKey) => {
    setTipo(nextType);
    setIdempotencyKey(generateEntityId('ui'));
    if (nextType === 'INGRESO') {
      setCategoria(catalogs.categoriasIngreso?.[0] || '');
      setTipoPago('ABONO');
    } else if (nextType === 'EGRESO') {
      setCategoria(catalogs.categoriasEgreso?.[0] || '');
      setTipoPago('COSTO_PROYECTO');
    } else {
      setVinculadoPresupuesto(false);
      setPresupuestoId('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!originAccount) {
      toast.error('Selecciona una cuenta origen activa.');
      return;
    }
    if (tipo === 'TRANSFERENCIA' && !destinationAccount) {
      toast.error('Selecciona una cuenta destino diferente a la cuenta origen.');
      return;
    }
    if (vinculadoPresupuesto && !selectedBudget) {
      toast.error('Selecciona el presupuesto emitido al cual vincular este asiento.');
      return;
    }

    const resolvedCategoria =
      tipo === 'TRANSFERENCIA'
        ? 'Transferencia Interna / Cambio Divisas'
        : tipo === 'SALDO_INICIAL'
        ? 'Saldo Inicial Auditado'
        : categoria;

    setSubmitting(true);
    try {
      await registerMovement({
        tipo,
        fecha,
        cuentaId: originAccount.id,
        cuentaDestinoId:
          tipo === 'TRANSFERENCIA' && destinationAccount
            ? destinationAccount.id
            : '',
        moneda: originAccount.moneda,
        monedaDestino:
          tipo === 'TRANSFERENCIA' && destinationAccount
            ? destinationAccount.moneda
            : '',
        montoOriginal,
        montoDestino:
          preview.isMultiCurrencyTransfer && montoDestino.trim() !== ''
            ? montoDestino
            : 0,
        tasaBcvAplicada: preview.requiresRate ? tasaBcvInput : null,
        categoria: resolvedCategoria,
        concepto,
        referencia,
        vinculadoPresupuesto:
          (tipo === 'INGRESO' || tipo === 'EGRESO') && vinculadoPresupuesto,
        presupuestoId:
          (tipo === 'INGRESO' || tipo === 'EGRESO') &&
          vinculadoPresupuesto &&
          selectedBudget
            ? selectedBudget.id
            : '',
        presupuestoCodigo:
          (tipo === 'INGRESO' || tipo === 'EGRESO') &&
          vinculadoPresupuesto &&
          selectedBudget
            ? selectedBudget.codigo
            : '',
        clienteNombre:
          (tipo === 'INGRESO' || tipo === 'EGRESO') &&
          vinculadoPresupuesto &&
          selectedBudget
            ? selectedBudget.clienteNombre
            : '',
        tipoPago:
          (tipo === 'INGRESO' || tipo === 'EGRESO') && vinculadoPresupuesto
            ? tipoPago
            : 'OTRO',
        idempotencyKey,
        usuarioActivo
      });

      toast.success('Asiento contable registrado correctamente.');
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el movimiento en Tesorería.';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title="Registrar asiento en Tesorería"
      description="Contabilidad bimonetaria con tasa BCV congelada e idempotencia transaccional"
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form="treasury-movement-form"
            loading={submitting}
            disabled={submitting || activeAccounts.length === 0}
          >
            Guardar asiento contable
          </Button>
        </>
      }
    >
      <form
        id="treasury-movement-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200/80">
          {TYPE_OPTIONS.map((opt) => {
            const active = tipo === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSelectType(opt.key)}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all whitespace-nowrap',
                  active
                    ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {tipo === 'TRANSFERENCIA' ? 'Cuenta origen (sale)' : 'Cuenta de Tesorería'}
            </label>
            <select
              value={cuentaId}
              onChange={(e) => setCuentaId(e.target.value)}
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nombre} · ({acc.moneda})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha contable (Caracas)
            </label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {tipo === 'TRANSFERENCIA' && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                Cuenta destino (recibe)
              </label>
              {destinationAccount && (
                <Badge variant="sky">
                  Moneda bloqueada: {destinationAccount.moneda}
                </Badge>
              )}
            </div>
            <select
              value={cuentaDestinoId}
              onChange={(e) => setCuentaDestinoId(e.target.value)}
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {destinationOptions.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nombre} · ({acc.moneda})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">
                Monto ({monedaOrigen})
              </label>
              <Badge variant={monedaOrigen === 'USD' ? 'indigo' : 'sky'}>
                {monedaOrigen}
              </Badge>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={montoOriginal}
              onChange={(e) => setMontoOriginal(e.target.value)}
              placeholder="0.00"
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {preview.requiresRate && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tasa BCV aplicada (Bs/USD)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={tasaBcvInput}
                onChange={(e) => setTasaBcvInput(e.target.value)}
                placeholder="Ej. tasa oficial del día"
                required
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}

          {preview.isMultiCurrencyTransfer && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monto recibido ({monedaDestino}) · opcional
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={montoDestino}
                onChange={(e) => setMontoDestino(e.target.value)}
                placeholder={
                  preview.montoDestinoCalculado !== null
                    ? String(preview.montoDestinoCalculado)
                    : 'Auto según tasa'
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
          {preview.requiresRate && !preview.validRate ? (
            <div className="flex items-center gap-2 text-amber-800 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Indica una tasa BCV válida mayor a cero para calcular y congelar el equivalente en USD.
              </span>
            </div>
          ) : preview.validAmount && preview.equivalenteUsd !== null ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-slate-700">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Equivalente contable origen:</span>
                <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                  {formatUSD(preview.equivalenteUsd)}
                </strong>
              </div>

              {preview.isMultiCurrencyTransfer &&
                preview.montoDestinoCalculado !== null && (
                  <div className="flex flex-wrap items-center gap-3 text-slate-600 tabular-nums whitespace-nowrap">
                    <span>
                      Destino:{' '}
                      <strong className="text-slate-900">
                        {monedaDestino === 'BS'
                          ? formatVES(preview.montoDestinoCalculado)
                          : formatUSD(preview.montoDestinoCalculado)}
                      </strong>
                    </span>
                    {preview.diferencialCambiarioUsd !== null &&
                      preview.diferencialCambiarioUsd !== 0 && (
                        <span>
                          Dif. cambiario:{' '}
                          <strong
                            className={cn(
                              preview.diferencialCambiarioUsd > 0
                                ? 'text-emerald-700'
                                : 'text-rose-600'
                            )}
                          >
                            {formatUSD(preview.diferencialCambiarioUsd, {
                              showSign: true
                            })}
                          </strong>
                        </span>
                      )}
                  </div>
                )}
            </div>
          ) : (
            <span className="text-slate-500">
              Ingresa el monto para previsualizar el asiento bimonetario en centavos exactos.
            </span>
          )}
        </div>

        {(tipo === 'INGRESO' || tipo === 'EGRESO') && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Categoría financiera
            </label>
            <CatalogSelect
              catalogKey={
                tipo === 'EGRESO' ? 'categoriasEgreso' : 'categoriasIngreso'
              }
              value={categoria}
              onChange={setCategoria}
              options={
                tipo === 'EGRESO'
                  ? catalogs.categoriasEgreso || []
                  : catalogs.categoriasIngreso || []
              }
              onCatalogUpdated={onCatalogUpdated}
              emptyOptionLabel="Seleccionar categoría..."
              allowAdd={canManageCatalogs}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Concepto o descripción del asiento
            </label>
            <input
              type="text"
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej. Anticipo 50% mantenimiento Chiller / Pago proveedor..."
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Referencia / Comprobante
            </label>
            <input
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="N° ref, recibo o hash"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {(tipo === 'INGRESO' || tipo === 'EGRESO') && (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-4 w-4 text-indigo-600 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    ¿Vincular a Presupuesto Emitido?
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tipo === 'INGRESO'
                      ? 'Rebaja automáticamente Cuentas por Cobrar (CxC) del proyecto'
                      : 'Imputa costo directo real para cálculo de rentabilidad del proyecto'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={vinculadoPresupuesto}
                onClick={() => setVinculadoPresupuesto((prev) => !prev)}
                className={cn(
                  'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                  vinculadoPresupuesto ? 'bg-indigo-600' : 'bg-slate-300'
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                    vinculadoPresupuesto ? 'translate-x-4' : 'translate-x-0'
                  )}
                />
              </button>
            </div>

            {vinculadoPresupuesto && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div className="sm:col-span-2 space-y-1.5">
                  <input
                    type="search"
                    value={budgetSearch}
                    onChange={(e) => setBudgetSearch(e.target.value)}
                    placeholder="Filtrar presupuesto por código o cliente..."
                    className="h-8 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <select
                    value={presupuestoId}
                    onChange={(e) => setPresupuestoId(e.target.value)}
                    required={vinculadoPresupuesto}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Seleccionar presupuesto activo...</option>
                    {filteredBudgets.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.codigo} — {b.clienteNombre} (CxC:{' '}
                        {formatUSD(b.saldoPendienteUsd)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Clasificación del pago
                  </label>
                  <select
                    value={tipoPago}
                    onChange={(e) => setTipoPago(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ANTICIPO">Anticipo</option>
                    <option value="ABONO">Abono parcial</option>
                    <option value="SALDO_FINAL">Saldo final</option>
                    <option value="COSTO_PROYECTO">Costo directo proyecto</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
}
