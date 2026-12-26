import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { Button, Modal } from '../../../shared/ui';
import type { MarkPlanExecutedInput } from '../preventiveRepository';
import {
  calculateNextDueDateISO,
  type EnrichedPreventivePlanRecord
} from '../preventiveViewModel';

export interface ExecutePlanModalProps {
  plan: EnrichedPreventivePlanRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  onConfirm: (plan: EnrichedPreventivePlanRecord, input: MarkPlanExecutedInput) => Promise<void>;
}

export function ExecutePlanModal({
  plan,
  open,
  onOpenChange,
  saving,
  onConfirm
}: ExecutePlanModalProps) {
  const [fechaEjecucion, setFechaEjecucion] = useState(hoyCaracasISO());
  const [observaciones, setObservaciones] = useState('');
  const [horometro, setHorometro] = useState('');

  useEffect(() => {
    if (!open || !plan) return;
    setFechaEjecucion(hoyCaracasISO());
    setObservaciones('');
    const currentHours = plan.currentEquipmentHours ?? plan.horometroActual;
    setHorometro(currentHours > 0 ? String(currentHours) : '');
  }, [open, plan]);

  const previewNextDue = useMemo(() => {
    if (!plan) return '';
    if (plan.frequencyUnit === 'HORAS') {
      const baseHours = Number(horometro) || plan.currentEquipmentHours || plan.horometroActual || 0;
      return `${baseHours + plan.frequencyValue} h`;
    }
    return calculateNextDueDateISO(fechaEjecucion, plan.frequencyValue, plan.frequencyUnit);
  }, [fechaEjecucion, horometro, plan]);

  if (!plan) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(plan, {
      fechaEjecucion,
      observaciones: observaciones.trim(),
      horometroRegistrado: horometro.trim() ? Number(horometro) : null
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={`Registrar Ejecución · ${plan.codigo}`}
      description={plan.nombre}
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
            form="execute-preventive-form"
            variant="primary"
            size="sm"
            loading={saving}
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            Confirmar y avanzar ciclo
          </Button>
        </>
      }
    >
      <form id="execute-preventive-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-indigo-700">Frecuencia configurada:</span>
            <strong className="tabular-nums whitespace-nowrap">{plan.frequencyLabel}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-indigo-700">Próximo ciclo calculado:</span>
            <strong className="tabular-nums whitespace-nowrap">
              {previewNextDue || 'Por horómetro'}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fecha de ejecución *
            </label>
            <input
              type="date"
              required
              value={fechaEjecucion}
              onChange={(e) => setFechaEjecucion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Horómetro actual (opcional)
            </label>
            <input
              type="number"
              min={0}
              value={horometro}
              onChange={(e) => setHorometro(e.target.value)}
              placeholder="Ej. 1500"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Observaciones técnicas del ciclo *
          </label>
          <textarea
            rows={3}
            required
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Describe parámetros medidos, insumos aplicados y conformidad operativa..."
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
