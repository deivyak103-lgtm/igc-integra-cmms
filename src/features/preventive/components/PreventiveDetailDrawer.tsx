import React from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  Cpu,
  History,
  PauseCircle,
  Pencil,
  Play,
  PlayCircle,
  Trash2,
  UserCheck,
  Wrench
} from 'lucide-react';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../../shared/ui';
import {
  formatChecklistItemSchedule,
  type EnrichedPreventivePlanRecord,
  type PreventiveChecklistScheduleMode
} from '../preventiveViewModel';

export interface PreventiveDetailDrawerProps {
  plan: EnrichedPreventivePlanRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManagePreventive: boolean;
  canTriggerOt: boolean;
  triggeringOt: boolean;
  togglingActive: boolean;
  onTriggerOt: (plan: EnrichedPreventivePlanRecord) => void;
  onOpenExecuteModal: (plan: EnrichedPreventivePlanRecord) => void;
  onOpenEditModal: (plan: EnrichedPreventivePlanRecord) => void;
  onToggleActive: (plan: EnrichedPreventivePlanRecord, nextActive: boolean) => void;
  onOpenDeleteModal: (plan: EnrichedPreventivePlanRecord) => void;
}

export function PreventiveDetailDrawer({
  plan,
  open,
  onOpenChange,
  canManagePreventive,
  canTriggerOt,
  triggeringOt,
  togglingActive,
  onTriggerOt,
  onOpenExecuteModal,
  onOpenEditModal,
  onToggleActive,
  onOpenDeleteModal
}: PreventiveDetailDrawerProps) {
  if (!plan) return null;

  const daysSummary =
    !plan.isActive || plan.urgencyStatus === 'PAUSADO'
      ? 'Plan en pausa'
      : plan.daysUntilDue === null
        ? plan.proximoHorometro > 0
          ? `Meta: ${plan.proximoHorometro} h`
          : 'Sin fecha calendario'
        : plan.daysUntilDue < 0
          ? `Vencido hace ${Math.abs(plan.daysUntilDue)} días`
          : plan.daysUntilDue === 0
            ? 'Programado para hoy'
            : `Faltan ${plan.daysUntilDue} días`;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={`${plan.codigo} · ${plan.nombre}`}
      description={`${plan.sedeNombre} · ${plan.isStandalone ? `Área: ${plan.areaNombre}` : `${plan.equipoCodigo} · ${plan.equipoNombre}`}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={plan.urgencyBadgeVariant}>{plan.urgencyLabel}</Badge>
            <Badge variant={plan.priorityBadgeVariant}>{plan.priorityLabel}</Badge>
            {plan.isStandalone ? (
              <Badge variant="sky" className="gap-1">
                <Building2 className="h-3 w-3" />
                Plan de Sede / Área
              </Badge>
            ) : (
              <Badge variant="neutral" className="gap-1 tabular-nums">
                <Cpu className="h-3 w-3" />
                {plan.equipoCodigo}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canTriggerOt && plan.isActive && (
              <Button
                variant="primary"
                size="sm"
                loading={triggeringOt}
                disabled={plan.hasActiveOpenOt}
                leftIcon={<Play className="h-3.5 w-3.5" />}
                onClick={() => onTriggerOt(plan)}
                className="whitespace-nowrap shrink-0"
              >
                {plan.hasActiveOpenOt ? `OT activa (${plan.latestOpenOtFolio})` : 'Generar OT'}
              </Button>
            )}

            {canTriggerOt && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<CalendarCheck className="h-3.5 w-3.5" />}
                onClick={() => onOpenExecuteModal(plan)}
                className="whitespace-nowrap shrink-0"
              >
                Registrar ejecución
              </Button>
            )}

            {canManagePreventive && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => onOpenEditModal(plan)}
                  className="whitespace-nowrap shrink-0"
                >
                  Editar
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  loading={togglingActive}
                  leftIcon={
                    plan.isActive ? (
                      <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                    )
                  }
                  onClick={() => onToggleActive(plan, !plan.isActive)}
                  className="whitespace-nowrap shrink-0"
                >
                  {plan.isActive ? 'Pausar' : 'Activar'}
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => onOpenDeleteModal(plan)}
                  className="whitespace-nowrap shrink-0"
                >
                  Eliminar
                </Button>
              </>
            )}
          </div>
        </div>

        {plan.hasActiveOpenOt && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Orden de Trabajo preventiva en curso ({plan.latestOpenOtFolio})
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Para evitar duplicar órdenes en el mismo ciclo, completa o cierra la OT abierta en
                el módulo de Órdenes de Trabajo antes de disparar una nueva.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[11px] font-medium text-slate-500">Frecuencia</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {plan.frequencyLabel}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[11px] font-medium text-slate-500">Última ejecución</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {plan.ultimaEjecucion || 'Sin registro'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[11px] font-medium text-slate-500">Próxima fecha</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {plan.proximaFecha || (plan.proximoHorometro > 0 ? `${plan.proximoHorometro} h` : 'S/F')}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
              {daysSummary}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[11px] font-medium text-slate-500">OTs generadas</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {plan.linkedWorkOrders.length}
            </p>
            <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
              <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
              {plan.assigneeName}
            </p>
          </div>
        </div>

        <Tabs defaultValue="checklist">
          <TabsList>
            <TabsTrigger value="checklist" count={plan.checklistCount}>
              Checklist y Procedimiento
            </TabsTrigger>
            <TabsTrigger value="ots" count={plan.linkedWorkOrders.length}>
              OTs Vinculadas
            </TabsTrigger>
            <TabsTrigger value="historial" count={plan.executionHistory.length}>
              Historial de Ejecuciones
            </TabsTrigger>
          </TabsList>

          <TabsContent value="checklist" className="space-y-4">
            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/40 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">{plan.especialidad}</span>
                <span className="text-[11px] text-slate-500">{plan.origenCriterio}</span>
              </div>
              {plan.protocoloTexto ? (
                <p className="text-slate-600 whitespace-pre-line">{plan.protocoloTexto}</p>
              ) : (
                <p className="text-slate-400 italic">Sin notas adicionales de protocolo.</p>
              )}
            </div>

            {plan.checklistTasks.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="Sin pasos de checklist detallados"
                description="Al disparar una OT preventiva se incluirá la actividad general del protocolo."
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {plan.checklistTasks.map((task, idx) => {
                  const mode: PreventiveChecklistScheduleMode = task.scheduleMode || 'PLAN';
                  const scheduleLabel = formatChecklistItemSchedule(task);
                  const badgeVariant =
                    mode === 'FECHA_FIJA'
                      ? 'sky'
                      : mode === 'FRECUENCIA'
                        ? 'indigo'
                        : 'neutral';

                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[11px] tabular-nums shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="text-slate-800 font-medium break-words">
                          {task.texto || task.descripcion}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={badgeVariant} className="tabular-nums">
                          {scheduleLabel}
                        </Badge>
                        <CheckSquare className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="ots">
            {plan.linkedWorkOrders.length === 0 ? (
              <EmptyState
                icon={<Wrench className="h-5 w-5" />}
                title="Aún no se han disparado OTs desde este plan"
                description="Usa el botón Generar OT para crear una orden preventiva con folio correlativo y tareas precargadas."
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {plan.linkedWorkOrders.map((wo) => (
                  <div
                    key={wo.id || wo.folio}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                          {wo.folio}
                        </span>
                        <Badge variant={wo.isOpen ? 'warning' : 'success'}>{wo.estado}</Badge>
                      </div>
                      <p className="mt-0.5 text-slate-800 truncate">{wo.titulo}</p>
                      <p className="text-[11px] text-slate-500">
                        Responsable: {wo.tecnicoAsignado}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {wo.fechaProgramada || 'S/F'}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        Avance: {wo.avancePct}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="historial">
            {plan.executionHistory.length === 0 ? (
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title="Sin historial de ejecuciones cerradas"
                description="Registra una ejecución completada para actualizar la bitácora y recalcular la próxima fecha."
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {plan.executionHistory.map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {entry.fecha}
                      </span>
                      <span className="text-[11px] text-slate-500">{entry.responsable}</span>
                    </div>
                    <p className="text-slate-700">{entry.observaciones}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      {entry.proximaFechaCalculada && (
                        <span className="tabular-nums whitespace-nowrap">
                          Próximo ciclo: <strong>{entry.proximaFechaCalculada}</strong>
                        </span>
                      )}
                      {entry.horometroRegistrado !== null && (
                        <span className="tabular-nums whitespace-nowrap">
                          Horómetro: <strong>{entry.horometroRegistrado} h</strong>
                        </span>
                      )}
                      {entry.otFolio && (
                        <span className="tabular-nums whitespace-nowrap">
                          OT ref: <strong>{entry.otFolio}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Drawer>
  );
}
