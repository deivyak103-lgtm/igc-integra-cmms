import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { formatUSD, formatVES } from '../../../domain/finance/formatters';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { addSeniatInvoiceToBudgetV3 } from '../../../services/treasuryV3Service';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Modal } from '../../../shared/ui';
import {
  computeSeniatInvoicePreview,
  normalizeBudgetState,
  type EnrichedMasterBudget,
  type SeniatDocType
} from '../budgetsViewModel';
import type { BudgetUserIdentity } from './BudgetFormModal';

interface AddSeniatInvoiceBridgePayload {
  tipoDocumento: SeniatDocType;
  numeroFactura: string;
  numeroControl: string;
  fechaEmision: string;
  tasaBcv: string;
  facturaAfectada?: string;
  baseImponibleUsd: string;
  montoExentoUsd: string;
  ivaUsd: string;
  retencionIvaPct: string;
  retencionIslrPct: string;
  sustraendoIslrUsd: string;
  baseIgtfUsd: string;
  igtfUsd: string;
  comprobanteRetIva?: string;
  fechaRetIva?: string;
  comprobanteRetIslr?: string;
  fechaRetIslr?: string;
  observaciones?: string;
}

const issueSeniatInvoice = addSeniatInvoiceToBudgetV3 as unknown as (
  budget: EnrichedMasterBudget,
  invoiceData: AddSeniatInvoiceBridgePayload,
  usuarioActivo: BudgetUserIdentity | null
) => Promise<unknown>;

export interface SeniatInvoiceModalProps {
  budget: EnrichedMasterBudget | null;
  tasaBcvActual: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  usuarioActivo: BudgetUserIdentity | null;
  onSuccess: () => Promise<void> | void;
}

const RET_IVA_PRESETS = ['0', '75', '100'] as const;

