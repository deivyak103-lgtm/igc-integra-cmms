import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Lock } from 'lucide-react';
import {
  ACCOUNT_TYPES,
  saveTreasuryAccountV3
} from '../../../services/treasuryV3Service';
import { Badge, Button, Modal } from '../../../shared/ui';
import type {
  AccountTypeKey,
  CurrencyCode,
  TreasuryAccountComputed
} from '../treasuryViewModel';

export interface AccountFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountToEdit: TreasuryAccountComputed | null;
  hasMovements: boolean;
  onSuccess: () => Promise<void> | void;
}

const ACCOUNT_TYPE_ENTRIES = Object.entries(ACCOUNT_TYPES) as Array<
  [AccountTypeKey, { label: string; monedaDefault: CurrencyCode; orden: number }]
>;

export function AccountFormModal({
  open,
  onOpenChange,
  accountToEdit,
  hasMovements,
  onSuccess
}: AccountFormModalProps) {
  const isEditing = Boolean(accountToEdit);
  const lockCurrency = isEditing && hasMovements;

  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<AccountTypeKey>('BANCO_BS');
  const [moneda, setMoneda] = useState<CurrencyCode>('BS');
  const [titular, setTitular] = useState('IGC INTEGRA, C.A.');
  const [detalle, setDetalle] = useState('');
  const [baseMinimaUsd, setBaseMinimaUsd] = useState('4000');
  const [activa, setActiva] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (accountToEdit) {
      setNombre(accountToEdit.nombre || '');
      setTipo(accountToEdit.tipo);
      setMoneda(accountToEdit.moneda);
      setTitular(accountToEdit.titular || 'IGC INTEGRA, C.A.');
      setDetalle(accountToEdit.detalle || '');
      setBaseMinimaUsd(
        accountToEdit.baseMinimaUsd !== undefined
          ? String(accountToEdit.baseMinimaUsd)
          : '4000'
      );
      setActiva(accountToEdit.activa !== false);
    } else {
      setNombre('');
      setTipo('BANCO_BS');
      setMoneda('BS');
      setTitular('IGC INTEGRA, C.A.');
      setDetalle('');
      setBaseMinimaUsd('4000');
      setActiva(true);
    }
    setSaving(false);
  }, [open, accountToEdit]);

  const handleTypeChange = (nextType: AccountTypeKey) => {
    setTipo(nextType);
    if (!lockCurrency) {
      const def = ACCOUNT_TYPES[nextType]?.monedaDefault as CurrencyCode | undefined;
      if (def) {
        setMoneda(def);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    try {
      await saveTreasuryAccountV3({
        id: accountToEdit?.id,
        nombre,
        tipo,
        moneda,
        titular,
        detalle,
        activa,
        baseMinimaUsd: tipo === 'CAJA_USD' ? baseMinimaUsd : undefined
      });

      toast.success(
        isEditing
          ? 'Cuenta de Tesorería actualizada.'
          : 'Nueva cuenta de Tesorería creada.'
      );
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la cuenta de Tesorería.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEditing ? 'Configurar cuenta de Tesorería' : 'Nueva cuenta de Tesorería'}
      description="Las cuentas mantienen saldos segregados sin duplicación entre cajas, bancos y custodia."
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form="treasury-account-form"
            loading={saving}
          >
            {isEditing ? 'Guardar cambios' : 'Crear cuenta'}
          </Button>
        </>
      }
    >
      <form
        id="treasury-account-form"
        onSubmit={handleSubmit}
        className="space-y-3.5"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nombre identificador de la cuenta
          </label>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Banesco Cuenta Corriente / Zelle Corporativo"
            required
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Grupo contable
            </label>
            <select
              value={tipo}
              onChange={(e) => handleTypeChange(e.target.value as AccountTypeKey)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {ACCOUNT_TYPE_ENTRIES.map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">
                Moneda nativa
              </label>
              {lockCurrency && (
                <Badge variant="neutral">
                  <Lock className="h-3 w-3" />
                  Con asientos
                </Badge>
              )}
            </div>
            <select
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as CurrencyCode)}
              disabled={lockCurrency}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none"
            >
              <option value="USD">USD — Dólares</option>
              <option value="BS">BS — Bolívares</option>
            </select>
          </div>
        </div>

        {tipo === 'CAJA_USD' && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Base mínima de reserva física (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={baseMinimaUsd}
              onChange={(e) => setBaseMinimaUsd(e.target.value)}
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Umbral contra el cual se evalúa el KPI de Reserva Caja USD vs. Libre.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titular o responsable
            </label>
            <input
              type="text"
              value={titular}
              onChange={(e) => setTitular(e.target.value)}
              placeholder="IGC INTEGRA, C.A."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detalle / RIF / Identificador
            </label>
            <input
              type="text"
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              placeholder="Ej. RIF J-507899632 / 0134-..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer">
          <div>
            <span className="text-xs font-semibold text-slate-800 block">
              Cuenta operativa activa
            </span>
            <span className="text-[11px] text-slate-500">
              Las cuentas inactivas conservan su historial pero bloquean nuevos movimientos.
            </span>
          </div>
          <input
            type="checkbox"
            checked={activa}
            onChange={(e) => setActiva(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
        </label>
      </form>
    </Modal>
  );
}
