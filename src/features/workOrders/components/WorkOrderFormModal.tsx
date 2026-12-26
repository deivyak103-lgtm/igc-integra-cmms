import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { isRootZoneNode, normalizeSedeReference } from '../../../domain/cmms/cmmsCore';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { Button, Modal } from '../../../shared/ui';
import type { WorkOrderUpsertPayload } from '../workOrdersRepository';
import {
  CANONICAL_WORK_ORDER_PRIORITIES,
  CANONICAL_WORK_ORDER_STATUSES,
  CANONICAL_WORK_ORDER_TYPES,
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  normalizeDirectoryStaffList,
  type EnrichedWorkOrderRecord,
  type WorkOrderPriorityKey,
  type WorkOrderStatusKey,
  type WorkOrderTypeKey
} from '../workOrdersViewModel';

export interface WorkOrderFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderToEdit: EnrichedWorkOrderRecord | null;
  suggestedFolio: string;
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
  directoryStaff: Array<Record<string, unknown>>;
  defaultSedeId?: string | null;
  onSaveWorkOrder: (payload: WorkOrderUpsertPayload, existingRawDoc?: Record<string, unknown> | null) => Promise<void>;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none';

export function WorkOrderFormModal({
  open,
  onOpenChange,
  workOrderToEdit,
  suggestedFolio,
  zones,
  equipment,
  directoryStaff,
  defaultSedeId,
  onSaveWorkOrder
}: WorkOrderFormModalProps) {
  const rootSedes = useMemo(
    () =>
      zones
        .filter((z) => isRootZoneNode(z))
        .map((z) => ({
          id: String(z.id ?? z._firestoreId ?? ''),
          nombre: String(z.nombre ?? z.name ?? 'Sede'),
          codigo: String(z.codigo ?? z.code ?? '')
        }))
        .filter((z) => Boolean(z.id)),
    [zones]
  );

  const staffOptions = useMemo(() => normalizeDirectoryStaffList(directoryStaff), [directoryStaff]);

  const [sedeId, setSedeId] = useState('');
  const [equipoId, setEquipoId] = useState('');
  const [areaManual, setAreaManual] = useState('');
  const [typeKey, setTypeKey] = useState<WorkOrderTypeKey>('CORRECTIVO');
  const [priorityKey, setPriorityKey] = useState<WorkOrderPriorityKey>('ALTA');
  const [statusKey, setStatusKey] = useState<WorkOrderStatusKey>('POR_HACER');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [assigneeUid, setAssigneeUid] = useState('');
  const [assigneeFallbackName, setAssigneeFallbackName] = useState('');
  const [fechaProgramada, setFechaProgramada] = useState(() => hoyCaracasISO());
  const [presupuestoReferencia, setPresupuestoReferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [saving, setSaving] = useState(false);

  const equipmentForSede = useMemo(
    () =>
      equipment
        .map((eq) => {
          const ref = normalizeSedeReference(eq, zones);
          return {
            id: String(eq.id ?? eq._firestoreId ?? ''),
            codigo: String(eq.codigo ?? eq.code ?? 'S/C').toUpperCase(),
            nombre: String(eq.nombre ?? eq.name ?? 'Equipo'),
            areaNombre: String(eq.areaNombre ?? eq.ubicacion ?? 'Área general'),
            sedeId: ref.sedeId
          };
        })
        .filter((eq) => Boolean(eq.id) && (!sedeId || eq.sedeId === sedeId)),
    [equipment, sedeId, zones]
  );

  useEffect(() => {
    if (!open) return;
    if (workOrderToEdit) {
      setSedeId(workOrderToEdit.sedeId || rootSedes[0]?.id || '');
      setEquipoId(workOrderToEdit.equipoId);
      setAreaManual(workOrderToEdit.areaNombre);
      setTypeKey(workOrderToEdit.typeKey);
      setPriorityKey(workOrderToEdit.priorityKey);
      setStatusKey(workOrderToEdit.statusKey);
      setTitulo(workOrderToEdit.titulo);
      setDescripcion(workOrderToEdit.descripcion);
      setAssigneeUid(workOrderToEdit.assigneeUid);
      setAssigneeFallbackName(workOrderToEdit.assigneeName);
      setFechaProgramada(workOrderToEdit.fechaProgramada || hoyCaracasISO());
      setPresupuestoReferencia(workOrderToEdit.presupuestoReferencia);
      setNotas(workOrderToEdit.notas);
    } else {
      const preferredSede =
        defaultSedeId && defaultSedeId !== 'TODAS' && rootSedes.some((s) => s.id === defaultSedeId)
          ? defaultSedeId
          : rootSedes[0]?.id || '';
      setSedeId(preferredSede);
      setEquipoId('');
      setAreaManual('');
      setTypeKey('CORRECTIVO');
      setPriorityKey('ALTA');
      setStatusKey('POR_HACER');
      setTitulo('');
      setDescripcion('');
      setAssigneeUid(staffOptions[0]?.uid || '');
      setAssigneeFallbackName(staffOptions[0]?.nombre || '');
      setFechaProgramada(hoyCaracasISO());
      setPresupuestoReferencia('');
      setNotas('');
    }
  }, [defaultSedeId, open, rootSedes, staffOptions, workOrderToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sedeId.trim()) {
      toast.error('Selecciona la sede o cliente de la orden de trabajo.');
      return;
    }
    if (!titulo.trim()) {
      toast.error('Ingresa el título o falla reportada.');
      return;
    }

    const selectedSede = rootSedes.find((s) => s.id === sedeId);
    const selectedEq = equipmentForSede.find((eq) => eq.id === equipoId);
    const selectedStaff = staffOptions.find((st) => st.uid === assigneeUid);

    try {
      setSaving(true);
      await onSaveWorkOrder(
        {
          folio: workOrderToEdit?.folio || suggestedFolio,
          sedeId,
          sedeNombre: selectedSede?.nombre || 'Sede asignada',
          areaNombre: selectedEq ? selectedEq.areaNombre : areaManual.trim() || 'Área general',
          equipoId: selectedEq?.id || '',
          equipoCodigo: selectedEq?.codigo || 'INFRA',
          equipoNombre: selectedEq?.nombre || 'Infraestructura general de sede',
          typeKey,
          priorityKey,
          statusKey,
          titulo,
          descripcion,
          assigneeUid: selectedStaff?.uid || '',
          assigneeName: selectedStaff?.nombre || assigneeFallbackName.trim() || 'Sin asignar',
          fechaProgramada,
          presupuestoReferencia,
          notas
        },
        workOrderToEdit?.rawDoc ?? null
      );
      toast.success(workOrderToEdit ? `Orden ${workOrderToEdit.folio} actualizada.` : `Orden ${suggestedFolio} creada en el tablero.`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No fue posible guardar la orden de trabajo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={workOrderToEdit ? `Editar Orden · ${workOrderToEdit.folio}` : `Nueva Orden de Trabajo · ${suggestedFolio}`}
      description="Asigna sede, activo del parque tecnológico, prioridad operativa y responsable."
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button variant="primary" size="sm" type="submit" form="work-order-master-form" loading={saving}>Guardar OT</Button>
        </>
      }
    >
      <form id="work-order-master-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Cliente / Sede <span className="text-red-600">*</span></label>
            <select required value={sedeId} onChange={(e) => { setSedeId(e.target.value); setEquipoId(''); }} className={`${INPUT_CLASS} bg-white`}>
              <option value="">Seleccionar sede...</option>
              {rootSedes.map((s) => (
                <option key={s.id} value={s.id}>{s.codigo ? `${s.codigo} — ` : ''}{s.nombre}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-7">
            <label className="block text-xs font-medium text-slate-700 mb-1">Equipo / Activo de la sede</label>
            <select value={equipoId} onChange={(e) => setEquipoId(e.target.value)} className={`${INPUT_CLASS} bg-white`}>
              <option value="">Infraestructura general de la sede (sin equipo específico)</option>
              {equipmentForSede.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.codigo} — {eq.nombre} ({eq.areaNombre})</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de OT <span className="text-red-600">*</span></label>
            <select value={typeKey} onChange={(e) => setTypeKey(e.target.value as WorkOrderTypeKey)} className={`${INPUT_CLASS} bg-white`}>
              {CANONICAL_WORK_ORDER_TYPES.map((k) => (<option key={k} value={k}>{WORK_ORDER_TYPE_META[k].label}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prioridad <span className="text-red-600">*</span></label>
            <select value={priorityKey} onChange={(e) => setPriorityKey(e.target.value as WorkOrderPriorityKey)} className={`${INPUT_CLASS} bg-white`}>
              {CANONICAL_WORK_ORDER_PRIORITIES.map((k) => (<option key={k} value={k}>{WORK_ORDER_PRIORITY_META[k].label}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Estado inicial</label>
            <select value={statusKey} onChange={(e) => setStatusKey(e.target.value as WorkOrderStatusKey)} className={`${INPUT_CLASS} bg-white`}>
              {CANONICAL_WORK_ORDER_STATUSES.map((k) => (<option key={k} value={k}>{WORK_ORDER_STATUS_META[k].label}</option>))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Título / Falla o requerimiento <span className="text-red-600">*</span></label>
          <input type="text" required value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ej. Alarma de baja succión en planta de vacío quirúrgico" className={INPUT_CLASS} />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Descripción técnica detallada</label>
          <textarea rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Síntomas reportados, alcance del servicio o instrucciones de seguridad..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Técnico / Responsable asignado</label>
            {staffOptions.length > 0 ? (
              <select value={assigneeUid} onChange={(e) => setAssigneeUid(e.target.value)} className={`${INPUT_CLASS} bg-white`}>
                <option value="">Sin asignar</option>
                {staffOptions.map((st) => (<option key={st.uid} value={st.uid}>{st.displayLabel}</option>))}
              </select>
            ) : (
              <input type="text" value={assigneeFallbackName} onChange={(e) => setAssigneeFallbackName(e.target.value)} placeholder="Nombre del especialista" className={INPUT_CLASS} />
            )}
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha programada</label>
            <input type="date" value={fechaProgramada} onChange={(e) => setFechaProgramada(e.target.value)} className={`${INPUT_CLASS} tabular-nums`} />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Presupuesto / Referencia (opc.)</label>
            <input type="text" value={presupuestoReferencia} onChange={(e) => setPresupuestoReferencia(e.target.value)} placeholder="Ej. COT-2026-014" className={`${INPUT_CLASS} tabular-nums`} />
          </div>
        </div>

        {!equipoId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Área o ambiente de intervención</label>
              <input type="text" value={areaManual} onChange={(e) => setAreaManual(e.target.value)} placeholder="Ej. Quirófano 2, Sala de Máquinas..." className={INPUT_CLASS} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notas internas</label>
              <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Observaciones adicionales..." className={INPUT_CLASS} />
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
