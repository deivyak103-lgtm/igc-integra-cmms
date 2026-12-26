import React, { useState } from 'react';
import { CheckCircle2, Clock, QrCode, Send } from 'lucide-react';
import { toast } from 'sonner';
import CorporateLogo from '../../../components/CorporateLogo';
import { readUrlParam } from '../../../shared/hooks/useUrlState';
import { Badge, Button, Card } from '../../../shared/ui';
import {
  CANONICAL_TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type TicketPriorityKey
} from '../helpdeskViewModel';
import { submitPublicQrTicketRecord } from '../helpdeskRepository';

export interface PublicTicketFormViewProps {
  sedeQr?: string;
  sedeNombreQr?: string;
  equipoQr?: string;
  equipoIdQr?: string;
}

/**
 * Vista pública Zero-Trust para reporte anónimo por escaneo QR.
 * Garantía de privacidad: cero lecturas a colecciones internas ni exposición de PII.
 */
export function PublicTicketFormView({
  sedeQr,
  sedeNombreQr,
  equipoQr,
  equipoIdQr
}: PublicTicketFormViewProps) {
  const initialSede = sedeQr || readUrlParam('sede') || 'SEDE-QR';
  const initialEquipoCodigo = equipoQr || readUrlParam('qr') || '';
  const initialEquipoId = equipoIdQr || readUrlParam('equipoId') || '';

  const [sedeNombre, setSedeNombre] = useState(sedeNombreQr || '');
  const [ubicacionFisica, setUbicacionFisica] = useState('');
  const [priorityKey, setPriorityKey] = useState<TicketPriorityKey>('ALTA');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [solicitanteNombre, setSolicitanteNombre] = useState('');
  const [solicitanteCargo, setSolicitanteCargo] = useState('');
  const [solicitanteTelefono, setSolicitanteTelefono] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const priorityMeta = TICKET_PRIORITY_META[priorityKey];

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSubmitting(true);
    try {
      const saved = await submitPublicQrTicketRecord({
        sedeId: initialSede,
        sedeNombre: sedeNombre.trim() || 'Institución / Sede QR',
        equipoId: initialEquipoId || 'area-general',
        equipoCodigo: initialEquipoCodigo || 'QR-CAMPO',
        equipoNombre: initialEquipoCodigo
          ? `Activo ${initialEquipoCodigo}`
          : ubicacionFisica.trim() || 'Instalación Clínica',
        ubicacionFisica: ubicacionFisica.trim() || 'Área reportada por QR',
        priorityKey,
        titulo,
        descripcion,
        solicitanteNombre,
        solicitanteCargo,
        solicitanteTelefono
      });
      const code = String(saved.codigoTicket || 'TKT-QR');
      setCreatedCode(code);
      toast.success(`Reporte ${code} registrado en Mesa de Ayuda IGC INTEGRA.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el reporte de soporte.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl py-6 px-4">
      <Card className="p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <CorporateLogo maxHeight="40px" maxWidth="135px" />
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 block">
                Mesa de Ayuda QR 24/7
              </span>
              <h1 className="text-base font-bold text-slate-900">
                Reporte Rápido de Falla o Soporte Técnico
              </h1>
            </div>
          </div>
          <Badge variant="indigo">
            <QrCode className="h-3.5 w-3.5" />
            <span>NFPA 99</span>
          </Badge>
        </div>

        {createdCode ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Solicitud recibida correctamente
            </h2>
            <p className="text-xs text-slate-600">
              Folio asignado para seguimiento técnico:
            </p>
            <div className="inline-block rounded-lg bg-slate-900 px-3.5 py-1.5 font-mono text-sm font-bold text-white tabular-nums whitespace-nowrap">
              {createdCode}
            </div>
            <p className="text-xs text-slate-600 tabular-nums">
              Meta máxima de respuesta SLA: {priorityMeta.targetHours} horas
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreatedCode(null);
                setTitulo('');
                setDescripcion('');
              }}
            >
              Registrar otra solicitud
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {(initialEquipoCodigo || initialSede !== 'SEDE-QR') && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-600">Identificador QR detectado:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {initialEquipoCodigo || initialSede}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Institución / Sede *
                </label>
                <input
                  type="text"
                  required
                  value={sedeNombre}
                  onChange={(e) => setSedeNombre(e.target.value)}
                  placeholder="Nombre de la clínica o sede..."
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Piso / Área / Servicio *
                </label>
                <input
                  type="text"
                  required
                  value={ubicacionFisica}
                  onChange={(e) => setUbicacionFisica(e.target.value)}
                  placeholder="Ej: Quirófano 1, UCI, Sala de Máquinas..."
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-700">
                  Nivel de urgencia SLA *
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                  <Clock className="h-3 w-3" />
                  Meta: {priorityMeta.targetHours} h
                </span>
              </div>
              <select
                value={priorityKey}
                onChange={(e) =>
                  setPriorityKey(e.target.value as TicketPriorityKey)
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              >
                {CANONICAL_TICKET_PRIORITIES.map((key) => (
                  <option key={key} value={key}>
                    {TICKET_PRIORITY_META[key].label} ({TICKET_PRIORITY_META[key].targetHours} h)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Falla o requerimiento observado *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej: Alarma en toma de vacío / Climatización fuera de rango..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Detalles adicionales
              </label>
              <textarea
                rows={2}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Observaciones útiles para el especialista de guardia..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Tu nombre *
                </label>
                <input
                  type="text"
                  required
                  value={solicitanteNombre}
                  onChange={(e) => setSolicitanteNombre(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Cargo / Unidad
                </label>
                <input
                  type="text"
                  value={solicitanteCargo}
                  onChange={(e) => setSolicitanteCargo(e.target.value)}
                  placeholder="Ej: Enfermería"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Teléfono / Ext.
                </label>
                <input
                  type="text"
                  value={solicitanteTelefono}
                  onChange={(e) => setSolicitanteTelefono(e.target.value)}
                  placeholder="Ext. o móvil"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 tabular-nums"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              loading={submitting}
              leftIcon={<Send className="h-4 w-4" />}
            >
              Enviar reporte a Ingeniería IGC INTEGRA
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
