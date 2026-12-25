import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatUSD } from '../../../domain/finance/formatters';
import { Badge, Button, Modal } from '../../../shared/ui';
import type { EnrichedWorkOrderRecord } from '../workOrdersViewModel';

export interface DeleteWorkOrderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrder: EnrichedWorkOrderRecord | null;
  onConfirmDelete: (workOrder: EnrichedWorkOrderRecord) => Promise<void>;
}

export function DeleteWorkOrderModal({
  open,
  onOpenChange,
  workOrder,
  onConfirmDelete
}: DeleteWorkOrderModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) setConfirmText('');
  }, [open, workOrder?.id]);

  if (!workOrder) return null;

  const isConfirmed =
    confirmText.trim().toUpperCase() === workOrder.folio.trim().toUpperCase();

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;

    try {
      setDeleting(true);
      await onConfirmDelete(workOrder);
      toast.success(
        `Orden ${workOrder.folio} eliminada y registrada en auditoría forense.`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No fue posible eliminar la orden de trabajo.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Eliminar Orden de Trabajo"
      description="Esta acción elimina el expediente de la OT y queda registrada en la bitácora forense."
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={deleting}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            size="sm"
            type="submit"
            form="delete-workorder-form"
            disabled={!isConfirmed}
            loading={deleting}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Eliminar OT
          </Button>
        </>
      }
    >
      <form
        id="delete-workorder-form"
        onSubmit={handleConfirm}
        className="space-y-4"
      >
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 truncate">
              {workOrder.titulo}
            </span>
            <Badge
              variant="neutral"
              className="font-mono tabular-nums whitespace-nowrap"
            >
              {workOrder.folio}
            </Badge>
          </div>
          <p className="text-[11px] text-slate-600">
            {workOrder.sedeNombre} · {workOrder.equipoCodigo} —{' '}
            {workOrder.equipoNombre}
          </p>
        </div>

        {workOrder.partsCount > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-semibold">
                Orden con repuestos de Kardex imputados
              </p>
              <p className="text-amber-800 leading-relaxed">
                Esta OT tiene{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {workOrder.partsCount} ítem(s)
                </strong>{' '}
                imputados por un valor referencial de{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {formatUSD(workOrder.partsTotalCostUsd)}
                </strong>
                . Si requieres reintegrar existencias físicas, registra una entrada manual en Kardex.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Para confirmar, escribe exactamente el folio{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {workOrder.folio}
            </span>
            :
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={workOrder.folio}
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs uppercase text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
          />
        </div>
      </form>
    </Modal>
  );
}
