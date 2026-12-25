import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Cpu,
  Plus,
  Trash2
} from 'lucide-react';
import {
  extractAreasFromZone,
  isRootZoneNode,
  normalizeSedeReference
} from '../../../domain/cmms/cmmsCore';
import { generateEntityId, hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { cn } from '../../../shared/lib/cn';
import { Button, Modal } from '../../../shared/ui';
import type { SavePreventivePlanInput } from '../preventiveRepository';
import {
  buildPreventiveZonesMap,
  calculateNextDueDateISO,
  CANONICAL_FREQUENCY_UNITS,
  CANONICAL_PREVENTIVE_PRIORITIES,
  DEFAULT_PREVENTIVE_SPECIALTIES,
  generateNextPreventivePlanCode,
  PREVENTIVE_FREQUENCY_META,
  PREVENTIVE_PRIORITY_META,
  type EnrichedPreventivePlanRecord,
  type PreventiveChecklistItem,
  type PreventiveDirectoryStaffMember,
  type PreventiveFrequencyUnit,
  type PreventivePriorityKey,
  type RawPreventivePlanDocument,
  type RawZoneDocument
} from '../preventiveViewModel';

export interface PreventiveFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingPlan: EnrichedPreventivePlanRecord | null;
  allPlans: RawPreventivePlanDocument[];
  zones: RawZoneDocument[];
  equipment: Array<Record<string, unknown>>;
  directoryStaff: PreventiveDirectoryStaffMember[];
  specialties: string[];
  activeSedeId?: string | null;
  saving: boolean;
  onSubmit: (
    input: SavePreventivePlanInput,
    existingRawDoc?: RawPreventivePlanDocument | null
  ) => Promise<void>;
}

interface NormalizedZoneOption {
  id: string;
  label: string;
  areas: Array<{ id: string; nombre: string }>;
}

interface NormalizedEquipmentOption {
  id: string;
  codigo: string;
  nombre: string;
  sedeId: string;
  areaNombre: string;
}

