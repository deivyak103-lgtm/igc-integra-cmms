import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CANONICAL_NFPA99_KEYS,
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  generateCmmsId,
  type CmmsAreaRecord,
  type DifferentialPressureMode,
  type FacilityTypeKey,
  type Nfpa99CategoryKey
} from '../../../domain/cmms/cmmsCore';
import { Button, Modal } from '../../../shared/ui';

export interface AreaQuickModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zoneName: string;
  zoneCode: string;
  facilityType: FacilityTypeKey;
  areaToEdit: CmmsAreaRecord | null;
  onSaveArea: (area: CmmsAreaRecord) => Promise<void>;
}

const SPACE_TYPE_OPTIONS = [
  { value: 'AREA_CLINICA', label: 'Área Clínica / Asistencial' },
  { value: 'SALA_TECNICA', label: 'Sala Técnica / Cuarto de Máquinas' },
  { value: 'PISO', label: 'Piso / Nivel General' },
  { value: 'CONSULTORIO', label: 'Consultorio / Toma de Muestras' },
  { value: 'PLANTA_INDUSTRIAL', label: 'Nave / Línea Industrial' },
  { value: 'OFICINA', label: 'Oficina / Área Comercial' },
  { value: 'ALMACEN', label: 'Almacén / Logística' }
];

const PRESSURE_OPTIONS: Array<{
  value: DifferentialPressureMode;
  label: string;
}> = [
  { value: 'NO_APLICA', label: 'No aplica / Estándar' },
  { value: 'POSITIVA', label: 'Presión positiva (Quirófanos / UCI)' },
  { value: 'NEGATIVA', label: 'Presión negativa (Aislamiento / Bioseguridad)' },
  { value: 'NEUTRA', label: 'Presión neutra controlada' }
];

