import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Factory,
  Hospital,
  Microscope,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CANONICAL_FACILITY_TYPES,
  CANONICAL_NFPA99_KEYS,
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  buildSuggestedAreasForFacility,
  generateCmmsId,
  type CmmsAreaRecord,
  type FacilityTypeKey,
  type Nfpa99CategoryKey
} from '../../../domain/cmms/cmmsCore';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Modal } from '../../../shared/ui';
import type { ZoneUpsertInput } from '../zonesRepository';
import type { EnrichedZoneRecord } from '../zonesViewModel';

export interface ZoneFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zoneToEdit: EnrichedZoneRecord | null;
  onSaveZone: (existingZone: EnrichedZoneRecord | null, input: ZoneUpsertInput) => Promise<void>;
}

const FACILITY_ICONS: Record<FacilityTypeKey, React.ReactNode> = {
  HOSPITAL_CLINICA: <Hospital className="h-4 w-4" />,
  LABORATORIO_DIAGNOSTICO: <Microscope className="h-4 w-4" />,
  INDUSTRIA_PLANTA: <Factory className="h-4 w-4" />,
  COMERCIO_CORPORATIVO: <Building2 className="h-4 w-4" />
};

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none';

export function ZoneFormModal({ open, onOpenChange, zoneToEdit, onSaveZone }: ZoneFormModalProps) {
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [clienteRazonSocial, setClienteRazonSocial] = useState('');
  const [rifCliente, setRifCliente] = useState('');
  const [facilityType, setFacilityType] = useState<FacilityTypeKey>('HOSPITAL_CLINICA');
  const [ciudadEstado, setCiudadEstado] = useState('');
  const [direccionFiscal, setDireccionFiscal] = useState('');
  const [atencionContacto, setAtencionContacto] = useState('');
  const [cargoContacto, setCargoContacto] = useState('');
  const [telefonoCliente, setTelefonoCliente] = useState('');
  const [emailCliente, setEmailCliente] = useState('');
  const [centroCostos, setCentroCostos] = useState('');
  const [planAsignado, setPlanAsignado] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [defaultNfpaCategory, setDefaultNfpaCategory] = useState<Nfpa99CategoryKey>('CAT_2');
  const [areas, setAreas] = useState<CmmsAreaRecord[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (zoneToEdit) {
      setCodigo(zoneToEdit.codigo);
      setNombre(zoneToEdit.nombre);
      setClienteRazonSocial(zoneToEdit.clienteRazonSocial);
      setRifCliente(zoneToEdit.rifCliente);
      setFacilityType(zoneToEdit.facilityType);
      setCiudadEstado(zoneToEdit.ciudadEstado);
      setDireccionFiscal(zoneToEdit.direccionFiscal);
      setAtencionContacto(zoneToEdit.atencionContacto);
      setCargoContacto(zoneToEdit.cargoContacto);
      setTelefonoCliente(zoneToEdit.telefonoCliente);
      setEmailCliente(zoneToEdit.emailCliente);
      setCentroCostos(zoneToEdit.centroCostos);
      setPlanAsignado(zoneToEdit.planAsignado);
      setObservaciones(zoneToEdit.observaciones);
      setDefaultNfpaCategory(zoneToEdit.defaultNfpaCategory);
      setAreas(
        zoneToEdit.areas.map((a) => ({
          ...a,
          criticalSystems: { ...a.criticalSystems },
          gasesList: [...a.gasesList]
        }))
      );
    } else {
      setCodigo('');
      setNombre('');
      setClienteRazonSocial('');
      setRifCliente('');
      setFacilityType('HOSPITAL_CLINICA');
      setCiudadEstado('');
      setDireccionFiscal('');
      setAtencionContacto('');
      setCargoContacto('');
      setTelefonoCliente('');
      setEmailCliente('');
      setCentroCostos('');
      setPlanAsignado('Contrato Integral SLA');
      setObservaciones('');
      setDefaultNfpaCategory('CAT_2');
      setAreas([]);
    }
  }, [open, zoneToEdit]);

  const handleSelectFacilityType = (nextType: FacilityTypeKey) => {
    setFacilityType(nextType);
    const nextProfile = FACILITY_TYPES[nextType];
    if (!nextProfile.requiresNfpa99) setDefaultNfpaCategory('NO_APLICA');
    else if (defaultNfpaCategory === 'NO_APLICA') setDefaultNfpaCategory(nextProfile.defaultNfpaCategory);
  };

  const handleLoadSuggestedAreas = () => {
    const suggested = buildSuggestedAreasForFacility(facilityType, codigo.trim() || 'SEDE');
    const existingNames = new Set(areas.map((a) => a.nombre.trim().toLowerCase()));
    const missing = suggested.filter((s) => !existingNames.has(s.nombre.trim().toLowerCase()));
    if (missing.length === 0) {
      toast.info('Las áreas sugeridas para este perfil ya están cargadas.');
      return;
    }
    setAreas((prev) => [...prev, ...missing]);
    toast.success(`${missing.length} áreas sugeridas agregadas.`);
  };

  const handleAddBlankArea = () => {
    const profile = FACILITY_TYPES[facilityType];
    const prefix = codigo.trim().toUpperCase() || 'SEDE';
    setAreas((prev) => [
      ...prev,
      {
        id: generateCmmsId('area'),
        codigo: `${prefix}-A${String(prev.length + 1).padStart(2, '0')}`,
        nombre: '',
        pisoNivel: '',
        tipoEspacio: profile.requiresNfpa99 ? 'AREA_CLINICA' : 'SALA_TECNICA',
        nfpaCategory: profile.defaultNfpaCategory,
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: false,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        areaM2: 0,
        responsableArea: '',
        observaciones: '',
        sourceKind: 'EMBEDDED'
      }
    ]);
  };

  const updateAreaAt = (idx: number, updater: (prev: CmmsAreaRecord) => CmmsAreaRecord) => {
    setAreas((prev) => prev.map((item, i) => (i === idx ? updater(item) : item)));
  };

  const moveArea = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= areas.length) return;
    setAreas((prev) => {
      const clone = [...prev];
      [clone[idx], clone[targetIdx]] = [clone[targetIdx], clone[idx]];
      return clone;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      toast.error('El nombre de la sede o cliente es obligatorio.');
      return;
    }
    const validAreas = areas.filter((a) => a.nombre.trim() !== '');
    if (validAreas.length !== areas.length) {
      toast.error('Completa el nombre de todas las áreas agregadas o quita las filas en blanco.');
      return;
    }

    try {
      setSaving(true);
      await onSaveZone(zoneToEdit, {
        codigo,
        nombre,
        clienteRazonSocial: clienteRazonSocial.trim() || nombre.trim(),
        rifCliente,
        facilityType,
        ciudadEstado,
        direccionFiscal,
        atencionContacto,
        cargoContacto,
        telefonoCliente,
        emailCliente,
        centroCostos,
        planAsignado,
        observaciones,
        defaultNfpaCategory,
        areas: validAreas
      });
      toast.success(
        zoneToEdit ? `Sede "${nombre.trim()}" actualizada.` : `Sede "${nombre.trim()}" creada.`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No fue posible guardar la sede.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={zoneToEdit ? `Editar sede · ${zoneToEdit.nombre}` : 'Registrar nuevo cliente / sede'}
      description="Configura el perfil de infraestructura, datos fiscales y mapa de áreas técnicas."
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="primary" size="sm" type="submit" form="zone-master-form" loading={saving}>
            {zoneToEdit ? 'Guardar cambios' : 'Crear sede'}
          </Button>
        </>
      }
    >
      <form id="zone-master-form" onSubmit={handleSubmit} className="space-y-5">
        <div>
          <span className="block text-xs font-semibold text-slate-800 mb-2">
            1. Perfil adaptativo de infraestructura
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CANONICAL_FACILITY_TYPES.map((key) => {
              const item = FACILITY_TYPES[key];
              const selected = facilityType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectFacilityType(key)}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all',
                    selected
                      ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  )}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 items-center justify-center rounded-lg',
                        selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {FACILITY_ICONS[key]}
                    </span>
                    <span>{item.shortLabel}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                    {item.requiresNfpa99 ? 'Normativa NFPA 99 habilitada' : 'Industrial / Comercial sin campos clínicos'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Código sede</label>
            <input type="text" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej. HCC-01" className={`${INPUT_CLASS} font-semibold uppercase`} />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre comercial / Sede <span className="text-red-600">*</span>
            </label>
            <input type="text" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Hospital de Clínicas Caracas" className={INPUT_CLASS} />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">RIF Fiscal</label>
            <input type="text" value={rifCliente} onChange={(e) => setRifCliente(e.target.value)} placeholder="J-00000000-0" className={`${INPUT_CLASS} uppercase tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ciudad / Estado</label>
            <input type="text" value={ciudadEstado} onChange={(e) => setCiudadEstado(e.target.value)} placeholder="Caracas, Distrito Capital" className={INPUT_CLASS} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección fiscal / Ubicación</label>
            <input type="text" value={direccionFiscal} onChange={(e) => setDireccionFiscal(e.target.value)} placeholder="Av. Principal, Edificio / Torre..." className={INPUT_CLASS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contacto principal</label>
            <input type="text" value={atencionContacto} onChange={(e) => setAtencionContacto(e.target.value)} placeholder="Nombre y apellido" className={INPUT_CLASS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cargo</label>
            <input type="text" value={cargoContacto} onChange={(e) => setCargoContacto(e.target.value)} placeholder="Gerente de Ingeniería" className={INPUT_CLASS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input type="text" value={telefonoCliente} onChange={(e) => setTelefonoCliente(e.target.value)} placeholder="0414-0000000" className={`${INPUT_CLASS} tabular-nums`} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Correo electrónico</label>
            <input type="email" value={emailCliente} onChange={(e) => setEmailCliente(e.target.value)} placeholder="ingenieria@cliente.com" className={INPUT_CLASS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contrato / Plan SLA</label>
            <input type="text" value={planAsignado} onChange={(e) => setPlanAsignado(e.target.value)} placeholder="Ej. SLA 24/7 Crítico" className={INPUT_CLASS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Centro de costos</label>
            <input type="text" value={centroCostos} onChange={(e) => setCentroCostos(e.target.value)} placeholder="Opcional" className={INPUT_CLASS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notas breves</label>
            <input type="text" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Horario acceso, requisitos..." className={INPUT_CLASS} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900">2. Áreas internas y clasificación NFPA 99</span>
              <Badge variant="neutral" className="tabular-nums">{areas.length}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" leftIcon={<Sparkles className="h-3.5 w-3.5 text-indigo-600" />} onClick={handleLoadSuggestedAreas}>
                Cargar áreas sugeridas
              </Button>
              <Button variant="secondary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleAddBlankArea}>
                Agregar área
              </Button>
            </div>
          </div>

          {areas.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Usa <strong className="text-slate-700">Cargar áreas sugeridas</strong> para generar áreas base según el perfil de infraestructura o agrégalas manualmente.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {areas.map((area, idx) => (
                <div key={area.id} className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={area.nombre}
                      onChange={(e) => updateAreaAt(idx, (p) => ({ ...p, nombre: e.target.value }))}
                      placeholder="Nombre del área *"
                      className="sm:col-span-4 h-8 rounded-md border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={area.pisoNivel}
                      onChange={(e) => updateAreaAt(idx, (p) => ({ ...p, pisoNivel: e.target.value }))}
                      placeholder="Piso / Nivel"
                      className="sm:col-span-3 h-8 rounded-md border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <select
                      value={area.nfpaCategory}
                      onChange={(e) => updateAreaAt(idx, (p) => ({ ...p, nfpaCategory: e.target.value as Nfpa99CategoryKey }))}
                      className="sm:col-span-3 h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      {CANONICAL_NFPA99_KEYS.map((k) => (
                        <option key={k} value={k}>{NFPA99_RISK_CATEGORIES[k].shortLabel}</option>
                      ))}
                    </select>
                    <div className="sm:col-span-2 flex items-center justify-end gap-1">
                      <button type="button" disabled={idx === 0} onClick={() => moveArea(idx, -1)} aria-label="Subir área" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-35">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" disabled={idx === areas.length - 1} onClick={() => moveArea(idx, 1)} aria-label="Bajar área" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-35">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => setAreas((prev) => prev.filter((_, i) => i !== idx))} aria-label="Quitar área" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-600 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pl-0.5">
                    {(['gasesMedicinales', 'hvacCritico', 'energiaRespaldo'] as const).map((sysKey) => {
                      const label =
                        sysKey === 'gasesMedicinales' ? 'Gases medicinales' : sysKey === 'hvacCritico' ? 'HVAC crítico' : 'Energía respaldo';
                      return (
                        <label key={sysKey} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={area.criticalSystems[sysKey]}
                            onChange={(e) =>
                              updateAreaAt(idx, (p) => ({
                                ...p,
                                criticalSystems: { ...p.criticalSystems, [sysKey]: e.target.checked }
                              }))
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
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