export function SeniatInvoiceModal({
  budget,
  tasaBcvActual,
  open,
  onOpenChange,
  usuarioActivo,
  onSuccess
}: SeniatInvoiceModalProps) {
  const [tipoDocumento, setTipoDocumento] = useState<SeniatDocType>('FACTURA');
  const [numeroFactura, setNumeroFactura] = useState('');
  const [numeroControl, setNumeroControl] = useState('');
  const [fechaEmision, setFechaEmision] = useState(() => hoyCaracasISO());
  const [tasaBcvInput, setTasaBcvInput] = useState('');
  const [facturaAfectada, setFacturaAfectada] = useState('');
  const [baseImponibleInput, setBaseImponibleInput] = useState('');
  const [montoExentoInput, setMontoExentoInput] = useState('0');
  const [ivaInput, setIvaInput] = useState('');
  const [retencionIvaPct, setRetencionIvaPct] = useState('75');
  const [retencionIslrPct, setRetencionIslrPct] = useState('2');
  const [sustraendoIslrInput, setSustraendoIslrInput] = useState('0');
  const [baseIgtfInput, setBaseIgtfInput] = useState('0');
  const [igtfInput, setIgtfInput] = useState('');
  const [showVouchers, setShowVouchers] = useState(false);
  const [comprobanteRetIva, setComprobanteRetIva] = useState('');
  const [fechaRetIva, setFechaRetIva] = useState('');
  const [comprobanteRetIslr, setComprobanteRetIslr] = useState('');
  const [fechaRetIslr, setFechaRetIslr] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !budget) return;

    const baseDefault =
      budget.baseIngresoSinIvaUsd ?? budget.subtotalUsd ?? budget.totalUsd ?? 0;

    setTipoDocumento('FACTURA');
    setNumeroFactura('');
    setNumeroControl('');
    setFechaEmision(hoyCaracasISO());
    setTasaBcvInput(tasaBcvActual !== null ? String(tasaBcvActual) : '');
    setFacturaAfectada('');
    setBaseImponibleInput(baseDefault > 0 ? String(baseDefault) : '');
    setMontoExentoInput('0');
    setIvaInput('');
    setRetencionIvaPct('75');
    setRetencionIslrPct('2');
    setSustraendoIslrInput('0');
    setBaseIgtfInput('0');
    setIgtfInput('');
    setShowVouchers(false);
    setComprobanteRetIva('');
    setFechaRetIva('');
    setComprobanteRetIslr('');
    setFechaRetIslr('');
    setObservaciones('');
    setInlineError('');
    setSubmitting(false);
  }, [open, budget, tasaBcvActual]);

  const preview = useMemo(
    () =>
      computeSeniatInvoicePreview({
        tipoDocumento,
        baseImponibleUsd: baseImponibleInput,
        montoExentoUsd: montoExentoInput,
        ivaUsd: ivaInput,
        retencionIvaPct,
        retencionIslrPct,
        sustraendoIslrUsd: sustraendoIslrInput,
        baseIgtfUsd: baseIgtfInput,
        igtfUsd: igtfInput,
        tasaBcv: tasaBcvInput
      }),
    [
      tipoDocumento,
      baseImponibleInput,
      montoExentoInput,
      ivaInput,
      retencionIvaPct,
      retencionIslrPct,
      sustraendoIslrInput,
      baseIgtfInput,
      igtfInput,
      tasaBcvInput
    ]
  );

  const budgetNormState = budget ? normalizeBudgetState(budget.estado) : 'EMITIDO';
  const isBudgetBlocked =
    budgetNormState === 'ANULADO' || budgetNormState === 'RECHAZADO';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budget || isBudgetBlocked || submitting) return;

    setInlineError('');
    setSubmitting(true);
    try {
      await issueSeniatInvoice(
        budget,
        {
          tipoDocumento,
          numeroFactura: numeroFactura.trim().toUpperCase(),
          numeroControl: numeroControl.trim().toUpperCase(),
          fechaEmision,
          tasaBcv: tasaBcvInput,
          facturaAfectada:
            tipoDocumento !== 'FACTURA'
              ? facturaAfectada.trim().toUpperCase()
              : '',
          baseImponibleUsd: baseImponibleInput,
          montoExentoUsd: montoExentoInput,
          ivaUsd: ivaInput,
          retencionIvaPct,
          retencionIslrPct,
          sustraendoIslrUsd: sustraendoIslrInput,
          baseIgtfUsd: baseIgtfInput,
          igtfUsd: igtfInput,
          comprobanteRetIva,
          fechaRetIva,
          comprobanteRetIslr,
          fechaRetIslr,
          observaciones
        },
        usuarioActivo
      );

      toast.success(
        `${tipoDocumento} N° ${numeroFactura
          .trim()
          .toUpperCase()} asociada a ${budget.codigo}.`
      );
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo emitir el documento fiscal SENIAT.';
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        budget
          ? `Emitir documento SENIAT · ${budget.codigo}`
          : 'Emitir documento SENIAT'
      }
      description={
        budget
          ? `${budget.clienteNombre}${
              budget.clienteRif ? ` (${budget.clienteRif})` : ''
            }`
          : 'Registro fiscal con validación de N° Control, retenciones e IGTF'
      }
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
            form="seniat-invoice-form"
            loading={submitting}
            disabled={isBudgetBlocked || submitting}
          >
            Registrar documento SENIAT
          </Button>
        </>
      }
    >
      {budget && (
        <form
          id="seniat-invoice-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          {isBudgetBlocked && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-rose-900">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>
                Este presupuesto se encuentra en estado{' '}
                <strong>{budgetNormState}</strong> y no admite emisión fiscal.
              </span>
            </div>
          )}

          {inlineError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-rose-900">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{inlineError}</span>
            </div>
          )}

          {tasaBcvActual === null && !tasaBcvInput.trim() && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                No hay tasa BCV general configurada; debes ingresar la tasa oficial aplicable al documento.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo documento
              </label>
              <select
                value={tipoDocumento}
                onChange={(e) =>
                  setTipoDocumento(e.target.value as SeniatDocType)
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="FACTURA">Factura</option>
                <option value="NOTA_CREDITO">Nota de Crédito</option>
                <option value="NOTA_DEBITO">Nota de Débito</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                N° Factura / Doc *
              </label>
              <input
                type="text"
                required
                value={numeroFactura}
                onChange={(e) => setNumeroFactura(e.target.value.toUpperCase())}
                placeholder="000125"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                N° Control SENIAT *
              </label>
              <input
                type="text"
                required
                value={numeroControl}
                onChange={(e) => setNumeroControl(e.target.value.toUpperCase())}
                placeholder="00-000125"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha emisión *
              </label>
              <input
                type="date"
                required
                value={fechaEmision}
                onChange={(e) => setFechaEmision(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tasa BCV aplicada *
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={tasaBcvInput}
                onChange={(e) => setTasaBcvInput(e.target.value)}
                placeholder="Bs / USD"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base imponible USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={baseImponibleInput}
                onChange={(e) => setBaseImponibleInput(e.target.value)}
                placeholder="0.00"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monto exento USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={montoExentoInput}
                onChange={(e) => setMontoExentoInput(e.target.value)}
                placeholder="0.00"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                IVA USD (vacío = 16%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ivaInput}
                onChange={(e) => setIvaInput(e.target.value)}
                placeholder={`Auto: ${preview.defaultIva16Usd.toFixed(2)}`}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {tipoDocumento !== 'FACTURA' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                N° Factura afectada ({tipoDocumento})
              </label>
              <input
                type="text"
                value={facturaAfectada}
                onChange={(e) =>
                  setFacturaAfectada(e.target.value.toUpperCase())
                }
                placeholder="Ej. 000120"
                className="h-9 w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Ret. IVA %
                </label>
                <div className="inline-flex items-center gap-1">
                  {RET_IVA_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRetencionIvaPct(preset)}
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors',
                        retencionIvaPct === preset
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      )}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={retencionIvaPct}
                onChange={(e) => setRetencionIvaPct(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ret. ISLR %
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={retencionIslrPct}
                onChange={(e) => setRetencionIslrPct(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sustraendo ISLR USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={sustraendoIslrInput}
                onChange={(e) => setSustraendoIslrInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base IGTF USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={baseIgtfInput}
                onChange={(e) => setBaseIgtfInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                IGTF 3% USD (vacío = auto)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={igtfInput}
                onChange={(e) => setIgtfInput(e.target.value)}
                placeholder={`Auto: ${preview.defaultIgtf3Usd.toFixed(2)}`}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Observaciones fiscales
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas opcionales del documento fiscal..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setShowVouchers((prev) => !prev)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl"
            >
              <span>Comprobantes de retención IVA / ISLR (opcional)</span>
              {showVouchers ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showVouchers && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 px-3.5 pb-3.5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    N° Comp. Ret. IVA
                  </label>
                  <input
                    type="text"
                    value={comprobanteRetIva}
                    onChange={(e) => setComprobanteRetIva(e.target.value)}
                    placeholder="202612000001"
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Fecha Ret. IVA
                  </label>
                  <input
                    type="date"
                    value={fechaRetIva}
                    onChange={(e) => setFechaRetIva(e.target.value)}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    N° Comp. Ret. ISLR
                  </label>
                  <input
                    type="text"
                    value={comprobanteRetIslr}
                    onChange={(e) => setComprobanteRetIslr(e.target.value)}
                    placeholder="Comp. ISLR"
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Fecha Ret. ISLR
                  </label>
                  <input
                    type="date"
                    value={fechaRetIslr}
                    onChange={(e) => setFechaRetIslr(e.target.value)}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Vista previa fiscal SENIAT
              </span>
              <Badge variant="indigo">{tipoDocumento}</Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                <span className="text-[11px] text-slate-500 block">
                  Total Facturado USD
                </span>
                <span className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatUSD(preview.totalFacturadoUsd)}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                <span className="text-[11px] text-slate-500 block">
                  Equivalente Bs (BCV)
                </span>
                <span className="text-sm font-bold text-slate-800 tabular-nums whitespace-nowrap">
                  {preview.totalFacturadoBs !== null
                    ? formatVES(preview.totalFacturadoBs)
                    : 'Indicar tasa'}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                <span className="text-[11px] text-slate-500 block">
                  Retenciones Totales
                </span>
                <span className="text-sm font-bold text-amber-800 tabular-nums whitespace-nowrap">
                  -{formatUSD(preview.totalRetencionesUsd)}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                <span className="text-[11px] text-slate-500 block">
                  Neto a Cobrar USD
                </span>
                <span className="text-sm font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                  {formatUSD(preview.netoACobrarUsd)}
                </span>
              </div>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
