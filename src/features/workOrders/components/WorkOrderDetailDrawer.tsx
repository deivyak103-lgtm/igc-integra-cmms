import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  Image as ImageIcon,
  Package,
  Pencil,
  Plus,
  Printer,
  Save,
  Square,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { formatUSD } from '../../../domain/finance/formatters';
import { generateEntityId } from '../../../domain/finance/treasuryMath.js';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../../shared/ui';
import type {
  AvailableKardexPart,
  ConsumePartInput,
  WorkOrderExecutionPatch
} from '../workOrdersRepository';
import {
  CANONICAL_WORK_ORDER_STATUSES,
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  type EnrichedWorkOrderRecord,
  type WorkOrderChecklistItem,
  type WorkOrderStatusKey
} from '../workOrdersViewModel';

export interface WorkOrderDetailDrawerProps {
  workOrder: EnrichedWorkOrderRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableParts: AvailableKardexPart[];
  canManageWorkOrders: boolean;
  canExecuteWorkOrders: boolean;
  canDeleteWorkOrders: boolean;
  onSaveExecution: (ot: EnrichedWorkOrderRecord, patch: WorkOrderExecutionPatch) => Promise<void>;
  onConsumePart: (ot: EnrichedWorkOrderRecord, input: ConsumePartInput) => Promise<void>;
  onOpenEdit: (ot: EnrichedWorkOrderRecord) => void;
  onOpenPrint: (ot: EnrichedWorkOrderRecord) => void;
  onOpenDelete: (ot: EnrichedWorkOrderRecord) => void;
}

