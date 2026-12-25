import React, { useEffect, useMemo, useState } from 'react';
import { formatUSD } from '../../../domain/finance/formatters';
import { Button, Modal } from '../../../shared/ui';
import type { SaveKardexItemInput } from '../resourcesRepository';
import {
  computeSingleItemValuationCents,
  DEFAULT_KARDEX_CATEGORIES,
  DEFAULT_KARDEX_UNITS,
  generateNextKardexSku,
  KARDEX_RESOURCE_TYPES,
  type EnrichedKardexItem,
  type EnrichedSupplierRecord,
  type KardexResourceType
} from '../resourcesViewModel';

export interface KardexItemFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: EnrichedKardexItem | null;
  allItems: EnrichedKardexItem[];
  suppliers: EnrichedSupplierRecord[];
  categories: string[];
  saving: boolean;
  onSubmit: (
    input: SaveKardexItemInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => Promise<void>;
}

export function KardexItemFormModal({
  open,
  onOpenChange,
  editingItem,
  allItems,
  suppliers,
  categories,
  saving,
  onSubmit
}: KardexItemFormModalProps) {
  const [codigo, setCodigo] = useState('');
  const [tipoRecurso, setTipoRecurso] = useState<KardexResourceType>('REPUESTO');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState(DEFAULT_KARDEX_CATEGORIES[0]);
  const [ubicacionAlmacen, setUbicacionAlmacen] = useState('Estante A-01');
  const [unidad, setUnidad] = useState('UND');
  const [stockActual, setStockActual] = useState('1');
  const [stockMinimo, setStockMinimo] = useState('2');
  const [costoUnitarioUsd, setCostoUnitarioUsd] = useState('0');
  const [proveedorId, setProveedorId] = useState('');
  const [notas, setNotas] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setCodigo(editingItem.codigo);
      setTipoRecurso(editingItem.tipoRecurso);
      setNombre(editingItem.nombre);
      setCategoria(editingItem.categoria);
      setUbicacionAlmacen(editingItem.ubicacionAlmacen);
      setUnidad(editingItem.unidad);
      setStockActual(String(editingItem.stockActual));
      setStockMinimo(String(editingItem.stockMinimo));
      setCostoUnitarioUsd(String(editingItem.costoUnitarioUsd));
      setProveedorId(editingItem.proveedorId);
      setNotas(editingItem.notas);
      return;
    }

    setCodigo(generateNextKardexSku(allItems));
    setTipoRecurso('REPUESTO');
    setNombre('');
    setCategoria(categories[0] || DEFAULT_KARDEX_CATEGORIES[0]);
    setUbicacionAlmacen('Estante A-01');
    setUnidad('UND');
    setStockActual('1');
    setStockMinimo('2');
    setCostoUnitarioUsd('');
    setProveedorId('');
    setNotas('');
  }, [allItems, categories, editingItem, open]);

  const previewValuation = useMemo(
    () => computeSingleItemValuationCents(stockActual, costoUnitarioUsd),
    [costoUnitarioUsd, stockActual]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedSupplier = suppliers.find((s) => s.id === proveedorId);
    await onSubmit(
      {
        id: editingItem?.id,
        codigo: codigo.trim(),
        tipoRecurso,
        nombre: nombre.trim(),
        categoria,
        ubicacionAlmacen: ubicacionAlmacen.trim(),
        unidad: unidad.trim() || 'UND',
        stockActual: Math.max(0, Number(stockActual) || 0),
        stockMinimo: Math.max(0, Number(stockMinimo) || 0),
        costoUnitarioUsd: Math.max(0, Number(costoUnitarioUsd) || 0),
        proveedorId: matchedSupplier?.id || '',
        proveedorNombre: matchedSupplier?.razonSocial || 'Proveedor General',
        proveedorRif: matchedSupplier?.rif || '',
        notas: notas.trim()
      },
      editingItem?.rawDoc || null
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={editingItem ? `Editar SKU · ${editingItem.codigo}` : 'Nuevo Repuesto / Ítem en Kardex'}
      description="Sincronizado automáticamente con el consumo técnico en Órdenes de Trabajo"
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
            form="kardex-item-form"
            variant="primary"
            size="sm"
            loading={saving}
          >
            {editingItem ? 'Guardar cambios' : 'Registrar en Kardex'}
          </Button>
        </>
      }
    >
      <form id="kardex-item-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">SKU / Código *</label>
            <input
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="KDX-001"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Recurso</label>
            <select
              value={tipoRecurso}
              onChange={(e) => setTipoRecurso(e.target.value as KardexResourceType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {KARDEX_RESOURCE_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Descripción / Nombre del Repuesto o Material *
          </label>
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Filtro Absoluto HEPA H14 24x24x12 / Kit Sello Bomba Vacío NFPA 99"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ubicación en Almacén
            </label>
            <input
              type="text"
              value={ubicacionAlmacen}
              onChange={(e) => setUbicacionAlmacen(e.target.value)}
              placeholder="Ej. Estante A-01 / Gaveta Biomédica"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Proveedor Asociado (Opcional)
            </label>
            <select
              value={proveedorId}
              onChange={(e) => setProveedorId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Proveedor General / No especificado</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.razonSocial} ({sup.rif})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Unidad</label>
            <select
              value={unidad}
              onChange={(e) => setUnidad(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {DEFAULT_KARDEX_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Stock Actual *
            </label>
            <input
              type="number"
              min={0}
              step="any"
              required
              value={stockActual}
              onChange={(e) => setStockActual(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Stock Mínimo</label>
            <input
              type="number"
              min={0}
              step="any"
              value={stockMinimo}
              onChange={(e) => setStockMinimo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Costo Unit. USD *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={costoUnitarioUsd}
              onChange={(e) => setCostoUnitarioUsd(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs">
          <span className="text-indigo-800 font-medium">
            Valorización estimada en almacén (centavos exactos):
          </span>
          <strong className="text-sm text-indigo-950 tabular-nums whitespace-nowrap">
            {formatUSD(previewValuation.totalUsd)}
          </strong>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Especificaciones / Notas de Almacén
          </label>
          <textarea
            rows={2}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Número de parte OEM, equivalencias o condiciones de resguardo..."
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
