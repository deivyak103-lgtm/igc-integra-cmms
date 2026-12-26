import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Modal } from '../../../shared/ui';
import type { EnrichedZoneRecord } from '../zonesViewModel';

export interface DeleteZoneModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zone: EnrichedZoneRecord | null;
  onConfirmDelete: (zone: EnrichedZoneRecord) => Promise<void>;
}

export function DeleteZoneModal({
  open,
  onOpenChange,
  zone,
  onConfirmDelete
}: DeleteZoneModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmText('');
    }
  }, [open, zone?.id]);

  if (!zone) return null;

  const normalizedInput = confirmText.trim().toLowerCase();
  const matchesCode =
    Boolean(zone.codigo) && normalizedInput === zone.codigo.trim().toLowerCase();
  const matchesName = normalizedInput === zone.nombre.trim().toLowerCase();
  const isConfirmed = matchesCode || matchesName;

  const hasOperationalLinks =
    zone.equipmentCount > 0 || zone.openWorkOrdersCount > 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;

    try {
      setDeleting(true);
      await onConfirmDelete(zone);
      toast.success(`Sede "${zone.nombre}" eliminada y registrada en auditoría.`);
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No fue posible eliminar la sede.';
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Eliminar cliente / sede"
      description="Esta acción elimina la sede y sus áreas internas, quedando registrada en la bitácora forense."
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
            form="delete-zone-form"
            disabled={!isConfirmed}
            loading={deleting}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Eliminar sede
          </Button>
        </>
      }
    >
      <form id="delete-zone-form" onSubmit={handleConfirm} className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-900">
              {zone.nombre}
            </span>
            <Badge variant="neutral" className="tabular-nums whitespace-nowrap">
              {zone.codigo}
            </Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-600 tabular-nums flex-wrap">
            <span className="whitespace-nowrap">
              {zone.areasCount} áreas internas
            </span>
            <span className="whitespace-nowrap">
              · {zone.equipmentCount} equipos
            </span>
            <span className="whitespace-nowrap">
              · {zone.openWorkOrdersCount} OTs abiertas
            </span>
          </div>
        </div>

        {hasOperationalLinks && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-semibold">
                Advertencia de vínculos operativos activos
              </p>
              <p className="text-amber-800 leading-relaxed">
                Esta sede registra{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {zone.equipmentCount} equipo(s)
                </strong>{' '}
                y{' '}
                <strong className="tabular-nums whitespace-nowrap">
                  {zone.openWorkOrdersCount} orden(es) de trabajo abierta(s)
                </strong>
                . Si la eliminas, dichos registros quedarán sin sede activa hasta ser reasignados.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Para confirmar, escribe el código{' '}
            <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {zone.codigo}
            </span>{' '}
            o el nombre exacto de la sede:
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={zone.codigo}
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
          />
        </div>
      </form>
    </Modal>
  );
}
