import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Clock, Save, X } from 'lucide-react';
import { normalizeSedeReference } from '../../../domain/cmms/cmmsCore';
import { Badge, Button, Modal } from '../../../shared/ui';
import {
  CANONICAL_TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type EnrichedTicketRecord,
  type HelpdeskSedeOption,
  type TicketPriorityKey
} from '../helpdeskViewModel';
import type { SaveTicketInput } from '../helpdeskRepository';

export interface TicketFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTicket: EnrichedTicketRecord | null;
  activeSedeId: string;
  sedeOptions: HelpdeskSedeOption[];
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
  saving: boolean;
  onSubmitTicket: (input: SaveTicketInput) => Promise<void>;
}

export function TicketFormModal({
  open,
  onOpenChange,
  editingTicket,
  activeSedeId,
  sedeOptions,
  zones,
  equipment,
  saving,
  onSubmitTicket
}: TicketFormModalProps) {
  const [sedeId, setSedeId] = useState('');
  const [equipoId, setEquipoId] = useState('area-general');
  const [areaNombre, setAreaNombre] = useState('');
  const [priorityKey, setPriorityKey] = useState<TicketPriorityKey>('ALTA');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [solicitanteNombre, setSolicitanteNombre] = useState('');
  const [solicitanteCargo, setSolicitanteCargo] = useState(
    'Jefe de Servicio Clínico / Ingeniería'
  );
  const [solicitanteTelefono, setSolicitanteTelefono] = useState('');
  const [solicitanteEmail, setSolicitanteEmail] = useState('');
  const [fotoEvidenciaUrl, setFotoEvidenciaUrl] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');

    if (editingTicket) {
      setSedeId(editingTicket.sedeId || sedeOptions[0]?.id || '');
      setEquipoId(editingTicket.equipoId || 'area-general');
      setAreaNombre(editingTicket.ubicacionFisica || editingTicket.areaNombre || '');
      setPriorityKey(editingTicket.priorityKey);
      setTitulo(editingTicket.titulo);
      setDescripcion(editingTicket.descripcion);
      setSolicitanteNombre(editingTicket.solicitanteNombre);
      setSolicitanteCargo(editingTicket.solicitanteCargo);
      setSolicitanteTelefono(editingTicket.solicitanteTelefono);
      setSolicitanteEmail(editingTicket.solicitanteEmail);
      setFotoEvidenciaUrl(editingTicket.fotoEvidenciaUrl);
      return;
    }

    const defaultSede =
      activeSedeId && activeSedeId.toUpperCase() !== 'TODAS'
        ? activeSedeId
        : sedeOptions[0]?.id || '';

    setSedeId(defaultSede);
    setEquipoId('area-general');
    setAreaNombre('');
    setPriorityKey('ALTA');
    setTitulo('');
    setDescripcion('');
    setSolicitanteNombre('');
    setSolicitanteCargo('Jefe de Servicio Clínico / Ingeniería');
    setSolicitanteTelefono('');
    setSolicitanteEmail('');
    setFotoEvidenciaUrl('');
  }, [open, editingTicket, activeSedeId, sedeOptions]);

  const selectedSede = useMemo(
    () => sedeOptions.find((s) => s.id === sedeId) || null,
    [sedeOptions, sedeId]
  );

  const equipmentForSede = useMemo(() => {
    if (!sedeId) return [];
    return equipment.filter((eq) => {
      const ref = normalizeSedeReference(eq, zones);
      return !ref.sedeId || ref.sedeId === sedeId;
    });
  }, [equipment, zones, sedeId]);

  const selectedEquipment = useMemo(() => {
    if (!equipoId || equipoId === 'area-general') return null;
    return (
      equipmentForSede.find(
        (eq) => String(eq.id ?? eq._firestoreId ?? '') === equipoId
      ) || null
    );
  }, [equipmentForSede, equipoId]);

  const priorityMeta = TICKET_PRIORITY_META[priorityKey];

  const handlePhotoUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (loadEv) => {
      const dataSrc = String(loadEv.target?.result || '');
      if (!dataSrc) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 640;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setFotoEvidenciaUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = dataSrc;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError('');

    if (!sedeId) {
      setFormError('Selecciona la sede o institución del ticket.');
      return;
    }
    if (titulo.trim().length < 2) {
      setFormError('Ingresa el asunto o falla observada.');
      return;
    }
    if (solicitanteNombre.trim().length < 2) {
      setFormError('Ingresa el nombre del solicitante.');
      return;
    }

    const eqCodigo = selectedEquipment
      ? String(selectedEquipment.codigo ?? selectedEquipment.code ?? 'ACTIVO')
      : 'INFRA';
    const eqNombre = selectedEquipment
      ? String(selectedEquipment.nombre ?? selectedEquipment.name ?? 'Activo')
      : areaNombre.trim() || 'Área / Instalación general';
    const resolvedUbicacion =
      areaNombre.trim() ||
      (selectedEquipment
        ? String(selectedEquipment.ubicacion ?? selectedEquipment.areaNombre ?? '')
        : '') ||
      selectedSede?.nombre ||
      'Área general';

    try {
      await onSubmitTicket({
        id: editingTicket?.id,
        codigoTicket: editingTicket?.codigoTicket,
        sedeId,
        sedeNombre: selectedSede?.nombre || '',
        sedeCodigo: selectedSede?.codigo || 'CLI',
        areaNombre: resolvedUbicacion,
        ubicacionFisica: resolvedUbicacion,
        equipoId: selectedEquipment ? equipoId : 'area-general',
        equipoCodigo: eqCodigo,
        equipoNombre: eqNombre,
        priorityKey,
        statusKey: editingTicket?.statusKey ?? 'ABIERTO',
        titulo: titulo.trim(),
        descripcion: descripcion.trim(),
        solicitanteNombre: solicitanteNombre.trim(),
        solicitanteCargo: solicitanteCargo.trim(),
        solicitanteTelefono: solicitanteTelefono.trim(),
        solicitanteEmail: solicitanteEmail.trim(),
        fotoEvidenciaUrl
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo guardar el ticket.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        editingTicket
          ? `Editar ticket · ${editingTicket.codigoTicket}`
          : 'Nuevo ticket de soporte SLA'
      }
      description="Registra requerimientos técnicos hospitalarios o industriales con tiempo objetivo de respuesta NFPA 99."
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={handleSubmit}
          >
            {editingTicket ? 'Guardar cambios' : 'Registrar ticket'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Sede / Institución *
            </label>
            <select
              value={sedeId}
              onChange={(e) => {
                setSedeId(e.target.value);
                setEquipoId('area-general');
              }}
              required
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">Selecciona una sede...</option>
              {sedeOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Equipo vinculado (o Área general)
            </label>
            <select
              value={equipoId}
              onChange={(e) => {
                const nextEqId = e.target.value;
                setEquipoId(nextEqId);
                const found = equipmentForSede.find(
                  (eq) => String(eq.id ?? eq._firestoreId ?? '') === nextEqId
                );
                if (found && !areaNombre) {
                  setAreaNombre(
                    String(found.ubicacion ?? found.areaNombre ?? '')
                  );
                }
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="area-general">
                Infraestructura / Área general de la sede
              </option>
              {equipmentForSede.map((eq) => {
                const id = String(eq.id ?? eq._firestoreId ?? '');
                const code = String(eq.codigo ?? eq.code ?? 'EQ');
                const name = String(eq.nombre ?? eq.name ?? 'Equipo');
                return (
                  <option key={id} value={id}>
                    {code} — {name}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Área / Piso / Ubicación específica
            </label>
            <input
              type="text"
              list="helpdesk-sede-areas-list"
              value={areaNombre}
              onChange={(e) => setAreaNombre(e.target.value)}
              placeholder="Ej: Quirófano 2, UCI Adultos, Sala Chillers..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <datalist id="helpdesk-sede-areas-list">
              {(selectedSede?.areas || []).map((a) => (
                <option key={a.id} value={a.nombre} />
              ))}
            </datalist>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-semibold text-slate-700">
                Prioridad y Nivel SLA *
              </label>
              <Badge variant={priorityMeta.badgeVariant}>
                <Clock className="h-3 w-3" />
                <span className="tabular-nums whitespace-nowrap">
                  Objetivo SLA: {priorityMeta.targetHours} h
                </span>
              </Badge>
            </div>
            <select
              value={priorityKey}
              onChange={(e) =>
                setPriorityKey(e.target.value as TicketPriorityKey)
              }
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {CANONICAL_TICKET_PRIORITIES.map((pKey) => {
                const meta = TICKET_PRIORITY_META[pKey];
                return (
                  <option key={pKey} value={pKey}>
                    {meta.label} (Máx. {meta.targetHours} h)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Asunto o Falla Reportada *
          </label>
          <input
            type="text"
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ej: Alarma de caída de presión en banco primario de oxígeno..."
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Descripción técnica / Síntomas observados
          </label>
          <textarea
            rows={3}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Indica lecturas en manómetro/pantalla, código de error o condiciones operativas..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Datos del Solicitante en Sede
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Nombre y Apellido *
              </label>
              <input
                type="text"
                required
                value={solicitanteNombre}
                onChange={(e) => setSolicitanteNombre(e.target.value)}
                placeholder="Ej: Dra. Mariana Gómez / Ing. Carlos Ruiz"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Cargo / Servicio Clínico
              </label>
              <input
                type="text"
                value={solicitanteCargo}
                onChange={(e) => setSolicitanteCargo(e.target.value)}
                placeholder="Ej: Coordinación Quirófano / Mantenimiento"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Teléfono / Extensión
              </label>
              <input
                type="text"
                value={solicitanteTelefono}
                onChange={(e) => setSolicitanteTelefono(e.target.value)}
                placeholder="Ej: 0414-0000000 / Ext. 204"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Correo electrónico (opcional)
              </label>
              <input
                type="email"
                value={solicitanteEmail}
                onChange={(e) => setSolicitanteEmail(e.target.value)}
                placeholder="servicio@institucion.com"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors">
            <Camera className="h-4 w-4 text-indigo-600" />
            <span>Adjuntar fotografía de evidencia (opcional)</span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>

          {fotoEvidenciaUrl && (
            <div className="flex items-center gap-2">
              <img
                src={fotoEvidenciaUrl}
                alt="Evidencia adjunta"
                className="h-11 w-16 rounded border border-slate-200 object-cover"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFotoEvidenciaUrl('')}
                leftIcon={<X className="h-3.5 w-3.5" />}
              >
                Quitar
              </Button>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
