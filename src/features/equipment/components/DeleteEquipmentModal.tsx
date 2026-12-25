import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Modal } from '../../../shared/ui';
import type { EnrichedEquipmentRecord } from '../equipmentViewModel';

export interface DeleteEquipmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipment: EnrichedEquipmentRecord | null;
  onConfirmDelete: (equipment: EnrichedEquipmentRecord) => Promise<void>;
}

export function DeleteEquipmentModal({
  open,
  onOpenChange,
  equipment,
  onConfirmDelete
}: DeleteEquipmentModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmText('');
    }
  }, [open, equipment?.id]);

  if (!equipment) return null;

  const normalizedInput = confirmText.trim().toLowerCase();
  const matchesCode =
    Boolean(equipment.codigo) &&
    normalizedInput === equipment.codigo.trim().toLowerCase();
  const matchesName = normalizedInput === equipment.nombre.trim().toLowerCase();
  const isConfirmed = matchesCode || matchesName;

  const hasLinkedRecords =
    equipment.openWorkOrdersCount > 0 || equipment.activePreventiveCount > 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;

    try {
      setDeleting(true);
      await onConfirmDelete(equipment);
      toast.success(
        `Activo "${equipment.codigo}" eliminado y registrado en auditoría forense.`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No fue posible eliminar el activo.'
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
      title="Eliminar activo tecnológico"
      description="Esta operación elimina la hoja de vida del equipo y deja registro inmutable en auditoría."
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
            form="delete-equipment-form"
            disabled={!isConfirmed}
            loading={deleting}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Eliminar equipo
          </Button>
        </>
      }
    >
      <form
        id="delete-equipment-form"
        onSubmit={handleConfirm}
        className="space-y-4"
      >
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-900">
              {equipment.nombre}
            </span>
            <Badge
              variant="neutral"
              className="font-mono tabular-nums whitespace-nowrap"
            >
              {equipment.codigo}
            </Badge>
          </div>
          <p className="mt-1 text-[11px] text-slate-600">
            {equipment.sedeNombre} · {equipment.areaNombre}
          </p>
          <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 tabular-nums flex-wrap">
            <span className="whitespace-nowrap">
              {equipment.openWorkOrdersCount} OTs abiertas
            </span>
            <span className="whitespace-nowrap">
              · {equipment.activePreventiveCount} planes MP
            </span>
            <span className="whitespace-nowrap">
              · {equipment.readingsCount} lecturas registradas
            </span>
          </div>
        </div>

        {hasLinkedRecords && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-semibold">
                Activo con órdenes o planes preventivos vinculados
              </p>
              <p className="text-amber-800 leading-relaxed">
                Este equipo registra{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {equipment.openWorkOrdersCount} OT(s) abierta(s)
                </strong>{' '}
                y{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {equipment.activePreventiveCount} plan(es) preventivo(s)
                </strong>
                . Verifica su cierre o reasignación antes de retirarlo del parque.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Para confirmar, escribe el tag{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {equipment.codigo}
            </span>{' '}
            o el nombre exacto del equipo:
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={equipment.codigo}
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
          />
        </div>
      </form>
    </Modal>
  );
}
