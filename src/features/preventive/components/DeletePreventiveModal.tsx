import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../../shared/ui';
import type { EnrichedPreventivePlanRecord } from '../preventiveViewModel';

export interface DeletePreventiveModalProps {
  plan: EnrichedPreventivePlanRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deleting: boolean;
  onConfirmDelete: (plan: EnrichedPreventivePlanRecord, motivo: string) => Promise<void>;
}

export function DeletePreventiveModal({
  plan,
  open,
  onOpenChange,
  deleting,
  onConfirmDelete
}: DeletePreventiveModalProps) {
  const [typedConfirmation, setTypedConfirmation] = useState('');
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (!open) return;
    setTypedConfirmation('');
    setMotivo('');
  }, [open, plan]);

  if (!plan) return null;

  const cleanTyped = typedConfirmation.trim().toLowerCase();
  const matchesCodeOrTitle =
    cleanTyped.length > 0 &&
    (cleanTyped === plan.codigo.trim().toLowerCase() ||
      cleanTyped === plan.nombre.trim().toLowerCase());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchesCodeOrTitle) return;
    await onConfirmDelete(plan, motivo.trim() || 'Depuración de plan preventivo maestro');
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Eliminar Plan Preventivo Maestro"
      description="Esta acción queda registrada en la bitácora forense inmutable"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={deleting}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="delete-preventive-form"
            variant="danger"
            size="sm"
            loading={deleting}
            disabled={!matchesCodeOrTitle}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar permanentemente
          </Button>
        </>
      }
    >
      <form id="delete-preventive-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-900">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Vas a eliminar <span className="tabular-nums">{plan.codigo}</span> · {plan.nombre}
            </p>
            <p className="text-rose-800">
              Las órdenes de trabajo históricas ya generadas se conservarán en el módulo de OTs,
              pero este plan dejará de programar vencimientos futuros.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Para confirmar, escribe <strong className="tabular-nums">{plan.codigo}</strong> o el
            título exacto *
          </label>
          <input
            type="text"
            required
            value={typedConfirmation}
            onChange={(e) => setTypedConfirmation(e.target.value)}
            placeholder={plan.codigo}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Motivo para auditoría forense
          </label>
          <input
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Reemplazado por protocolo actualizado / Equipo retirado"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
