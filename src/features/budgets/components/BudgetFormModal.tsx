import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { formatUSD } from '../../../domain/finance/formatters';
import {
  calcPctOfCents,
  fromMinorUnits,
  hoyCaracasISO,
  parseOptionalMoney,
  toMinorUnits
} from '../../../domain/finance/treasuryMath.js';
import {
  BUDGET_STATES,
  saveMasterBudgetV3
} from '../../../services/treasuryV3Service';
import { cn } from '../../../shared/lib/cn';
import { Button, Modal } from '../../../shared/ui';
import {
  BUDGET_STATE_META,
  classifyBudgetOrigin,
  normalizeBudgetState,
  type BudgetOriginKey,
  type CanonicalBudgetState,
  type EnrichedMasterBudget,
  type SeniatInvoiceRecord
} from '../budgetsViewModel';

export interface BudgetUserIdentity {
  uid?: string;
  email?: string;
  nombre?: string;
  rol?: string;
}

interface SaveMasterBudgetBridgePayload {
  id?: string;
  legacySourceId?: string;
  origen: BudgetOriginKey;
  codigo: string;
  fechaEmision: string;
  clienteNombre: string;
  clienteRif: string;
  titulo: string;
  subtotalUsd: number | string;
  aplicaIva: boolean;
  ivaUsd?: number | string;
  estado: string;
  esHistorico: boolean;
  sinDesgloseHistorico: boolean;
  cobradoPrevioUsd: number | string;
  costoHistoricoEstimadoUsd: number | string;
  observaciones: string;
  facturasSeniat?: SeniatInvoiceRecord[];
  createdAt?: string;
}

const saveMasterBudget = saveMasterBudgetV3 as unknown as (
  payload: SaveMasterBudgetBridgePayload,
  usuarioActivo: BudgetUserIdentity | null
) => Promise<unknown>;

export interface BudgetFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budgetToEdit: EnrichedMasterBudget | null;
  nextSequenceHint?: number;
  usuarioActivo: BudgetUserIdentity | null;
  onSuccess: () => Promise<void> | void;
}

