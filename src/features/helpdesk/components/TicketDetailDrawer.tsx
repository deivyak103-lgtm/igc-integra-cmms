import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Mail,
  Pencil,
  Phone,
  Save,
  Trash2,
  User,
  Wrench
} from 'lucide-react';
import { Badge, Button, Drawer } from '../../../shared/ui';
import {
  CANONICAL_TICKET_STATUSES,
  TICKET_PRIORITY_META,
  TICKET_SLA_META,
  TICKET_STATUS_META,
  type EnrichedTicketRecord,
  type HelpdeskDirectoryStaffMember,
  type TicketStatusKey
} from '../helpdeskViewModel';
import type { EscalateTicketOptions } from '../helpdeskRepository';

export interface TicketResolutionPatch {
  statusKey: TicketStatusKey;
  tecnicoAsignadoUid: string;
  tecnicoAsignado: string;
  respuestaTecnica: string;
}

export interface TicketDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: EnrichedTicketRecord | null;
  directoryStaff: HelpdeskDirectoryStaffMember[];
  canManage: boolean;
  canConvert: boolean;
  canDelete: boolean;
  savingResolution: boolean;
  escalatingOt: boolean;
  deletingTicket: boolean;
  onEditTicket: (ticket: EnrichedTicketRecord) => void;
  onSaveResolution: (
    ticket: EnrichedTicketRecord,
    patch: TicketResolutionPatch
  ) => Promise<void>;
  onEscalateToOt: (
    ticket: EnrichedTicketRecord,
    options: EscalateTicketOptions
  ) => Promise<void>;
  onDeleteTicket: (
    ticket: EnrichedTicketRecord,
    motivo: string
  ) => Promise<void>;
}

