import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DynamicCatalogSelect from '../../../components/DynamicCatalogSelect';
import {
  extractAreasFromZone,
  isRootZoneNode
} from '../../../domain/cmms/cmmsCore';
import { Button, Modal } from '../../../shared/ui';
import type {
  EquipmentCatalogLists,
  EquipmentUpsertPayload
} from '../equipmentRepository';
import type {
  EnrichedEquipmentRecord,
  EquipmentExtraSpec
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

export interface EquipmentFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipmentToEdit: EnrichedEquipmentRecord | null;
  zones: Array<Record<string, unknown>>;
  defaultSedeId?: string | null;
  nextSuggestedNumber: number;
  catalogs: EquipmentCatalogLists;
  onCatalogsUpdated: (rawLists: Record<string, unknown>) => void;
  onSaveEquipment: (
    payload: EquipmentUpsertPayload,
    existingRawDoc?: Record<string, unknown> | null
  ) => Promise<void>;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none';

export function EquipmentFormModal({
  open,
  onOpenChange,
  equipmentToEdit,
  zones,
  defaultSedeId,
  nextSuggestedNumber,
  catalogs,
  onCatalogsUpdated,
  onSaveEquipment
}: EquipmentFormModalProps) {
  const rootSedes = useMemo(
    () =>
      zones
        .filter((z) => isRootZoneNode(z))
        .map((z) => ({
          id: String(z.id ?? z._firestoreId ?? ''),
          nombre: String(z.nombre ?? z.name ?? 'Sede'),
          codigo: String(z.codigo ?? z.code ?? ''),
          raw: z
        }))
        .filter((z) => Boolean(z.id)),
    [zones]
  );

  const [sedeId, setSedeId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [areaManualName, setAreaManualName] = useState('');
  const [plantaReferencia, setPlantaReferencia] = useState('');
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [subcategoria, setSubcategoria] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [serie, setSerie] = useState('');
  const [estadoText, setEstadoText] = useState('En Servicio');
  const [criticidadText, setCriticidadText] = useState('Crítico NFPA 99 Cat 1');
  const [proveedor, setProveedor] = useState('');
  const [fechaInstalacion, setFechaInstalacion] = useState('');
  const [garantiaEstado, setGarantiaEstado] = useState('Vigente');
  const [garantiaVencimiento, setGarantiaVencimiento] = useState('');
  const [potencia, setPotencia] = useState('');
  const [voltaje, setVoltaje] = useState('');
  const [presionTrabajo, setPresionTrabajo] = useState('');
  const [refrigerante, setRefrigerante] = useState('');
  const [caudal, setCaudal] = useState('');
  const [extraSpecs, setExtraSpecs] = useState<EquipmentExtraSpec[]>([]);
  const [fotoUrl, setFotoUrl] = useState('');
  const [photoPreviewBroken, setPhotoPreviewBroken] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [notasTecnicas, setNotasTecnicas] = useState('');
  const [saving, setSaving] = useState(false);

  const availableAreas = useMemo(() => {
    const selectedRoot = rootSedes.find((s) => s.id === sedeId);
    if (!selectedRoot) return [];
    return extractAreasFromZone(selectedRoot.raw, zones);
  }, [rootSedes, sedeId, zones]);

  useEffect(() => {
    if (!open) return;
    setPhotoPreviewBroken(false);

    if (equipmentToEdit) {
      setSedeId(equipmentToEdit.sedeId || rootSedes[0]?.id || '');
      setAreaId(equipmentToEdit.areaId);
      setAreaManualName(
        equipmentToEdit.areaId ? '' : equipmentToEdit.areaNombre
      );
      setPlantaReferencia(equipmentToEdit.plantaReferencia);
      setCodigo(equipmentToEdit.codigo);
      setNombre(equipmentToEdit.nombre);
      setCategoria(
        equipmentToEdit.categoria || catalogs.clasificacion1Equipos[0] || ''
      );
      setSubcategoria(
        equipmentToEdit.subcategoria || catalogs.clasificacion2Equipos[0] || ''
      );
      setMarca(equipmentToEdit.marca);
      setModelo(equipmentToEdit.modelo);
      setSerie(equipmentToEdit.serie);
      setEstadoText(equipmentToEdit.rawStatusText || 'En Servicio');
      setCriticidadText(
        equipmentToEdit.rawCriticalityText ||
          catalogs.criticidadesEquipo[0] ||
          'Estándar Cat 2'
      );
      setProveedor(equipmentToEdit.proveedor);
      setFechaInstalacion(equipmentToEdit.fechaInstalacion);
      setGarantiaEstado(equipmentToEdit.garantiaEstado || 'Vigente');
      setGarantiaVencimiento(equipmentToEdit.garantiaVencimiento);
      setPotencia(equipmentToEdit.especificaciones.potencia);
      setVoltaje(equipmentToEdit.especificaciones.voltaje);
      setPresionTrabajo(equipmentToEdit.especificaciones.presionTrabajo);
      setRefrigerante(equipmentToEdit.especificaciones.refrigerante);
      setCaudal(equipmentToEdit.especificaciones.caudal);
      setExtraSpecs(equipmentToEdit.especificacionesExtra.map((x) => ({ ...x })));
      setFotoUrl(equipmentToEdit.fotoUrl);
      setManualUrl(equipmentToEdit.manualUrl);
      setNotasTecnicas(equipmentToEdit.notasTecnicas);
    } else {
      const preferredSede =
        defaultSedeId &&
        defaultSedeId !== 'TODAS' &&
        rootSedes.some((s) => s.id === defaultSedeId)
          ? defaultSedeId
          : rootSedes[0]?.id || '';

      setSedeId(preferredSede);
      setAreaId('');
      setAreaManualName('');
      setPlantaReferencia('');
      setCodigo(`EQ-${String(nextSuggestedNumber).padStart(3, '0')}`);
      setNombre('');
      setCategoria(catalogs.clasificacion1Equipos[0] || '');
      setSubcategoria(catalogs.clasificacion2Equipos[0] || '');
      setMarca('');
      setModelo('');
      setSerie('');
      setEstadoText(catalogs.estadosEquipo[0] || 'En Servicio');
      setCriticidadText(catalogs.criticidadesEquipo[0] || 'Crítico NFPA 99 Cat 1');
      setProveedor('');
      setFechaInstalacion('');
      setGarantiaEstado('Vigente');
      setGarantiaVencimiento('');
      setPotencia('');
      setVoltaje('');
      setPresionTrabajo('');
      setRefrigerante('');
      setCaudal('');
      setExtraSpecs([]);
      setFotoUrl('');
      setManualUrl('');
      setNotasTecnicas('');
    }
  }, [
    catalogs,
    defaultSedeId,
    equipmentToEdit,
    nextSuggestedNumber,
    open,
    rootSedes
  ]);

  const handleCatalogUpdate = (catObj: unknown) => {
    const lists = (catObj as { listas?: Record<string, unknown> } | null)?.listas;
    if (lists) onCatalogsUpdated(lists);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sedeId.trim()) {
      toast.error('Selecciona la sede o cliente al que pertenece el activo.');
      return;
    }
    if (!codigo.trim() || !nombre.trim()) {
      toast.error('El Código / Tag y el Nombre del equipo son obligatorios.');
      return;
    }

    const matchedArea = availableAreas.find((a) => a.id === areaId);
    const resolvedAreaName = matchedArea
      ? matchedArea.pisoNivel
        ? `${matchedArea.nombre} (${matchedArea.pisoNivel})`
        : matchedArea.nombre
      : areaManualName.trim() || 'Área general';

    try {
      setSaving(true);
      await onSaveEquipment(
        {
          codigo,
          nombre,
          sedeId,
          areaId: matchedArea ? matchedArea.id : '',
          areaNombre: resolvedAreaName,
          plantaReferencia,
          categoria,
          subcategoria,
          marca,
          modelo,
          serie,
          estadoText,
          criticidadText,
          proveedor,
          fechaInstalacion,
          garantiaEstado,
          garantiaVencimiento,
          especificaciones: {
            potencia,
            voltaje,
            presionTrabajo,
            refrigerante,
            caudal
          },
          especificacionesExtra: extraSpecs,
          fotoUrl,
          manualUrl,
          notasTecnicas
        },
        equipmentToEdit?.rawDoc ?? null
      );
      toast.success(
        equipmentToEdit
          ? `Activo "${codigo.trim().toUpperCase()}" actualizado.`
          : `Activo "${codigo.trim().toUpperCase()}" registrado en el parque.`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'No fue posible guardar el equipo.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={
        equipmentToEdit
          ? `Editar activo · ${equipmentToEdit.codigo}`
          : 'Registrar nuevo activo tecnológico'
      }
      description="Completa la hoja de vida técnica, ubicación por sede/área y clasificación operativa."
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
            form="equipment-master-form"
            loading={saving}
          >
            Guardar equipo
          </Button>
        </>
      }
    >
      <form
        id="equipment-master-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cliente / Sede <span className="text-red-600">*</span>
            </label>
            <select
              required
              value={sedeId}
              onChange={(e) => {
                setSedeId(e.target.value);
                setAreaId('');
              }}
              className={`${INPUT_CLASS} bg-white`}
            >
              <option value="">Seleccionar sede...</option>
              {rootSedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo ? `${s.codigo} — ` : ''}
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Área / Espacio técnico
            </label>
            {availableAreas.length > 0 ? (
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className={`${INPUT_CLASS} bg-white`}
              >
                <option value="">Área general de la sede</option>
                {availableAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                    {a.pisoNivel ? ` (${a.pisoNivel})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={areaManualName}
                onChange={(e) => setAreaManualName(e.target.value)}
                placeholder="Ej. Quirófano 2, Sala Chillers..."
                className={INPUT_CLASS}
              />
            )}
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Código / Tag QR <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="EQ-001"
              className={`${INPUT_CLASS} font-mono font-semibold uppercase tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre del equipo <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Chiller Trane 120 TR / Máquina de Anestesia Dräger"
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Marca</label>
            <input type="text" value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="Trane" className={INPUT_CLASS} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Modelo</label>
            <input type="text" value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder="CGAM" className={INPUT_CLASS} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Serial (S/N)</label>
            <input type="text" value={serie} onChange={(e) => setSerie(e.target.value)} placeholder="S/N" className={`${INPUT_CLASS} font-mono tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Categoría / Especialidad</label>
            <CatalogSelect
              catalogKey="clasificacion1Equipos"
              value={categoria}
              onChange={setCategoria}
              options={catalogs.clasificacion1Equipos}
              onCatalogUpdated={handleCatalogUpdate}
              placeholder="Nueva categoría..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subfamilia</label>
            <CatalogSelect
              catalogKey="clasificacion2Equipos"
              value={subcategoria}
              onChange={setSubcategoria}
              options={catalogs.clasificacion2Equipos}
              onCatalogUpdated={handleCatalogUpdate}
              placeholder="Nueva subfamilia..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Estado operativo</label>
            <CatalogSelect
              catalogKey="estadosEquipo"
              value={estadoText}
              onChange={setEstadoText}
              options={catalogs.estadosEquipo}
              onCatalogUpdated={handleCatalogUpdate}
              placeholder="Nuevo estado..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Criticidad</label>
            <CatalogSelect
              catalogKey="criticidadesEquipo"
              value={criticidadText}
              onChange={setCriticidadText}
              options={catalogs.criticidadesEquipo}
              onCatalogUpdated={handleCatalogUpdate}
              placeholder="Nueva criticidad..."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Proveedor</label>
            <input type="text" value={proveedor} onChange={(e) => setProveedor(e.target.value)} placeholder="Fabricante / Distribuidor" className={INPUT_CLASS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha instalación</label>
            <input type="date" value={fechaInstalacion} onChange={(e) => setFechaInstalacion(e.target.value)} className={`${INPUT_CLASS} tabular-nums`} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Estado garantía</label>
            <select value={garantiaEstado} onChange={(e) => setGarantiaEstado(e.target.value)} className={`${INPUT_CLASS} bg-white`}>
              <option value="Vigente">Vigente</option>
              <option value="Vencida">Vencida</option>
              <option value="Sin garantía">Sin garantía</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vencimiento garantía</label>
            <input type="date" value={garantiaVencimiento} onChange={(e) => setGarantiaVencimiento(e.target.value)} className={`${INPUT_CLASS} tabular-nums`} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">Especificaciones técnicas</span>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setExtraSpecs((prev) => [...prev, { clave: '', valor: '' }])}
            >
              Parámetro extra
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input type="text" value={potencia} onChange={(e) => setPotencia(e.target.value)} placeholder="Potencia (ej. 120 TR)" className={`${INPUT_CLASS} bg-white`} />
            <input type="text" value={voltaje} onChange={(e) => setVoltaje(e.target.value)} placeholder="Voltaje (ej. 220V 3F)" className={`${INPUT_CLASS} bg-white`} />
            <input type="text" value={presionTrabajo} onChange={(e) => setPresionTrabajo(e.target.value)} placeholder="Presión (ej. 55 PSI)" className={`${INPUT_CLASS} bg-white`} />
            <input type="text" value={refrigerante} onChange={(e) => setRefrigerante(e.target.value)} placeholder="Fluido / Refrig." className={`${INPUT_CLASS} bg-white`} />
            <input type="text" value={caudal} onChange={(e) => setCaudal(e.target.value)} placeholder="Caudal (ej. 450 CFM)" className={`${INPUT_CLASS} bg-white`} />
          </div>

          {extraSpecs.length > 0 && (
            <div className="space-y-2">
              {extraSpecs.map((sp, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={sp.clave}
                    onChange={(e) =>
                      setExtraSpecs((prev) => prev.map((it, i) => (i === idx ? { ...it, clave: e.target.value } : it)))
                    }
                    placeholder="Parámetro (ej. Punto de rocío)"
                    className="sm:col-span-5 h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={sp.valor}
                    onChange={(e) =>
                      setExtraSpecs((prev) => prev.map((it, i) => (i === idx ? { ...it, valor: e.target.value } : it)))
                    }
                    placeholder="Valor"
                    className="sm:col-span-6 h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Eliminar parámetro"
                    onClick={() => setExtraSpecs((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">URL Foto del equipo</label>
            <input
              type="url"
              value={fotoUrl}
              onChange={(e) => {
                setFotoUrl(e.target.value);
                setPhotoPreviewBroken(false);
              }}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          {fotoUrl.trim() && !photoPreviewBroken && (
            <div className="sm:col-span-2 pt-4">
              <img
                src={fotoUrl}
                alt="Vista previa"
                onError={() => setPhotoPreviewBroken(true)}
                className="h-10 w-14 rounded-lg border border-slate-200 object-cover"
              />
            </div>
          )}
          <div className={fotoUrl.trim() && !photoPreviewBroken ? 'sm:col-span-5' : 'sm:col-span-7'}>
            <label className="block text-xs font-medium text-slate-700 mb-1">URL Manual técnico / PDF</label>
            <input type="url" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://..." className={INPUT_CLASS} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Notas técnicas</label>
          <textarea
            rows={2}
            value={notasTecnicas}
            onChange={(e) => setNotasTecnicas(e.target.value)}
            placeholder="Recomendaciones de operación, repuestos críticos, ubicación de seccionador..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}
