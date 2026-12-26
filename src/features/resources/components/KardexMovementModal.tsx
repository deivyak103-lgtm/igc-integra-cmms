import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Button, Modal } from '../../../shared/ui';
import type { ApplyKardexMovementInput } from '../resourcesRepository';
import {
  calculateStockAdjustment,
  computeSingleItemValuationCents,
  type EnrichedKardexItem,
  type KardexMovementType
} from '../resourcesViewModel';

export interface KardexMovementModalProps {
  item: EnrichedKardexItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  onConfirm: (item: EnrichedKardexItem, input: ApplyKardexMovementInput) => Promise<void>;
}

const MOVEMENT_OPTIONS: ReadonlyArray<{
  key: KardexMovementType;
  label: string;
}> = [
  { key: 'ENTRADA', label: 'Entrada (+)' },
  { key: 'SALIDA', label: 'Salida (-)' },
  { key: 'AJUSTE', label: 'Ajuste físico (=)' }
];

export function KardexMovementModal({
  item,
  open,
  onOpenChange,
  saving,
  onConfirm
}: KardexMovementModalProps) {
  const [tipo, setTipo] = useState<KardexMovementType>('ENTRADA');
  const [cantidad, setCantidad] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [referenciaOt, setReferenciaOt] = useState('');

  useEffect(() => {
    if (!open || !item) return;
    setTipo('ENTRADA');
    setCantidad('1');
    setMotivo('');
    setReferenciaOt('');
  }, [item, open]);

  const adjustment = useMemo(() => {
    if (!item) return { valid: false, nextStock: 0, delta: 0 };
    return calculateStockAdjustment(item.stockActual, tipo, cantidad);
  }, [cantidad, item, tipo]);

  const effectiveValuation = useMemo(() => {
    if (!item || !adjustment.valid) return 0;
    const qty = tipo === 'AJUSTE' ? Math.abs(adjustment.delta) : Math.abs(Number(cantidad) || 0);
    return computeSingleItemValuationCents(qty, item.costoUnitarioUsd).totalUsd;
  }, [adjustment.delta, adjustment.valid, cantidad, item, tipo]);

  if (!item) return null;

  const canSubmit = adjustment.valid && motivo.trim().length >= 3;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onConfirm(item, {
      tipo,
      cantidad: Number(cantidad),
      motivo: motivo.trim(),
      referenciaOt: referenciaOt.trim()
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={`Movimiento de Kardex · ${item.codigo}`}
      description={item.nombre}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="kardex-movement-form"
            variant="primary"
            size="sm"
            loading={saving}
            disabled={!canSubmit}
          >
            Confirmar movimiento
          </Button>
        </>
      }
    >
      <form id="kardex-movement-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1 border border-slate-200">
          {MOVEMENT_OPTIONS.map((opt) => {
            const active = tipo === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setTipo(opt.key);
                  if (opt.key === 'AJUSTE') {
                    setCantidad(String(item.stockActual));
                  } else if (Number(cantidad) <= 0) {
                    setCantidad('1');
                  }
                }}
                className={cn(
                  'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {opt.key === 'ENTRADA' && <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />}
                {opt.key === 'SALIDA' && <ArrowUpRight className="h-3.5 w-3.5 text-amber-600" />}
                {opt.key === 'AJUSTE' && <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />}
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
          <div>
            <p className="text-slate-500">Existencia actual</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
              {item.stockActual} {item.unidad}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Nuevo stock proyectado</p>
            <p
              className={cn(
                'mt-0.5 text-sm font-bold tabular-nums whitespace-nowrap',
                adjustment.valid ? 'text-indigo-700' : 'text-rose-600'
              )}
            >
              {adjustment.valid ? `${adjustment.nextStock} ${item.unidad}` : 'Inválido'}
            </p>
          </div>
        </div>

        {!adjustment.valid && adjustment.error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{adjustment.error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {tipo === 'AJUSTE'
                ? `Conteo físico final (${item.unidad}) *`
                : `Cantidad (${item.unidad}) *`}
            </label>
            <input
              type="number"
              min={tipo === 'AJUSTE' ? 0 : 0.01}
              step="any"
              required
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Folio OT / Factura (Opcional)
            </label>
            <input
              type="text"
              value={referenciaOt}
              onChange={(e) => setReferenciaOt(e.target.value)}
              placeholder="Ej. OT-00105 o FAC-881"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Motivo / Referencia Técnica *
          </label>
          <input
            type="text"
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Reposición por compra de stock / Despacho a clínica / Conteo cíclico"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {adjustment.valid && (
          <p className="text-[11px] text-slate-500 text-right tabular-nums">
            Impacto valorizado del movimiento:{' '}
            <strong className="text-slate-800">{formatUSD(effectiveValuation)}</strong>
          </p>
        )}
      </form>
    </Modal>
  );
}