export function TicketDetailDrawer({
  open,
  onOpenChange,
  ticket,
  directoryStaff,
  canManage,
  canConvert,
  canDelete,
  savingResolution,
  escalatingOt,
  deletingTicket,
  onEditTicket,
  onSaveResolution,
  onEscalateToOt,
  onDeleteTicket
}: TicketDetailDrawerProps) {
  const [statusKey, setStatusKey] = useState<TicketStatusKey>('ABIERTO');
  const [selectedStaffLabel, setSelectedStaffLabel] = useState('');
  const [respuestaTecnica, setRespuestaTecnica] = useState('');
  const [instruccionDespacho, setInstruccionDespacho] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [motivoBorrado, setMotivoBorrado] = useState('');

  useEffect(() => {
    if (!ticket) return;
    setStatusKey(ticket.statusKey);
    const defaultStaff =
      ticket.tecnicoAsignado && ticket.tecnicoAsignado !== 'Sin asignar'
        ? ticket.tecnicoAsignado
        : directoryStaff[0]?.displayLabel || '';
    setSelectedStaffLabel(defaultStaff);
    setRespuestaTecnica(ticket.respuestaTecnica || '');
    setInstruccionDespacho('');
    setConfirmDeleteOpen(false);
    setMotivoBorrado('');
  }, [ticket, directoryStaff]);

  if (!ticket) return null;

  const prioMeta = TICKET_PRIORITY_META[ticket.priorityKey];
  const statusMeta = TICKET_STATUS_META[ticket.statusKey];
  const slaMeta = TICKET_SLA_META[ticket.sla.slaStatus];
  const hasLinkedOt = Boolean(ticket.otFolio || ticket.otId);
  const isIncomingPublicQr =
    ticket.sourceCollection === 'tickets_qr_entrantes';

  const matchedStaffMember = directoryStaff.find(
    (s) => s.displayLabel === selectedStaffLabel || s.nombre === selectedStaffLabel
  );

  const handleResolutionSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    await onSaveResolution(ticket, {
      statusKey,
      tecnicoAsignadoUid: matchedStaffMember?.uid || '',
      tecnicoAsignado: selectedStaffLabel || 'Sin asignar',
      respuestaTecnica
    });
  };

  const handleEscalateClick = async () => {
    await onEscalateToOt(ticket, {
      tecnicoAsignadoUid: matchedStaffMember?.uid || '',
      tecnicoAsignado:
        selectedStaffLabel ||
        directoryStaff[0]?.displayLabel ||
        'Especialista de Guardia',
      instruccionDespacho
    });
  };

  const handleConfirmDelete = async () => {
    await onDeleteTicket(
      ticket,
      motivoBorrado.trim() || 'Depuración autorizada desde Mesa de Ayuda'
    );
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="font-mono font-bold text-indigo-700 tabular-nums whitespace-nowrap">
            {ticket.codigoTicket}
          </span>
          <span className="truncate">{ticket.titulo}</span>
        </span>
      }
      description={`${ticket.sedeNombre} · ${ticket.equipoCodigo} — ${ticket.equipoNombre}`}
      headerActions={
        canManage && !isIncomingPublicQr ? (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => onEditTicket(ticket)}
          >
            Editar
          </Button>
        ) : undefined
      }
      footer={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onOpenChange(false)}
        >
          Cerrar panel
        </Button>
      }
    >
      <div className="space-y-5 text-xs">
        {/* Cabecera de estado y SLA */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
              <Badge variant={prioMeta.badgeVariant}>{prioMeta.label}</Badge>
              <Badge variant={slaMeta.badgeVariant}>{slaMeta.label}</Badge>
            </div>
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {ticket.sla.timeSummaryText} · Meta {ticket.sla.targetHours} h
              </span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-600">
            <div>
              <span className="block text-slate-400">Apertura</span>
              <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                {ticket.fechaCreacionISO || '—'}
                {ticket.horaCreacion ? ` · ${ticket.horaCreacion}` : ''}
              </strong>
            </div>
            <div>
              <span className="block text-slate-400">Tiempo transcurrido</span>
              <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                {ticket.sla.elapsedHours} h ({ticket.sla.elapsedMinutes} min)
              </strong>
            </div>
            <div>
              <span className="block text-slate-400">Canal de origen</span>
              <strong className="text-slate-900">
                {isIncomingPublicQr ? 'Buzón QR Externo' : 'Mesa de Ayuda IGC'}
              </strong>
            </div>
          </div>
        </div>

        {/* Detalle del requerimiento y ubicación */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Reportante y Contacto
            </span>
            <p className="flex items-center gap-1.5 font-semibold text-slate-900">
              <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{ticket.solicitanteNombre}</span>
            </p>
            {ticket.solicitanteCargo && (
              <p className="text-slate-600">{ticket.solicitanteCargo}</p>
            )}
            {ticket.solicitanteTelefono && (
              <p className="flex items-center gap-1.5 text-slate-700 tabular-nums whitespace-nowrap">
                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{ticket.solicitanteTelefono}</span>
              </p>
            )}
            {ticket.solicitanteEmail && (
              <p className="flex items-center gap-1.5 text-slate-600 truncate">
                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{ticket.solicitanteEmail}</span>
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Sede y Activo Vinculado
            </span>
            <p className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{ticket.sedeNombre}</span>
            </p>
            <p className="text-slate-600">
              Área / Ubicación: <strong>{ticket.ubicacionFisica}</strong>
            </p>
            <p className="flex items-center gap-1.5 text-slate-800">
              <Cpu className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
              <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
                {ticket.equipoCodigo}
              </span>
              <span className="truncate">— {ticket.equipoNombre}</span>
            </p>
          </div>
        </div>

        {/* Descripción reportada + evidencia */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
            Detalle de la Solicitud / Falla Reportada
          </span>
          <p className="font-semibold text-slate-900">{ticket.titulo}</p>
          {ticket.descripcion ? (
            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
              {ticket.descripcion}
            </p>
          ) : (
            <p className="text-slate-400">
              Sin observaciones adicionales registradas por el solicitante.
            </p>
          )}

          {ticket.fotoEvidenciaUrl && (
            <div className="pt-2">
              <img
                src={ticket.fotoEvidenciaUrl}
                alt={`Evidencia ${ticket.codigoTicket}`}
                className="max-h-52 rounded-lg border border-slate-200 object-contain"
              />
            </div>
          )}
        </div>

        {/* Bloque prominente: Escalamiento a Orden de Trabajo */}
        {hasLinkedOt ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />
                <span className="font-semibold text-indigo-950">
                  Escalado a Orden de Trabajo
                </span>
              </div>
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums whitespace-nowrap">
                {ticket.otFolio || ticket.otId}
              </span>
            </div>
            <p className="text-indigo-900">
              Estado actual en Órdenes de Trabajo:{' '}
              <strong>{ticket.otStatusLabel || 'Por Hacer'}</strong> · Responsable:{' '}
              <strong>{ticket.tecnicoAsignado}</strong>
            </p>
          </div>
        ) : (
          canConvert && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    Despacho directo a Orden de Trabajo (Módulo 4)
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Genera el siguiente folio correlativo en estado Por Hacer con checklist NFPA 99 precargado.
                  </p>
                </div>
                <Badge variant="indigo">Conversión 1 clic</Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Especialista a asignar
                  </label>
                  <select
                    value={selectedStaffLabel}
                    onChange={(e) => setSelectedStaffLabel(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {directoryStaff.map((staff) => (
                      <option key={staff.uid} value={staff.displayLabel}>
                        {staff.displayLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Instrucción de despacho (opcional)
                  </label>
                  <input
                    type="text"
                    value={instruccionDespacho}
                    onChange={(e) => setInstruccionDespacho(e.target.value)}
                    placeholder="Ej: Verificar manómetro patrón y válvula de corte..."
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <Button
                variant="primary"
                size="md"
                className="w-full"
                loading={escalatingOt}
                leftIcon={<Wrench className="h-4 w-4" />}
                onClick={handleEscalateClick}
              >
                Escalar a Orden de Trabajo
              </Button>
            </div>
          )
        )}

        {/* Formulario inline de seguimiento y resolución técnica */}
        {canManage && (
          <form
            onSubmit={handleResolutionSubmit}
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Seguimiento y Resolución Técnica
              </span>
              {isIncomingPublicQr && (
                <span className="text-[11px] text-slate-500">
                  Reporte QR externo (texto original inmutable)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Estado del ticket
                </label>
                <select
                  value={statusKey}
                  onChange={(e) =>
                    setStatusKey(e.target.value as TicketStatusKey)
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {CANONICAL_TICKET_STATUSES.map((stKey) => (
                    <option key={stKey} value={stKey}>
                      {TICKET_STATUS_META[stKey].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Responsable técnico
                </label>
                <select
                  value={selectedStaffLabel}
                  onChange={(e) => setSelectedStaffLabel(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="Sin asignar">Sin asignar</option>
                  {directoryStaff.map((staff) => (
                    <option key={staff.uid} value={staff.displayLabel}>
                      {staff.displayLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!isIncomingPublicQr && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Diagnóstico / Respuesta de resolución técnica
                </label>
                <textarea
                  rows={3}
                  value={respuestaTecnica}
                  onChange={(e) => setRespuestaTecnica(e.target.value)}
                  placeholder="Documenta la acción correctiva inmediata, conformidad en sede o motivo de cierre..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                loading={savingResolution}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Guardar seguimiento
              </Button>
            </div>
          </form>
        )}

        {/* Eliminación auditada (RBAC isManagementRole) */}
        {canDelete && (
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5 space-y-2.5">
            {!confirmDeleteOpen ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    Depuración de ticket
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Elimina el registro de la bandeja y asienta traza en la bitácora forense.
                  </p>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  Eliminar
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-red-800 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Confirmar eliminación definitiva de {ticket.codigoTicket}
                  </span>
                </div>
                <input
                  type="text"
                  value={motivoBorrado}
                  onChange={(e) => setMotivoBorrado(e.target.value)}
                  placeholder="Motivo de depuración (ej. reporte duplicado o prueba en sede)..."
                  className="h-8 w-full rounded-lg border border-red-300 bg-white px-2.5 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmDeleteOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={deletingTicket}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={handleConfirmDelete}
                  >
                    Confirmar eliminación
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