export function PreventiveFormModal({
  open,
  onOpenChange,
  editingPlan,
  allPlans,
  zones,
  equipment,
  directoryStaff,
  specialties,
  activeSedeId,
  saving,
  onSubmit
}: PreventiveFormModalProps) {
  const zonesLookup = useMemo(() => buildPreventiveZonesMap(zones), [zones]);

  const zoneOptions = useMemo<NormalizedZoneOption[]>(() => {
    const out: NormalizedZoneOption[] = [];
    for (const z of zones) {
      if (!z || typeof z !== 'object') continue;
      if (!isRootZoneNode(z)) continue;
      const id = String(z.id || z._firestoreId || '').trim();
      if (!id) continue;
      const ref = normalizeSedeReference({ sedeId: id }, zonesLookup);
      const extracted = extractAreasFromZone(z, zones);
      const areas = extracted.map((a) => ({
        id: a.id,
        nombre: a.nombre
      }));
      out.push({
        id,
        label: ref.sedeNombre || id,
        areas
      });
    }
    return out;
  }, [zones, zonesLookup]);

  const equipmentOptions = useMemo<NormalizedEquipmentOption[]>(() => {
    const out: NormalizedEquipmentOption[] = [];
    for (const eq of equipment) {
      if (!eq || typeof eq !== 'object') continue;
      const id = String(eq.id || eq._firestoreId || '').trim();
      if (!id) continue;
      const ref = normalizeSedeReference(eq, zonesLookup);
      const codigo = String(eq.codigo || eq.tag || eq.codigoInterno || 'S/TAG').trim();
      const nombre = String(eq.nombre || eq.equipo || 'Activo').trim();
      const areaNombre = String(eq.areaNombre || eq.ubicacion || eq.servicio || '').trim();
      out.push({
        id,
        codigo,
        nombre,
        sedeId: ref.sedeId ?? '',
        areaNombre
      });
    }
    return out;
  }, [equipment, zonesLookup]);

  const [isStandalone, setIsStandalone] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [especialidad, setEspecialidad] = useState<string>(DEFAULT_PREVENTIVE_SPECIALTIES[0]);
  const [priorityKey, setPriorityKey] = useState<PreventivePriorityKey>('ALTA');
  const [sedeId, setSedeId] = useState('');
  const [equipoId, setEquipoId] = useState('');
  const [areaNombre, setAreaNombre] = useState('');
  const [frequencyValue, setFrequencyValue] = useState<number>(3);
  const [frequencyUnit, setFrequencyUnit] = useState<PreventiveFrequencyUnit>('MESES');
  const [ultimaEjecucion, setUltimaEjecucion] = useState(hoyCaracasISO());
  const [proximaFecha, setProximaFecha] = useState('');
  const [proximaFechaManual, setProximaFechaManual] = useState(false);
  const [horometroActual, setHorometroActual] = useState<string>('0');
  const [proximoHorometro, setProximoHorometro] = useState<string>('250');
  const [assigneeUid, setAssigneeUid] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [descripcion, setDescripcion] = useState('');
  const [checklistTasks, setChecklistTasks] = useState<PreventiveChecklistItem[]>([]);
  const [newTaskDraft, setNewTaskDraft] = useState('');

  useEffect(() => {
    if (!open) return;

    if (editingPlan) {
      setIsStandalone(editingPlan.isStandalone);
      setCodigo(editingPlan.codigo);
      setNombre(editingPlan.nombre);
      setEspecialidad(editingPlan.especialidad);
      setPriorityKey(editingPlan.priorityKey);
      setSedeId(editingPlan.sedeId || zoneOptions[0]?.id || '');
      setEquipoId(editingPlan.equipoId || '');
      setAreaNombre(editingPlan.areaNombre || '');
      setFrequencyValue(editingPlan.frequencyValue);
      setFrequencyUnit(editingPlan.frequencyUnit);
      setUltimaEjecucion(editingPlan.ultimaEjecucion || hoyCaracasISO());
      setProximaFecha(editingPlan.proximaFecha || '');
      setProximaFechaManual(Boolean(editingPlan.proximaFecha));
      setHorometroActual(String(editingPlan.horometroActual || 0));
      setProximoHorometro(
        String(editingPlan.proximoHorometro || editingPlan.horometroActual + editingPlan.frequencyValue)
      );
      setAssigneeUid(editingPlan.assigneeUid || '');
      setIsActive(editingPlan.isActive);
      setDescripcion(editingPlan.protocoloTexto || editingPlan.descripcion || '');
      setChecklistTasks(
        editingPlan.checklistTasks.map((t) => ({ ...t }))
      );
      setNewTaskDraft('');
      return;
    }

    const defaultSede =
      activeSedeId && activeSedeId !== 'TODAS'
        ? activeSedeId
        : zoneOptions[0]?.id || '';
    const today = hoyCaracasISO();
    const initialEqs = equipmentOptions.filter(
      (eq) => !defaultSede || !eq.sedeId || eq.sedeId === defaultSede
    );
    const firstEq = initialEqs[0];

    setIsStandalone(initialEqs.length === 0);
    setCodigo(generateNextPreventivePlanCode(allPlans));
    setNombre('');
    setEspecialidad(specialties[0] || DEFAULT_PREVENTIVE_SPECIALTIES[0]);
    setPriorityKey('ALTA');
    setSedeId(defaultSede);
    setEquipoId(firstEq?.id || '');
    setAreaNombre(firstEq?.areaNombre || '');
    setFrequencyValue(3);
    setFrequencyUnit('MESES');
    setUltimaEjecucion(today);
    setProximaFecha(calculateNextDueDateISO(today, 3, 'MESES'));
    setProximaFechaManual(false);
    setHorometroActual('0');
    setProximoHorometro('250');
    setAssigneeUid('');
    setIsActive(true);
    setDescripcion('');
    setChecklistTasks([]);
    setNewTaskDraft('');
  }, [activeSedeId, allPlans, editingPlan, equipmentOptions, open, specialties, zoneOptions]);

  const computedPreviewDueDate = useMemo(
    () => calculateNextDueDateISO(ultimaEjecucion, frequencyValue, frequencyUnit),
    [ultimaEjecucion, frequencyValue, frequencyUnit]
  );

  useEffect(() => {
    if (!open || proximaFechaManual) return;
    setProximaFecha(computedPreviewDueDate);
  }, [computedPreviewDueDate, open, proximaFechaManual]);

  const selectedZone = useMemo(
    () => zoneOptions.find((z) => z.id === sedeId),
    [sedeId, zoneOptions]
  );

  const filteredEquipment = useMemo(() => {
    if (!sedeId) return equipmentOptions;
    return equipmentOptions.filter((eq) => !eq.sedeId || eq.sedeId === sedeId);
  }, [equipmentOptions, sedeId]);

  const handleSelectSede = (nextSedeId: string) => {
    setSedeId(nextSedeId);
    if (!isStandalone) {
      const candidates = equipmentOptions.filter(
        (eq) => !nextSedeId || !eq.sedeId || eq.sedeId === nextSedeId
      );
      const keepCurrent = candidates.some((c) => c.id === equipoId);
      if (!keepCurrent) {
        setEquipoId(candidates[0]?.id || '');
        setAreaNombre(candidates[0]?.areaNombre || '');
      }
    }
  };

  const handleSelectEquipo = (nextEqId: string) => {
    setEquipoId(nextEqId);
    const eq = equipmentOptions.find((item) => item.id === nextEqId);
    if (eq?.areaNombre) {
      setAreaNombre(eq.areaNombre);
    }
  };

  const handleAddChecklistTask = () => {
    const clean = newTaskDraft.trim();
    if (!clean) return;
    setChecklistTasks((prev) => [
      ...prev,
      { id: generateEntityId('chk'), descripcion: clean, obligatoria: true }
    ]);
    setNewTaskDraft('');
  };

  const handleMoveTask = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= checklistTasks.length) return;
    setChecklistTasks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRemoveTask = (taskId: string) => {
    setChecklistTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedEq = equipmentOptions.find((eq) => eq.id === equipoId);
    const selectedStaff = directoryStaff.find((m) => m.uid === assigneeUid);
    const matchedArea = selectedZone?.areas.find(
      (a) => a.nombre.toLowerCase() === areaNombre.trim().toLowerCase()
    );

    const finalTasks = [...checklistTasks];
    if (newTaskDraft.trim()) {
      finalTasks.push({
        id: generateEntityId('chk'),
        descripcion: newTaskDraft.trim(),
        obligatoria: true
      });
    }

    await onSubmit(
      {
        id: editingPlan?.id,
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        especialidad,
        priorityKey,
        isStandalone,
        sedeId,
        sedeNombre: selectedZone?.label || editingPlan?.sedeNombre || '',
        areaId: matchedArea?.id || '',
        areaNombre:
          areaNombre.trim() || selectedEq?.areaNombre || 'Área general',
        equipoId: isStandalone ? '' : equipoId,
        equipoCodigo: isStandalone ? '' : selectedEq?.codigo || '',
        equipoNombre: isStandalone ? '' : selectedEq?.nombre || '',
        frequencyValue: Math.max(1, Math.trunc(Number(frequencyValue) || 1)),
        frequencyUnit,
        ultimaEjecucion,
        proximaFecha: frequencyUnit === 'HORAS' ? '' : proximaFecha,
        horometroActual: Number(horometroActual) || 0,
        proximoHorometro: Number(proximoHorometro) || 0,
        assigneeUid: selectedStaff?.uid || '',
        assigneeName: selectedStaff?.nombre || 'Sin asignar',
        isActive,
        checklistTasks: finalTasks
      },
      editingPlan?.rawDoc || null
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={editingPlan ? `Editar Plan · ${editingPlan.codigo}` : 'Nuevo Plan Preventivo Maestro'}
      description="Configura alcance (activo o sede/área), frecuencia determinista y checklist de actividades"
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
            form="preventive-plan-form"
            variant="primary"
            size="sm"
            loading={saving}
          >
            {editingPlan ? 'Guardar cambios' : 'Crear plan preventivo'}
          </Button>
        </>
      }
    >
      <form id="preventive-plan-form" onSubmit={handleFormSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="inline-flex items-center rounded-lg bg-white p-0.5 border border-slate-200">
            <button
              type="button"
              onClick={() => setIsStandalone(false)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                !isStandalone
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Cpu className="h-3.5 w-3.5" />
              Vinculado a Equipo
            </button>
            <button
              type="button"
              onClick={() => setIsStandalone(true)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                isStandalone
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Building2 className="h-3.5 w-3.5" />
              Plan Independiente de Sede / Área
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{isActive ? 'Plan Activo' : 'Plan en Pausa'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Código MP</label>
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="MP-IGC-001"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-9">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Título del Plan Preventivo *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Mantenimiento Trimestral Chiller Centrifugo / Ronda Gases NFPA 99"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sede / Cliente *</label>
            <select
              required
              value={sedeId}
              onChange={(e) => handleSelectSede(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Selecciona una sede...</option>
              {zoneOptions.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>

          {!isStandalone ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Equipo Vinculado *
              </label>
              <select
                required
                value={equipoId}
                onChange={(e) => handleSelectEquipo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Selecciona un activo de la sede...</option>
                {filteredEquipment.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.codigo} · {eq.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Área / Ubicación Técnica
              </label>
              <input
                type="text"
                list="preventive-zone-areas-datalist"
                value={areaNombre}
                onChange={(e) => setAreaNombre(e.target.value)}
                placeholder="Ej. Quirófanos, Sala de Máquinas, UCI..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <datalist id="preventive-zone-areas-datalist">
                {(selectedZone?.areas || []).map((a) => (
                  <option key={a.id} value={a.nombre} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Especialidad</label>
            <select
              value={especialidad}
              onChange={(e) => setEspecialidad(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {specialties.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prioridad</label>
            <select
              value={priorityKey}
              onChange={(e) => setPriorityKey(e.target.value as PreventivePriorityKey)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {CANONICAL_PREVENTIVE_PRIORITIES.map((pk) => (
                <option key={pk} value={pk}>
                  {PREVENTIVE_PRIORITY_META[pk].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Técnico Responsable
            </label>
            <select
              value={assigneeUid}
              onChange={(e) => setAssigneeUid(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Sin asignar (Cola general MP)</option>
              {directoryStaff.map((member) => (
                <option key={member.uid} value={member.uid}>
                  {member.nombre} ({member.cargo})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Cada *</label>
            <input
              type="number"
              min={1}
              required
              value={frequencyValue}
              onChange={(e) => {
                setFrequencyValue(Math.max(1, Number(e.target.value) || 1));
                setProximaFechaManual(false);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Unidad</label>
            <select
              value={frequencyUnit}
              onChange={(e) => {
                setFrequencyUnit(e.target.value as PreventiveFrequencyUnit);
                setProximaFechaManual(false);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {CANONICAL_FREQUENCY_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {PREVENTIVE_FREQUENCY_META[unit].label}
                </option>
              ))}
            </select>
          </div>

          {frequencyUnit !== 'HORAS' ? (
            <>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fecha base / Última
                </label>
                <input
                  type="date"
                  value={ultimaEjecucion}
                  onChange={(e) => {
                    setUltimaEjecucion(e.target.value);
                    setProximaFechaManual(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Próxima fecha estimada
                </label>
                <input
                  type="date"
                  value={proximaFecha}
                  onChange={(e) => {
                    setProximaFecha(e.target.value);
                    setProximaFechaManual(true);
                  }}
                  className="w-full rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </>
          ) : (
            <>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Horómetro actual (h)
                </label>
                <input
                  type="number"
                  min={0}
                  value={horometroActual}
                  onChange={(e) => setHorometroActual(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Meta disparo (h)
                </label>
                <input
                  type="number"
                  min={1}
                  value={proximoHorometro}
                  onChange={(e) => setProximoHorometro(e.target.value)}
                  className="w-full rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Procedimiento / Notas Técnicas de Seguridad
          </label>
          <textarea
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Instrucciones LOTO, EPP requerido, parámetros de aceptación..."
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-800">
              Checklist de Actividades ({checklistTasks.length})
            </label>
            <span className="text-[11px] text-slate-500">
              Se precargarán automáticamente al generar la OT
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newTaskDraft}
              onChange={(e) => setNewTaskDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddChecklistTask();
                }
              }}
              placeholder="Escribe una actividad de verificación y presiona Agregar..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddChecklistTask}
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar tarea
            </Button>
          </div>

          {checklistTasks.length > 0 && (
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {checklistTasks.map((task, idx) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="text-slate-800 truncate">{task.descripcion}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveTask(idx, -1)}
                      aria-label="Subir tarea"
                      className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === checklistTasks.length - 1}
                      onClick={() => handleMoveTask(idx, 1)}
                      aria-label="Bajar tarea"
                      className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveTask(task.id)}
                      aria-label="Eliminar tarea"
                      className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