export function BudgetFormModal({
  open,
  onOpenChange,
  budgetToEdit,
  nextSequenceHint = 1,
  usuarioActivo,
  onSuccess
}: BudgetFormModalProps) {
  const isEditing = Boolean(budgetToEdit);

  const [codigo, setCodigo] = useState('');
  const [fechaEmision, setFechaEmision] = useState(() => hoyCaracasISO());
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteRif, setClienteRif] = useState('');
  const [titulo, setTitulo] = useState('');
  const [origen, setOrigen] = useState<BudgetOriginKey>('SERVICIOS_APU');
  const [estado, setEstado] = useState<string>('EMITIDO');
  const [subtotalInput, setSubtotalInput] = useState('');
  const [aplicaIva, setAplicaIva] = useState(true);
  const [ivaInput, setIvaInput] = useState('');
  const [costoEstimadoInput, setCostoEstimadoInput] = useState('');
  const [esHistorico, setEsHistorico] = useState(false);
  const [cobradoPrevioInput, setCobradoPrevioInput] = useState('');
  const [sinDesgloseHistorico, setSinDesgloseHistorico] = useState(false);
  const [observaciones, setObservaciones] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (budgetToEdit) {
      const classifiedOrigin = classifyBudgetOrigin(budgetToEdit);
      const hasIva =
        budgetToEdit.aplicaIva !== undefined
          ? Boolean(budgetToEdit.aplicaIva)
          : Number(budgetToEdit.ivaUsd || 0) > 0;

      setCodigo(budgetToEdit.codigo || '');
      setFechaEmision(budgetToEdit.fechaEmision || hoyCaracasISO());
      setClienteNombre(budgetToEdit.clienteNombre || '');
      setClienteRif(budgetToEdit.clienteRif || '');
      setTitulo(budgetToEdit.titulo || '');
      setOrigen(classifiedOrigin);
      setEstado(normalizeBudgetState(budgetToEdit.estado));
      setSubtotalInput(
        String(
          budgetToEdit.subtotalUsd ??
            budgetToEdit.baseIngresoSinIvaUsd ??
            budgetToEdit.totalUsd ??
            ''
        )
      );
      setAplicaIva(hasIva);
      setIvaInput(hasIva && budgetToEdit.ivaUsd ? String(budgetToEdit.ivaUsd) : '');
      setCostoEstimadoInput(
        budgetToEdit.costoHistoricoEstimadoUsd
          ? String(budgetToEdit.costoHistoricoEstimadoUsd)
          : ''
      );
      setEsHistorico(Boolean(budgetToEdit.esHistorico));
      setCobradoPrevioInput(
        budgetToEdit.cobradoPrevioUsd
          ? String(budgetToEdit.cobradoPrevioUsd)
          : ''
      );
      setSinDesgloseHistorico(Boolean(budgetToEdit.sinDesgloseHistorico));
      setObservaciones(budgetToEdit.observaciones || '');
    } else {
      const today = hoyCaracasISO();
      const year = today.slice(0, 4);
      setCodigo(`PRES-${year}-${String(nextSequenceHint).padStart(3, '0')}`);
      setFechaEmision(today);
      setClienteNombre('');
      setClienteRif('');
      setTitulo('');
      setOrigen('SERVICIOS_APU');
      setEstado('EMITIDO');
      setSubtotalInput('');
      setAplicaIva(true);
      setIvaInput('');
      setCostoEstimadoInput('');
      setEsHistorico(false);
      setCobradoPrevioInput('');
      setSinDesgloseHistorico(false);
      setObservaciones('');
    }
    setSaving(false);
  }, [open, budgetToEdit, nextSequenceHint]);

  const liveTotals = useMemo(() => {
    let subCents = 0;
    try {
      subCents = Math.max(0, toMinorUnits(parseOptionalMoney(subtotalInput, 0)));
    } catch {
      subCents = 0;
    }

    const autoIvaCents = aplicaIva ? calcPctOfCents(subCents, 16) : 0;
    const autoIvaUsd = fromMinorUnits(autoIvaCents);

    let ivaCents = 0;
    if (aplicaIva) {
      try {
        const resolvedIva = parseOptionalMoney(ivaInput, autoIvaUsd);
        ivaCents = Math.max(0, toMinorUnits(resolvedIva));
      } catch {
        ivaCents = autoIvaCents;
      }
    }

    return {
      subtotalUsd: fromMinorUnits(subCents),
      autoIvaUsd,
      ivaUsd: fromMinorUnits(ivaCents),
      totalUsd: fromMinorUnits(subCents + ivaCents)
    };
  }, [subtotalInput, aplicaIva, ivaInput]);

  const handleToggleHistorico = (next: boolean) => {
    setEsHistorico(next);
    if (next && origen !== 'HISTORICO') {
      setOrigen('HISTORICO');
    } else if (!next) {
      setSinDesgloseHistorico(false);
      setCobradoPrevioInput('');
      if (origen === 'HISTORICO') {
        setOrigen('SERVICIOS_APU');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    try {
      const legacySourceId = budgetToEdit
        ? budgetToEdit.legacySourceId ||
          (budgetToEdit.soloLecturaLegacy
            ? budgetToEdit.id.replace(/^(m6-|m12-)/, '')
            : '')
        : '';

      await saveMasterBudget(
        {
          id:
            budgetToEdit && !budgetToEdit.soloLecturaLegacy
              ? budgetToEdit.id
              : '',
          legacySourceId,
          origen,
          codigo: codigo.trim().toUpperCase(),
          fechaEmision,
          clienteNombre,
          clienteRif: clienteRif.trim().toUpperCase(),
          titulo,
          subtotalUsd: subtotalInput,
          aplicaIva,
          ivaUsd: aplicaIva ? ivaInput : 0,
          estado,
          esHistorico,
          sinDesgloseHistorico: esHistorico ? sinDesgloseHistorico : false,
          cobradoPrevioUsd: esHistorico && cobradoPrevioInput.trim() !== ''
            ? cobradoPrevioInput
            : 0,
          costoHistoricoEstimadoUsd:
            esHistorico && sinDesgloseHistorico
              ? 0
              : costoEstimadoInput.trim() !== ''
              ? costoEstimadoInput
              : 0,
          observaciones,
          facturasSeniat: budgetToEdit?.facturasSeniat || [],
          createdAt: budgetToEdit?.createdAt
        },
        usuarioActivo
      );

      toast.success(
        isEditing
          ? `Presupuesto ${codigo.trim().toUpperCase()} actualizado.`
          : `Presupuesto ${codigo.trim().toUpperCase()} registrado en Cartera Maestra.`
      );
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el presupuesto maestro.'
      );
    } finally {
      setSaving(false);
    }
  };

  const stateList = BUDGET_STATES as readonly CanonicalBudgetState[];

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        isEditing
          ? `Editar presupuesto ${budgetToEdit?.codigo ?? ''}`
          : 'Nuevo presupuesto en Cartera Maestra'
      }
      description="Control unificado de propuestas comerciales, ventas de equipos y registros históricos."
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
            form="master-budget-form"
            loading={saving}
          >
            Guardar presupuesto
          </Button>
        </>
      }
    >
      <form
        id="master-budget-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Código *
            </label>
            <input
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="PRES-2026-001"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 uppercase tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha de emisión
            </label>
            <input
              type="date"
              required
              value={fechaEmision}
              onChange={(e) => setFechaEmision(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cliente / Razón social *
            </label>
            <input
              type="text"
              required
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
              placeholder="Ej. Clínica Vista California, C.A."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              RIF Cliente
            </label>
            <input
              type="text"
              value={clienteRif}
              onChange={(e) => setClienteRif(e.target.value.toUpperCase())}
              placeholder="J-00000000-0"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Título / Descripción del alcance
          </label>
          <input
            type="text"
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ej. Mantenimiento mayor de Chiller + suministro de componentes"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Origen comercial
            </label>
            <select
              value={origen}
              onChange={(e) => setOrigen(e.target.value as BudgetOriginKey)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="SERVICIOS_APU">Servicios / APU</option>
              <option value="VENTA_EQUIPOS">Venta de Equipos</option>
              <option value="HISTORICO">Registro Histórico</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Estado comercial
            </label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {stateList.map((st) => (
                <option key={st} value={st}>
                  {BUDGET_STATE_META[st]?.label ?? st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subtotal sin IVA (USD) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={subtotalInput}
                onChange={(e) => setSubtotalInput(e.target.value)}
                placeholder="0.00"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-700">
                  IVA USD (16%)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aplicaIva}
                  onClick={() => setAplicaIva((prev) => !prev)}
                  className={cn(
                    'relative inline-flex h-4 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
                    aplicaIva ? 'bg-indigo-600' : 'bg-slate-300'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-3 w-3 rounded-full bg-white transition-transform',
                      aplicaIva ? 'translate-x-4' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={!aplicaIva}
                value={aplicaIva ? ivaInput : ''}
                onChange={(e) => setIvaInput(e.target.value)}
                placeholder={
                  aplicaIva
                    ? `Auto: ${liveTotals.autoIvaUsd.toFixed(2)}`
                    : 'Exento (0.00)'
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 tabular-nums disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Costo estimado base (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={esHistorico && sinDesgloseHistorico}
                value={esHistorico && sinDesgloseHistorico ? '' : costoEstimadoInput}
                onChange={(e) => setCostoEstimadoInput(e.target.value)}
                placeholder="0.00"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 tabular-nums disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-xs">
            <span className="text-slate-600 tabular-nums">
              Base rentable s/IVA:{' '}
              <strong className="text-slate-900">
                {formatUSD(liveTotals.subtotalUsd)}
              </strong>{' '}
              · IVA:{' '}
              <strong className="text-slate-900">
                {formatUSD(liveTotals.ivaUsd)}
              </strong>
            </span>
            <span className="text-sm font-bold text-indigo-700 tabular-nums whitespace-nowrap">
              Total USD: {formatUSD(liveTotals.totalUsd)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Registro histórico (emitido o ejecutado previamente)
              </p>
              <p className="text-[11px] text-slate-500">
                Permite declarar cobros anteriores sin duplicar el saldo actual de Tesorería.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={esHistorico}
              onClick={() => handleToggleHistorico(!esHistorico)}
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
                esHistorico ? 'bg-indigo-600' : 'bg-slate-300'
              )}
            >
              <span
                className={cn(
                  'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                  esHistorico ? 'translate-x-4' : 'translate-x-0'
                )}
              />
            </button>
          </div>

          {esHistorico && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cobrado previo histórico (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cobradoPrevioInput}
                  onChange={(e) => setCobradoPrevioInput(e.target.value)}
                  placeholder="0.00"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none pt-3">
                <input
                  type="checkbox"
                  checked={sinDesgloseHistorico}
                  onChange={(e) => setSinDesgloseHistorico(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Sin desglose de costos histórico (no promediar margen)
              </label>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Notas u observaciones internas
          </label>
          <textarea
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Condiciones comerciales, orden de compra o notas de seguimiento..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}
