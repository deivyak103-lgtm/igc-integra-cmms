import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { formatUSD, formatVES } from '../../../domain/finance/formatters';
import { annulTreasuryMovementV3 } from '../../../services/treasuryV3Service';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Modal } from '../../../shared/ui';
import type { TreasuryMovementRecord } from '../treasuryViewModel';
import type { TreasuryUserIdentity } from './MovementFormDrawer';

export interface ReverseMovementModalProps {
  movement: TreasuryMovementRecord | null;
  accountName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  usuarioActivo: TreasuryUserIdentity | null;
  onSuccess: () => Promise<void> | void;
}

const MIN_REASON_LENGTH = 10;

const annulMovement = annulTreasuryMovementV3 as unknown as (
  movId: string,
  usuarioActivo: TreasuryUserIdentity | null,
  motivo: string
) => Promise<unknown>;

export function ReverseMovementModal({
  movement,
  accountName,
  open,
  onOpenChange,
  usuarioActivo,
  onSuccess
}: ReverseMovementModalProps) {
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMotivo('');
      setSubmitting(false);
    }
  }, [open, movement?.id]);

  const trimmedLength = motivo.trim().length;
  const isReasonValid = trimmedLength >= MIN_REASON_LENGTH;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movement || !isReasonValid || submitting) return;

    setSubmitting(true);
    try {
      await annulMovement(
        movement.id,
        usuarioActivo,
        motivo.trim()
      );
      toast.success('Asiento revertido y registrado en bitácora de auditoría.');
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo revertir el asiento contable.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Revertir asiento contable"
      description="Los movimientos financieros nunca se eliminan físicamente; quedan marcados como anulados con trazabilidad forense."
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
            variant="danger"
            size="md"
            type="submit"
            form="reverse-movement-form"
            loading={submitting}
            disabled={!isReasonValid || submitting}
          >
            Confirmar reversión
          </Button>
        </>
      }
    >
      {movement && (
        <form
          id="reverse-movement-form"
          onSubmit={handleConfirm}
          className="space-y-4"
        >
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <span className="text-xs font-semibold text-rose-900">
                  Resumen del asiento a anular
                </span>
              </div>
              <Badge variant="danger">{movement.tipo}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div>
                <span className="text-slate-500 block">Fecha</span>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {movement.fecha}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Monto registrado</span>
                <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {movement.moneda === 'BS'
                    ? formatVES(movement.montoOriginal)
                    : formatUSD(movement.montoOriginal)}{' '}
                  ({formatUSD(movement.equivalenteUsd)})
                </span>
              </div>
            </div>

            <div className="text-xs pt-1 border-t border-rose-200/70">
              <p className="text-slate-600">
                Cuenta:{' '}
                <strong className="text-slate-900">
                  {accountName || movement.cuentaId}
                </strong>
              </p>
              <p className="text-slate-700 font-medium mt-0.5">
                {movement.concepto}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="reverse-reason-input"
                className="text-xs font-semibold text-slate-700"
              >
                Motivo obligatorio de auditoría
              </label>
              <span
                className={cn(
                  'text-[11px] font-semibold tabular-nums whitespace-nowrap',
                  isReasonValid ? 'text-emerald-700' : 'text-amber-700'
                )}
              >
                {trimmedLength} / {MIN_REASON_LENGTH} mín.
              </span>
            </div>
            <textarea
              id="reverse-reason-input"
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Explica con claridad la causa de la reversión (ej. monto duplicado, cuenta equivocada, reverso bancario)..."
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
