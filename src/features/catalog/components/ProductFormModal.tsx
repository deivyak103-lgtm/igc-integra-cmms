import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Globe, ImageOff, Sparkles, Trash2 } from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, Modal } from '../../../shared/ui';
import {
  deleteInternalProduct,
  saveInternalProduct,
  type CatalogUserIdentity
} from '../catalogService';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  calcQuoteProfitability,
  computeSuggestedPriceUsd,
  type InternalCatalogProduct
} from '../catalogViewModel';

export interface ProductFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productToEdit: InternalCatalogProduct | null;
  categories: string[];
  canDeleteProduct: boolean;
  usuarioActivo: CatalogUserIdentity | null;
  onSuccess: () => Promise<void> | void;
}

export function ProductFormModal({
  open,
  onOpenChange,
  productToEdit,
  categories,
  canDeleteProduct,
  usuarioActivo,
  onSuccess
}: ProductFormModalProps) {
  const isEditing = Boolean(productToEdit);

  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [marcaModelo, setMarcaModelo] = useState('');
  const [categoria, setCategoria] = useState(DEFAULT_PRODUCT_CATEGORIES[0]);
  const [incluyeEspecificaciones, setIncluyeEspecificaciones] = useState('');
  const [unidad, setUnidad] = useState('UND');
  const [garantia, setGarantia] = useState('12 Meses');
  const [tiempoEntrega, setTiempoEntrega] = useState('Entrega Inmediata');
  const [stockInput, setStockInput] = useState('1');
  const [costoInput, setCostoInput] = useState('0');
  const [fleteInput, setFleteInput] = useState('0');
  const [markupInput, setMarkupInput] = useState('35');
  const [precioInput, setPrecioInput] = useState('0');
  const [fotoUrl, setFotoUrl] = useState('');
  const [fotoError, setFotoError] = useState(false);
  const [publicado, setPublicado] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const availableCategories = useMemo(() => {
    const merged = new Set<string>([
      ...DEFAULT_PRODUCT_CATEGORIES,
      ...categories.filter(Boolean)
    ]);
    if (categoria) merged.add(categoria);
    return Array.from(merged);
  }, [categories, categoria]);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setFotoError(false);

    if (productToEdit) {
      setCodigo(productToEdit.codigo || '');
      setNombre(productToEdit.nombre || '');
      setMarcaModelo(productToEdit.marcaModelo || '');
      setCategoria(productToEdit.categoria || DEFAULT_PRODUCT_CATEGORIES[0]);
      setIncluyeEspecificaciones(productToEdit.incluyeEspecificaciones || '');
      setUnidad(productToEdit.unidad || 'UND');
      setGarantia(productToEdit.garantia || '12 Meses');
      setTiempoEntrega(productToEdit.tiempoEntrega || 'Consultar');
      setStockInput(String(productToEdit.stockDisponible ?? 0));
      setCostoInput(String(productToEdit.costoCompraUSD ?? 0));
      setFleteInput(String(productToEdit.costoFleteUSD ?? 0));
      setMarkupInput(String(productToEdit.porcentajeMargen ?? 35));
      setPrecioInput(String(productToEdit.precioVentaUSD ?? 0));
      setFotoUrl(productToEdit.fotoUrl || '');
      setPublicado(Boolean(productToEdit.publicado));
    } else {
      setCodigo('');
      setNombre('');
      setMarcaModelo('');
      setCategoria(categories[0] || DEFAULT_PRODUCT_CATEGORIES[0]);
      setIncluyeEspecificaciones('');
      setUnidad('UND');
      setGarantia('12 Meses');
      setTiempoEntrega('Entrega Inmediata');
      setStockInput('1');
      setCostoInput('0');
      setFleteInput('0');
      setMarkupInput('35');
      setPrecioInput('0');
      setFotoUrl('');
      setPublicado(false);
    }
    setSaving(false);
    setDeleting(false);
  }, [open, productToEdit, categories]);

  const suggestedPrice = useMemo(
    () => computeSuggestedPriceUsd(costoInput, fleteInput, markupInput),
    [costoInput, fleteInput, markupInput]
  );

  const unitProfitability = useMemo(
    () =>
      calcQuoteProfitability(
        [
          {
            cantidad: 1,
            precioUnitarioOfertaUSD: precioInput,
            costoCompraUSD: costoInput,
            costoFleteUSD: fleteInput
          }
        ],
        0,
        false
      ),
    [precioInput, costoInput, fleteInput]
  );

  const handleApplySuggested = () => {
    setPrecioInput(suggestedPrice.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || deleting) return;

    setSaving(true);
    try {
      await saveInternalProduct(
        {
          id: productToEdit?.id,
          codigo: codigo.trim().toUpperCase(),
          nombre: nombre.trim(),
          marcaModelo,
          categoria,
          incluyeEspecificaciones,
          unidad: unidad.trim().toUpperCase(),
          garantia,
          tiempoEntrega,
          stockDisponible: Number(stockInput) || 0,
          costoCompraUSD: Number(costoInput) || 0,
          costoFleteUSD: Number(fleteInput) || 0,
          porcentajeMargen: Number(markupInput) || 0,
          precioVentaUSD: Number(precioInput) || 0,
          fotoUrl,
          publicado,
          proveedor: productToEdit?.proveedor
        },
        usuarioActivo
      );

      toast.success(
        isEditing
          ? `Equipo ${codigo.trim().toUpperCase()} actualizado.`
          : `Equipo ${codigo.trim().toUpperCase()} creado en catálogo.`
      );
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el producto en el catálogo.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!productToEdit || !canDeleteProduct || deleting) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setDeleting(true);
    try {
      await deleteInternalProduct(
        productToEdit.id,
        `${productToEdit.codigo} - ${productToEdit.nombre}`
      );
      toast.success(`Producto ${productToEdit.codigo} eliminado del catálogo.`);
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el producto.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        isEditing
          ? `Editar equipo · ${productToEdit?.codigo ?? ''}`
          : 'Nuevo equipo en catálogo comercial'
      }
      description="Los costos y márgenes permanecen blindados en salesCatalog y jamás se copian a la vitrina pública."
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div>
            {isEditing && canDeleteProduct && (
              <Button
                variant={confirmDelete ? 'danger' : 'ghost'}
                size="sm"
                loading={deleting}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => void handleDelete()}
              >
                {confirmDelete ? 'Confirmar borrado definitivo' : 'Eliminar SKU'}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              disabled={saving || deleting}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="catalog-product-form"
              loading={saving}
            >
              {isEditing ? 'Guardar cambios' : 'Crear producto'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="catalog-product-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Código SKU *
            </label>
            <input
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="TOM-CHEM-02"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre comercial del equipo *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Toma mural de Oxígeno NFPA 99 Chemetron"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Marca / Modelo
            </label>
            <input
              type="text"
              value={marcaModelo}
              onChange={(e) => setMarcaModelo(e.target.value)}
              placeholder="Ej. BeaconMedaes / Chemetron"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Categoría
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Costo compra USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costoInput}
                onChange={(e) => setCostoInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Flete unitario USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={fleteInput}
                onChange={(e) => setFleteInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Markup objetivo %
              </label>
              <input
                type="number"
                step="0.1"
                value={markupInput}
                onChange={(e) => setMarkupInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-indigo-700 mb-1">
                Precio venta USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={precioInput}
                onChange={(e) => setPrecioInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-indigo-300 bg-white px-3 text-sm font-bold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-slate-600">
                Costo + Flete:{' '}
                <strong className="text-slate-900">
                  {formatUSD(unitProfitability.costoTotalUsd)}
                </strong>
              </span>
              <span className="text-slate-600">
                Markup s/costo:{' '}
                <strong
                  className={cn(
                    unitProfitability.isBelowCost
                      ? 'text-rose-600'
                      : 'text-indigo-700'
                  )}
                >
                  {unitProfitability.markupPct !== null
                    ? `${unitProfitability.markupPct.toFixed(1)}%`
                    : '—'}
                </strong>
              </span>
              <span className="text-slate-600">
                Margen real s/venta:{' '}
                <strong
                  className={cn(
                    unitProfitability.isBelowCost
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  )}
                >
                  {unitProfitability.realMarginPct !== null
                    ? `${unitProfitability.realMarginPct.toFixed(2)}%`
                    : '—'}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleApplySuggested}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 tabular-nums whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Usar sugerido ({formatUSD(suggestedPrice)})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unidad
            </label>
            <input
              type="text"
              value={unidad}
              onChange={(e) => setUnidad(e.target.value.toUpperCase())}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 uppercase focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stock referencial
            </label>
            <input
              type="number"
              step="1"
              value={stockInput}
              onChange={(e) => setStockInput(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Garantía
            </label>
            <input
              type="text"
              value={garantia}
              onChange={(e) => setGarantia(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tiempo entrega
            </label>
            <input
              type="text"
              value={tiempoEntrega}
              onChange={(e) => setTiempoEntrega(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Especificaciones técnicas e incluye
          </label>
          <textarea
            rows={2}
            value={incluyeEspecificaciones}
            onChange={(e) => setIncluyeEspecificaciones(e.target.value)}
            placeholder="Alcance técnico, accesorios incluidos, certificaciones NFPA/ISO..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-9">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL de fotografía del equipo (opcional)
            </label>
            <input
              type="url"
              value={fotoUrl}
              onChange={(e) => {
                setFotoUrl(e.target.value);
                setFotoError(false);
              }}
              placeholder="https://..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3 flex items-center justify-end">
            <div className="h-14 w-20 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
              {fotoUrl && !fotoError ? (
                <img
                  src={fotoUrl}
                  alt={nombre || 'Vista previa'}
                  onError={() => setFotoError(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <ImageOff className="h-4 w-4 text-slate-400" />
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="h-4 w-4 text-indigo-600 shrink-0" />
            <div>
              <span className="text-xs font-semibold text-slate-900 block">
                Publicar en Vitrina Pública (catalogo.igcintegra.com)
              </span>
              <span className="text-[11px] text-slate-500">
                {Number(precioInput) > 0
                  ? `Se mostrará con precio público ${formatUSD(precioInput)}`
                  : 'Se mostrará con etiqueta «Bajo cotización» (sin exponer $0.00)'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge variant={publicado ? 'success' : 'neutral'}>
              {publicado ? 'Publicado' : 'Interno'}
            </Badge>
            <button
              type="button"
              role="switch"
              aria-checked={publicado}
              onClick={() => setPublicado((prev) => !prev)}
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
                publicado ? 'bg-indigo-600' : 'bg-slate-300'
              )}
            >
              <span
                className={cn(
                  'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                  publicado ? 'translate-x-4' : 'translate-x-0'
                )}
              />
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
