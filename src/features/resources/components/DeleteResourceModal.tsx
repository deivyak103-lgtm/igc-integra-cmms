import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../../shared/ui';
import type { SelectedResourceEntity } from './ResourceDetailDrawer';

export interface DeleteResourceModalProps {
  target: SelectedResourceEntity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deleting: boolean;
  onConfirmDelete: (target: SelectedResourceEntity, motivo: string) => Promise<void>;
}

function getEntityTokens(target: SelectedResourceEntity): {
  kindLabel: string;
  primaryToken: string;
  secondaryToken: string;
  displayName: string;
} {
  if (target.kind === 'kardex') {
    return {
      kindLabel: 'Repuesto / Ítem de Kardex',
      primaryToken: target.data.codigo,
      secondaryToken: target.data.nombre,
      displayName: `${target.data.codigo} · ${target.data.nombre}`
    };
  }
  if (target.kind === 'supplier') {
    return {
      kindLabel: 'Proveedor Homologado',
      primaryToken: target.data.rif,
      secondaryToken: target.data.razonSocial,
      displayName: `${target.data.razonSocial} (${target.data.rif})`
    };
  }
  return {
    kindLabel: 'Colaborador / Especialista',
    primaryToken: target.data.cedula || target.data.nombre,
    secondaryToken: target.data.nombre,
    displayName: `${target.data.nombre} (${target.data.cargo})`
  };
}

export function DeleteResourceModal({
  target,
  open,
  onOpenChange,
  deleting,
  onConfirmDelete
}: DeleteResourceModalProps) {
  const [typedText, setTypedText] = useState('');
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (!open) return;
    setTypedText('');
    setMotivo('');
  }, [open, target]);

  if (!target) return null;

  const meta = getEntityTokens(target);
  const cleanTyped = typedText.trim().toLowerCase();
  const isConfirmed =
    cleanTyped.length > 0 &&
    (cleanTyped === meta.primaryToken.trim().toLowerCase() ||
      cleanTyped === meta.secondaryToken.trim().toLowerCase());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;
    await onConfirmDelete(target, motivo.trim() || `Depuración de ${meta.kindLabel}`);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={`Eliminar ${meta.kindLabel}`}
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
            form="delete-resource-form"
            variant="danger"
            size="sm"
            loading={deleting}
            disabled={!isConfirmed}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar permanentemente
          </Button>
        </>
      }
    >
      <form id="delete-resource-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-900">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Vas a eliminar: {meta.displayName}</p>
            <p className="text-rose-800">
              El registro será removido de Cloud Firestore y quedará auditado bajo tu sesión.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Para confirmar, escribe <strong className="tabular-nums">{meta.primaryToken}</strong> o
            el nombre exacto *
          </label>
          <input
            type="text"
            required
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder={meta.primaryToken}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Motivo de eliminación
          </label>
          <input
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Registro duplicado / Ítem descontinuado"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