export function AreaQuickModal({
  open,
  onOpenChange,
  zoneName,
  zoneCode,
  facilityType,
  areaToEdit,
  onSaveArea
}: AreaQuickModalProps) {
  const profile = FACILITY_TYPES[facilityType];
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [pisoNivel, setPisoNivel] = useState('');
  const [tipoEspacio, setTipoEspacio] = useState('AREA_CLINICA');
  const [nfpaCategory, setNfpaCategory] = useState<Nfpa99CategoryKey>(
    profile.defaultNfpaCategory
  );
  const [gasesMedicinales, setGasesMedicinales] = useState(false);
  const [hvacCritico, setHvacCritico] = useState(false);
  const [energiaRespaldo, setEnergiaRespaldo] = useState(false);
  const [presionDiferencial, setPresionDiferencial] =
    useState<DifferentialPressureMode>('NO_APLICA');
  const [areaM2, setAreaM2] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (areaToEdit) {
      setCodigo(areaToEdit.codigo);
      setNombre(areaToEdit.nombre);
      setPisoNivel(areaToEdit.pisoNivel);
      setTipoEspacio(areaToEdit.tipoEspacio || 'AREA_CLINICA');
      setNfpaCategory(areaToEdit.nfpaCategory);
      setGasesMedicinales(areaToEdit.criticalSystems.gasesMedicinales);
      setHvacCritico(areaToEdit.criticalSystems.hvacCritico);
      setEnergiaRespaldo(areaToEdit.criticalSystems.energiaRespaldo);
      setPresionDiferencial(areaToEdit.criticalSystems.presionDiferencial);
      setAreaM2(areaToEdit.areaM2 > 0 ? String(areaToEdit.areaM2) : '');
      setObservaciones(areaToEdit.observaciones);
    } else {
      setCodigo(`${zoneCode || 'SEDE'}-A${String(Date.now()).slice(-2)}`);
      setNombre('');
      setPisoNivel('');
      setTipoEspacio(
        profile.requiresNfpa99 ? 'AREA_CLINICA' : 'SALA_TECNICA'
      );
      setNfpaCategory(profile.defaultNfpaCategory);
      setGasesMedicinales(false);
      setHvacCritico(false);
      setEnergiaRespaldo(false);
      setPresionDiferencial('NO_APLICA');
      setAreaM2('');
      setObservaciones('');
    }
  }, [
    areaToEdit,
    open,
    profile.defaultNfpaCategory,
    profile.requiresNfpa99,
    zoneCode
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      toast.error('Ingresa el nombre del área o espacio técnico.');
      return;
    }

    const parsedM2 = Number(areaM2);
    const cleanM2 =
      areaM2.trim() !== '' && Number.isFinite(parsedM2) && parsedM2 >= 0
        ? parsedM2
        : 0;

    const payload: CmmsAreaRecord = {
      id: areaToEdit?.id || generateCmmsId('area'),
      codigo:
        codigo.trim().toUpperCase() ||
        `${zoneCode || 'SEDE'}-AREA`,
      nombre: nombre.trim(),
      pisoNivel: pisoNivel.trim(),
      tipoEspacio,
      nfpaCategory,
      criticalSystems: {
        gasesMedicinales,
        hvacCritico,
        energiaRespaldo,
        presionDiferencial
      },
      gasesList: gasesMedicinales
        ? areaToEdit?.gasesList && areaToEdit.gasesList.length > 0
          ? areaToEdit.gasesList
          : ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
        : [],
      areaM2: cleanM2,
      responsableArea: areaToEdit?.responsableArea ?? '',
      observaciones: observaciones.trim(),
      sourceKind: areaToEdit?.sourceKind ?? 'EMBEDDED',
      ...(areaToEdit?.childDocId ? { childDocId: areaToEdit.childDocId } : {})
    };

    try {
      setSaving(true);
      await onSaveArea(payload);
      toast.success(
        areaToEdit
          ? `Área "${payload.nombre}" actualizada.`
          : `Área "${payload.nombre}" agregada a ${zoneName}.`
      );
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No fue posible guardar el área.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={areaToEdit ? 'Editar área técnica' : 'Agregar área o espacio'}
      description={`Sede: ${zoneName} (${zoneCode})`}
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
            form="area-quick-form"
            loading={saving}
          >
            {areaToEdit ? 'Guardar cambios' : 'Agregar área'}
          </Button>
        </>
      }
    >
      <form id="area-quick-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Código
            </label>
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="Ej. HCC-QX01"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-medium uppercase text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre del área <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Quirófano 1, Sala de Chillers, Subestación..."
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Piso / Nivel / Ubicación
            </label>
            <input
              type="text"
              value={pisoNivel}
              onChange={(e) => setPisoNivel(e.target.value)}
              placeholder="Ej. Piso 2, Sótano, Nave B..."
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tipo de espacio
            </label>
            <select
              value={tipoEspacio}
              onChange={(e) => setTipoEspacio(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {SPACE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Clasificación de riesgo NFPA 99
            </label>
            <select
              value={nfpaCategory}
              onChange={(e) =>
                setNfpaCategory(e.target.value as Nfpa99CategoryKey)
              }
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {CANONICAL_NFPA99_KEYS.map((key) => (
                <option key={key} value={key}>
                  {NFPA99_RISK_CATEGORIES[key].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Superficie (m²)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={areaM2}
              onChange={(e) => setAreaM2(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <span className="block text-xs font-semibold text-slate-800">
            Servicios técnicos críticos del área
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={gasesMedicinales}
                onChange={(e) => setGasesMedicinales(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              <span>Gases medicinales</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hvacCritico}
                onChange={(e) => setHvacCritico(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              <span>HVAC crítico</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={energiaRespaldo}
                onChange={(e) => setEnergiaRespaldo(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              <span>Energía respaldo</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Régimen de presión diferencial
            </label>
            <select
              value={presionDiferencial}
              onChange={(e) =>
                setPresionDiferencial(
                  e.target.value as DifferentialPressureMode
                )
              }
              className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {PRESSURE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Notas técnicas / Observaciones
          </label>
          <textarea
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Filtración HEPA, gases instalados, acceso restringido..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </form>
    </Modal>
  );
}
