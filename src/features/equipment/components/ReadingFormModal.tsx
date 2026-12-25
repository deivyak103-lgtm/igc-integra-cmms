import React, { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { toast } from 'sonner';
import DynamicCatalogSelect from '../../../components/DynamicCatalogSelect';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { cn } from '../../../shared/lib/cn';
import { Button, Modal } from '../../../shared/ui';
import type { ReadingCreatePayload } from '../equipmentRepository';
import type {
  EnrichedEquipmentRecord,
  ReadingObservedState
} from '../equipmentViewModel';

interface DynamicCatalogSelectBridgeProps {
  catalogKey: string;
  value: string;
  onChange: (next: string) => void;
  options: string[];
  onCatalogUpdated?: (updated: unknown) => void;
  placeholder?: string;
  allowAdd?: boolean;
}

const CatalogSelect =
  DynamicCatalogSelect as unknown as React.ComponentType<DynamicCatalogSelectBridgeProps>;

export interface ReadingFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipment: EnrichedEquipmentRecord | null;
  unitOptions: string[];
  canManageCatalogs: boolean;
  onCatalogsUpdated?: (rawLists: Record<string, unknown>) => void;
  onSubmitReading: (
    equipmentId: string,
    payload: ReadingCreatePayload
  ) => Promise<void>;
}

const PARAMETER_PRESETS: Array<{ label: string; defaultUnit: string }> = [
  { label: 'Horómetro de Operación', defaultUnit: 'Horas' },
  { label: 'Presión de Trabajo', defaultUnit: 'PSI' },
  { label: 'Vacío Clínico', defaultUnit: 'inHg' },
  { label: 'Temperatura', defaultUnit: '°C' },
  { label: 'Voltaje Alimentación', defaultUnit: 'Volts' },
  { label: 'Corriente / Consumo', defaultUnit: 'Amp' },
  { label: 'Caudal / Flujo', defaultUnit: 'L/min' },
  { label: 'Otro parámetro', defaultUnit: 'Horas' }
];

const OBSERVED_STATES: Array<{
  key: ReadingObservedState;
  label: string;
  toneClass: string;
}> = [
  {
    key: 'NORMAL',
    label: 'Normal',
    toneClass: 'border-emerald-500 bg-emerald-50 text-emerald-800'
  },
  {
    key: 'ALERTA',
    label: 'Alerta preventiva',
    toneClass: 'border-amber-500 bg-amber-50 text-amber-800'
  },
  {
    key: 'CRITICO',
    label: 'Crítico / Fuera rango',
    toneClass: 'border-red-500 bg-red-50 text-red-800'
  }
];

export function ReadingFormModal({
  open,
  onOpenChange,
  equipment,
  unitOptions,
  canManageCatalogs,
  onCatalogsUpdated,
  onSubmitReading
}: ReadingFormModalProps) {
  const [fecha, setFecha] = useState(() => hoyCaracasISO());
  const [preset, setPreset] = useState(PARAMETER_PRESETS[0].label);
  const [customParam, setCustomParam] = useState('');
  const [valor, setValor] = useState('');
  const [unidad, setUnidad] = useState('Horas');
  const [estadoObservado, setEstadoObservado] =
    useState<ReadingObservedState>('NORMAL');
  const [observaciones, setObservaciones] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFecha(hoyCaracasISO());
    setPreset(PARAMETER_PRESETS[0].label);
    setCustomParam('');
    setValor('');
    setUnidad(unitOptions[0] || 'Horas');
    setEstadoObservado('NORMAL');
    setObservaciones('');
  }, [open, equipment?.id, unitOptions]);

  if (!equipment) return null;

  const handlePresetChange = (nextLabel: string) => {
    setPreset(nextLabel);
    const found = PARAMETER_PRESETS.find((p) => p.label === nextLabel);
    if (found && found.label !== 'Otro parámetro') {
      setUnidad(found.defaultUnit);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(valor);
    if (valor.trim() === '' || !Number.isFinite(numericVal)) {
      toast.error('Ingresa un valor numérico válido para la medición.');
      return;
    }

    const finalParam =
      preset === 'Otro parámetro' ? customParam.trim() : preset.trim();
    if (!finalParam) {
      toast.error('Indica el nombre del parámetro medido.');
      return;
    }

    try {
      setSaving(true);
      await onSubmitReading(equipment.id, {
        fecha,
        parametro: finalParam,
        valor: numericVal,
        unidad: unidad.trim() || 'Horas',
        estadoObservado,
        observaciones
      });
      toast.success(
        `Lectura registrada en ${equipment.codigo} (${numericVal} ${unidad}).`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No fue posible registrar la lectura operativa.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Registrar lectura operativa"
      description={`${equipment.codigo} · ${equipment.nombre} (${equipment.sedeNombre})`}
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="equipment-reading-form"
            loading={saving}
            leftIcon={<Gauge className="h-3.5 w-3.5" />}
          >
            Guardar lectura
          </Button>
        </>
      }
    >
      <form
        id="equipment-reading-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fecha medición
            </label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tipo de parámetro
            </label>
            <select
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {PARAMETER_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {preset === 'Otro parámetro' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre del parámetro personalizado <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={customParam}
              onChange={(e) => setCustomParam(e.target.value)}
              placeholder="Ej. Punto de rocío, Vibración RMS, Diferencial Pa..."
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Valor medido <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              step="any"
              required
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="Ej. 1485.5"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Unidad
            </label>
            <CatalogSelect
              catalogKey="unidadesLectura"
              value={unidad}
              onChange={setUnidad}
              options={unitOptions}
              allowAdd={canManageCatalogs}
              placeholder="Nueva unidad (ej. Bar, CFM)..."
              onCatalogUpdated={(cat) => {
                const lists = (cat as { listas?: Record<string, unknown> })
                  ?.listas;
                if (lists && onCatalogsUpdated) onCatalogsUpdated(lists);
              }}
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            Estado observado en campo
          </span>
          <div className="grid grid-cols-3 gap-2">
            {OBSERVED_STATES.map((st) => {
              const active = estadoObservado === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setEstadoObservado(st.key)}
                  className={cn(
                    'rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap',
                    active
                      ? st.toneClass
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  )}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Observaciones técnicas (opcional)
          </label>
          <textarea
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Condiciones de carga, ruido anormal, presión estable..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}