export function WorkOrderDetailDrawer({
  workOrder,
  open,
  onOpenChange,
  availableParts,
  canManageWorkOrders,
  canExecuteWorkOrders,
  canDeleteWorkOrders,
  onSaveExecution,
  onConsumePart,
  onOpenEdit,
  onOpenPrint,
  onOpenDelete
}: WorkOrderDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState('ejecucion');
  const [diagnostico, setDiagnostico] = useState('');
  const [trabajoRealizado, setTrabajoRealizado] = useState('');
  const [recomendaciones, setRecomendaciones] = useState('');
  const [horasHombre, setHorasHombre] = useState('0');
  const [newTaskText, setNewTaskText] = useState('');
  const [savingExecution, setSavingExecution] = useState(false);

  const [selectedKardexId, setSelectedKardexId] = useState('');
  const [customPartName, setCustomPartName] = useState('');
  const [partQty, setPartQty] = useState('1');
  const [consumingPart, setConsumingPart] = useState(false);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open || !workOrder) return;
    setActiveTab('ejecucion');
    setDiagnostico(workOrder.diagnostico);
    setTrabajoRealizado(workOrder.trabajoRealizado);
    setRecomendaciones(workOrder.recomendaciones);
    setHorasHombre(String(workOrder.horasHombre || 0));
    setNewTaskText('');
    setSelectedKardexId('');
    setCustomPartName('');
    setPartQty('1');
    setBrokenPhotoIds(new Set());
  }, [open, workOrder?.id, workOrder?.updatedAt]);

  if (!workOrder) return null;

  const stMeta = WORK_ORDER_STATUS_META[workOrder.statusKey];
  const prioMeta = WORK_ORDER_PRIORITY_META[workOrder.priorityKey];
  const typeMeta = WORK_ORDER_TYPE_META[workOrder.typeKey];

  const handleStatusChange = async (nextStatus: WorkOrderStatusKey) => {
    if (!canExecuteWorkOrders || nextStatus === workOrder.statusKey) return;
    try {
      setSavingExecution(true);
      await onSaveExecution(workOrder, { statusKey: nextStatus });
      toast.success(`Estado actualizado a "${WORK_ORDER_STATUS_META[nextStatus].shortLabel}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error cambiando estado.');
    } finally {
      setSavingExecution(false);
    }
  };

  const handleSaveTechnicalReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecuteWorkOrders) return;
    const parsedHours = Number(horasHombre);
    try {
      setSavingExecution(true);
      await onSaveExecution(workOrder, {
        diagnostico,
        trabajoRealizado,
        recomendaciones,
        horasHombre: Number.isFinite(parsedHours) && parsedHours >= 0 ? parsedHours : 0
      });
      toast.success(`Informe técnico de ${workOrder.folio} guardado.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el avance.');
    } finally {
      setSavingExecution(false);
    }
  };

  const handleToggleChecklist = async (item: WorkOrderChecklistItem) => {
    if (!canExecuteWorkOrders) return;
    const nextList = workOrder.actividades.map((a) =>
      a.id === item.id ? { ...a, completada: !a.completada } : a
    );
    await onSaveExecution(workOrder, { actividades: nextList });
  };

  const handleAddChecklistTask = async () => {
    if (!canExecuteWorkOrders || !newTaskText.trim()) return;
    const nextList: WorkOrderChecklistItem[] = [
      ...workOrder.actividades,
      { id: generateEntityId('act'), descripcion: newTaskText.trim(), completada: false }
    ];
    setNewTaskText('');
    await onSaveExecution(workOrder, { actividades: nextList });
  };

  const handleConsumePartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecuteWorkOrders) return;
    try {
      setConsumingPart(true);
      await onConsumePart(workOrder, {
        kardexItemId: selectedKardexId || undefined,
        customNombre: selectedKardexId ? undefined : customPartName,
        cantidad: Number(partQty)
      });
      toast.success('Repuesto imputado a la orden de trabajo.');
      setSelectedKardexId('');
      setCustomPartName('');
      setPartQty('1');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al imputar repuesto.');
    } finally {
      setConsumingPart(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800 tabular-nums whitespace-nowrap">
            {workOrder.folio}
          </span>
          <span className="truncate">{workOrder.titulo}</span>
        </span>
      }
      description={
        <span className="inline-flex items-center gap-1.5 flex-wrap">
          <Badge variant={stMeta.badgeVariant}>{stMeta.shortLabel}</Badge>
          <Badge variant={prioMeta.badgeVariant}>{prioMeta.shortLabel}</Badge>
          <Badge variant={typeMeta.badgeVariant}>{typeMeta.shortLabel}</Badge>
        </span>
      }
      headerActions={
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          {canExecuteWorkOrders && (
            <select
              aria-label="Cambiar estado de la OT"
              disabled={savingExecution}
              value={workOrder.statusKey}
              onChange={(e) => void handleStatusChange(e.target.value as WorkOrderStatusKey)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {CANONICAL_WORK_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>{WORK_ORDER_STATUS_META[st].shortLabel}</option>
              ))}
            </select>
          )}
          <Button variant="secondary" size="sm" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => onOpenPrint(workOrder)}>
            Imprimir
          </Button>
          {canManageWorkOrders && (
            <Button variant="secondary" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => onOpenEdit(workOrder)}>
              Editar
            </Button>
          )}
          {canDeleteWorkOrders && (
            <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => onOpenDelete(workOrder)}>
              Eliminar
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Sede / Área</span>
            <span className="mt-1 block text-xs font-bold text-slate-900 truncate">{workOrder.sedeNombre}</span>
            <span className="text-[11px] text-slate-500 truncate block">{workOrder.areaNombre}</span>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Activo vinculado</span>
            <span className="mt-1 block font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">{workOrder.equipoCodigo}</span>
            <span className="text-[11px] text-slate-500 truncate block">{workOrder.equipoNombre}</span>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Responsable</span>
            <span className="mt-1 block text-xs font-bold text-slate-900 truncate">{workOrder.assigneeName}</span>
            <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">{workOrder.horasHombre}h · {workOrder.avancePct}%</span>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Fecha / SLA</span>
            <span className="mt-1 block text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">{workOrder.fechaProgramada || workOrder.fechaCreacion}</span>
            {workOrder.isOverdue ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 whitespace-nowrap">
                <AlertCircle className="h-3 w-3" /> Vencida ({workOrder.ageDays}d)
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">Antigüedad: {workOrder.ageDays}d</span>
            )}
          </Card>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="ejecucion">Resumen y Ejecución</TabsTrigger>
            <TabsTrigger value="kardex">Repuestos y Kardex ({workOrder.partsCount})</TabsTrigger>
            <TabsTrigger value="evidencias">Evidencias y Trazabilidad</TabsTrigger>
          </TabsList>

          <TabsContent value="ejecucion" className="pt-3 space-y-4">
            {workOrder.descripcion && (
              <Card className="p-3.5 text-xs">
                <span className="font-semibold text-slate-700 block mb-1">Descripción de la solicitud</span>
                <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{workOrder.descripcion}</p>
              </Card>
            )}

            <Card className="p-3.5 space-y-2.5">
              <span className="text-xs font-semibold text-slate-900 block">
                Checklist operativo ({workOrder.actividades.filter((a) => a.completada).length}/{workOrder.actividades.length})
              </span>
              {workOrder.actividades.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  disabled={!canExecuteWorkOrders}
                  onClick={() => void handleToggleChecklist(act)}
                  className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-left text-xs hover:bg-slate-50 disabled:cursor-default"
                >
                  {act.completada ? <CheckSquare className="h-4 w-4 shrink-0 text-emerald-600" /> : <Square className="h-4 w-4 shrink-0 text-slate-400" />}
                  <span className={act.completada ? 'line-through text-slate-500' : 'text-slate-800'}>{act.descripcion}</span>
                </button>
              ))}
              {canExecuteWorkOrders && (
                <div className="flex items-center gap-2">
                  <input type="text" value={newTaskText} onChange={(e) => setNewTaskText(e.target.value)} placeholder="Agregar actividad de protocolo..." className="h-8 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs focus:border-indigo-500 focus:outline-none" />
                  <Button variant="secondary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => void handleAddChecklistTask()}>Agregar</Button>
                </div>
              )}
            </Card>

            <form onSubmit={handleSaveTechnicalReport} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">Informe Técnico de Intervención</span>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-600">Horas hombre:</label>
                  <input type="number" min="0" step="0.5" disabled={!canExecuteWorkOrders} value={horasHombre} onChange={(e) => setHorasHombre(e.target.value)} className="h-8 w-20 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold tabular-nums text-right focus:border-indigo-500 focus:outline-none disabled:bg-slate-50" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Diagnóstico / Causa raíz</label>
                <textarea rows={2} disabled={!canExecuteWorkOrders} value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} placeholder="Hallazgos encontrados en el activo o sistema..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Trabajo ejecutado</label>
                <textarea rows={2} disabled={!canExecuteWorkOrders} value={trabajoRealizado} onChange={(e) => setTrabajoRealizado(e.target.value)} placeholder="Acciones correctivas/preventivas realizadas, ajustes y pruebas..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Recomendaciones operativas</label>
                <input type="text" disabled={!canExecuteWorkOrders} value={recomendaciones} onChange={(e) => setRecomendaciones(e.target.value)} placeholder="Observaciones de seguimiento para el cliente..." className="h-8 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50" />
              </div>
              {canExecuteWorkOrders && (
                <div className="flex justify-end pt-1">
                  <Button variant="primary" size="sm" type="submit" loading={savingExecution} leftIcon={<Save className="h-3.5 w-3.5" />}>Guardar avance técnico</Button>
                </div>
              )}
            </form>
          </TabsContent>

          <TabsContent value="kardex" className="pt-3 space-y-4">
            {canExecuteWorkOrders && (
              <form onSubmit={handleConsumePartSubmit} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <span className="text-xs font-semibold text-slate-900 block">Imputar repuesto o consumible</span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Almacén Kardex</label>
                    <select value={selectedKardexId} onChange={(e) => setSelectedKardexId(e.target.value)} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800">
                      <option value="">Otro insumo manual (fuera de stock)</option>
                      {availableParts.map((p) => (
                        <option key={p.id} value={p.id} disabled={p.stockActual <= 0}>{p.codigo} — {p.nombre} (Stock: {p.stockActual} {p.unidad})</option>
                      ))}
                    </select>
                  </div>
                  {!selectedKardexId && (
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Descripción</label>
                      <input type="text" required={!selectedKardexId} value={customPartName} onChange={(e) => setCustomPartName(e.target.value)} placeholder="Nombre repuesto" className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs" />
                    </div>
                  )}
                  <div className={selectedKardexId ? 'sm:col-span-3' : 'sm:col-span-1'}>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Cant.</label>
                    <input type="number" min="0.01" step="any" required value={partQty} onChange={(e) => setPartQty(e.target.value)} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs tabular-nums" />
                  </div>
                  <div className={selectedKardexId ? 'sm:col-span-3' : 'sm:col-span-2'}>
                    <Button variant="primary" size="sm" type="submit" loading={consumingPart} className="w-full">Imputar</Button>
                  </div>
                </div>
              </form>
            )}

            {workOrder.parts.length === 0 ? (
              <EmptyState icon={<Package className="h-5 w-5" />} title="Sin repuestos imputados a esta OT" description="Los materiales consumidos desde almacén Kardex se registran aquí con su costo referencial." />
            ) : (
              <Card className="divide-y divide-slate-100 overflow-hidden">
                {workOrder.parts.map((part) => (
                  <div key={part.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums whitespace-nowrap">{part.codigoKardex}</span>
                        <span className="font-semibold text-slate-900 truncate">{part.nombre}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">{part.fecha} · {part.cantidad} {part.unidad} × {formatUSD(part.costoUnitarioUsd)}</span>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">{formatUSD(part.costoTotalUsd)}</span>
                  </div>
                ))}
              </Card>
            )}
          </TabsContent>

          <TabsContent value="evidencias" className="pt-3 space-y-3">
            {workOrder.evidences.length === 0 ? (
              <EmptyState icon={<ImageIcon className="h-5 w-5" />} title="Sin fotografías de evidencia adjuntas" description="Las fotografías capturadas desde la App Móvil de Campo se sincronizan en este expediente." />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {workOrder.evidences.map((ev) =>
                  brokenPhotoIds.has(ev.id) ? null : (
                    <Card key={ev.id} className="overflow-hidden p-2 space-y-1">
                      <img src={ev.url} alt={`Evidencia ${workOrder.folio}`} onError={() => setBrokenPhotoIds((prev) => new Set(prev).add(ev.id))} className="h-28 w-full rounded-lg object-cover bg-slate-100" />
                      <span className="block text-[11px] text-slate-500 tabular-nums truncate">{ev.fecha}</span>
                    </Card>
                  )
                )}
              </div>
            )}
            <Card className="p-3.5 text-xs space-y-1.5 text-slate-600">
              <div className="flex flex-wrap justify-between gap-2 tabular-nums">
                <span>ID Firestore: {workOrder.id}</span>
                <span>Creada: {workOrder.fechaCreacion}</span>
              </div>
              {(workOrder.presupuestoReferencia || workOrder.planPreventivoCodigo) && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {workOrder.presupuestoReferencia && <Badge variant="indigo">Presupuesto: {workOrder.presupuestoReferencia}</Badge>}
                  {workOrder.planPreventivoCodigo && <Badge variant="sky">Plan MP: {workOrder.planPreventivoCodigo}</Badge>}
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Drawer>
  );
}
