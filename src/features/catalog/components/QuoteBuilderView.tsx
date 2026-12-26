import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import {
  fromMinorUnits,
  hoyCaracasISO,
  toMinorUnits
} from '../../../domain/finance/treasuryMath.js';
import { cn } from '../../../shared/lib/cn';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal
} from '../../../shared/ui';
import {
  saveQuoteToMasterPortfolio,
  type CatalogUserIdentity
} from '../catalogService';
import {
  calcQuoteProfitability,
  computeProductUnitCostUsd,
  filterCatalogProducts,
  type InternalCatalogProduct,
  type QuoteBuilderLineItem
} from '../catalogViewModel';
import {
  QuotePrintModal,
  type QuoteClientMetadata
} from './QuotePrintModal';

export interface QuoteBuilderViewProps {
  products: InternalCatalogProduct[];
  categories: string[];
  cartItems: QuoteBuilderLineItem[];
  onCartItemsChange: React.Dispatch<
    React.SetStateAction<QuoteBuilderLineItem[]>
  >;
  clientMeta: QuoteClientMetadata;
  onClientMetaChange: React.Dispatch<
    React.SetStateAction<QuoteClientMetadata>
  >;
  canSaveToPortfolio: boolean;
  usuarioActivo: CatalogUserIdentity | null;
  onQuoteSaved?: () => void;
}

const CATALOG_PAGE_SIZE = 16;

function computeLineTotal(item: QuoteBuilderLineItem): number {
  try {
    const unitCents = toMinorUnits(item.precioUnitarioOfertaUSD || 0);
    const qtyScaled = BigInt(Math.round((Number(item.cantidad) || 0) * 10_000));
    return fromMinorUnits(
      Number((BigInt(unitCents) * qtyScaled + 5_000n) / 10_000n)
    );
  } catch {
    return 0;
  }
}

export function QuoteBuilderView({
  products,
  categories,
  cartItems,
  onCartItemsChange,
  clientMeta,
  onClientMetaChange,
  canSaveToPortfolio,
  usuarioActivo,
  onQuoteSaved
}: QuoteBuilderViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [hideNoPrice, setHideNoPrice] = useState(true);
  const [page, setPage] = useState(0);

  const [discountInput, setDiscountInput] = useState('0');
  const [aplicaIva, setAplicaIva] = useState(true);
  const [showPhotos, setShowPhotos] = useState(true);

  const [printOpen, setPrintOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [savingQuote, setSavingQuote] = useState(false);

  const filteredCatalog = useMemo(
    () =>
      filterCatalogProducts(products, {
        search,
        category,
        status: hideNoPrice ? 'WITH_PRICE' : 'ALL'
      }),
    [products, search, category, hideNoPrice]
  );

  useEffect(() => {
    setPage(0);
  }, [search, category, hideNoPrice]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE)
  );
  const visibleCatalog = useMemo(
    () =>
      filteredCatalog.slice(
        page * CATALOG_PAGE_SIZE,
        (page + 1) * CATALOG_PAGE_SIZE
      ),
    [filteredCatalog, page]
  );

  const profitability = useMemo(
    () => calcQuoteProfitability(cartItems, discountInput, aplicaIva),
    [cartItems, discountInput, aplicaIva]
  );

  const handleAddProduct = (prod: InternalCatalogProduct) => {
    const unitCost = computeProductUnitCostUsd(prod);
    const unitPrice = Number(prod.precioVentaUSD || 0);

    onCartItemsChange((prev) => {
      const existingIdx = prev.findIndex((it) => it.codigo === prod.codigo);
      if (existingIdx >= 0) {
        return prev.map((it, idx) =>
          idx === existingIdx ? { ...it, cantidad: it.cantidad + 1 } : it
        );
      }
      return [
        ...prev,
        {
          id: prod.id,
          codigo: prod.codigo,
          nombre: prod.nombre,
          marcaModelo: prod.marcaModelo || '',
          categoria: prod.categoria,
          incluyeEspecificaciones: prod.incluyeEspecificaciones || '',
          unidad: prod.unidad || 'UND',
          garantia: prod.garantia || '12 Meses',
          tiempoEntrega: prod.tiempoEntrega || 'Consultar',
          fotoUrl: prod.fotoUrl || '',
          cantidad: 1,
          precioUnitarioOfertaUSD: unitPrice,
          precioCatalogoOriginalUSD: unitPrice,
          costoCompraUSD: Number(prod.costoCompraUSD ?? 0),
          costoFleteUSD: Number(prod.costoFleteUSD ?? 0),
          costoUnitarioUSD: unitCost
        }
      ];
    });
  };

  const handleUpdateQuantity = (id: string, rawQty: string) => {
    const parsed = Number(rawQty);
    const safeQty = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    onCartItemsChange((prev) =>
      prev.map((it) => (it.id === id ? { ...it, cantidad: safeQty } : it))
    );
  };

  const handleUpdateUnitPrice = (id: string, rawPrice: string) => {
    const parsed = Number(rawPrice);
    const safePrice = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    onCartItemsChange((prev) =>
      prev.map((it) =>
        it.id === id ? { ...it, precioUnitarioOfertaUSD: safePrice } : it
      )
    );
  };

  const handleRestoreCatalogPrices = () => {
    onCartItemsChange((prev) =>
      prev.map((it) => ({
        ...it,
        precioUnitarioOfertaUSD: it.precioCatalogoOriginalUSD
      }))
    );
    setDiscountInput('0');
    toast.success('Precios unitarios restaurados a los valores del catálogo.');
  };

  const handleSaveToMasterPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingQuote || cartItems.length === 0) return;

    setSavingQuote(true);
    try {
      const saved = await saveQuoteToMasterPortfolio(
        {
          codigo: clientMeta.codigo,
          fechaEmision: clientMeta.fechaEmision || hoyCaracasISO(),
          clienteNombre: clientMeta.clienteNombre,
          clienteRif: clientMeta.clienteRif,
          atencionA: clientMeta.atencionA,
          cargoAtencion: clientMeta.cargoAtencion,
          telefonoCliente: clientMeta.telefonoCliente,
          direccionFiscal: clientMeta.direccionFiscal,
          titulo: clientMeta.titulo,
          condicionPago: clientMeta.condicionPago,
          validezDias: clientMeta.validezDias,
          garantiaGeneral: clientMeta.garantiaGeneral,
          tiempoEntregaGeneral: clientMeta.tiempoEntregaGeneral,
          discountUsd: discountInput,
          aplicaIva,
          notas: clientMeta.notas,
          items: cartItems
        },
        usuarioActivo
      );

      onClientMetaChange((prev) => ({ ...prev, codigo: saved.codigo }));
      toast.success(
        `Cotización ${saved.codigo} guardada en Cartera Maestra (VENTA_EQUIPOS).`
      );
      setSaveModalOpen(false);
      onQuoteSaved?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la cotización en Cartera Maestra.'
      );
    } finally {
      setSavingQuote(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card className="xl:col-span-7 overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar equipo por SKU, nombre o marca..."
                  className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={hideNoPrice}
                  onChange={(e) => setHideNoPrice(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Ocultar sin precio
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Filtrar por categoría"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-8 max-w-sm rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="ALL">Todas las categorías</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                {filteredCatalog.length} equipos disponibles
              </span>
            </div>
          </div>

          {visibleCatalog.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Sin equipos para este criterio"
                description={
                  hideNoPrice
                    ? 'Desmarca «Ocultar sin precio» si deseas cotizar equipos bajo consulta asignándoles precio manual.'
                    : 'Ajusta el término de búsqueda o la categoría seleccionada.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleCatalog.map((prod) => {
                const hasPrice = Number(prod.precioVentaUSD) > 0;
                return (
                  <div
                    key={prod.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {prod.codigo}
                        </span>
                        {prod.marcaModelo && (
                          <span className="text-[11px] text-slate-500 truncate">
                            · {prod.marcaModelo}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-800 truncate">
                        {prod.nombre}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        Entrega: {prod.tiempoEntrega || 'Consultar'} ·{' '}
                        {prod.categoria}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right whitespace-nowrap">
                        {hasPrice ? (
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {formatUSD(prod.precioVentaUSD)}
                          </span>
                        ) : (
                          <Badge variant="warning">Bajo cotización</Badge>
                        )}
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() => handleAddProduct(prod)}
                      >
                        Agregar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredCatalog.length > CATALOG_PAGE_SIZE && (
            <div className="border-t border-slate-200 bg-slate-50/50 px-4 py-2 flex items-center justify-between text-xs text-slate-600">
              <span className="tabular-nums whitespace-nowrap">
                Pág. {page + 1} / {totalPages}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === 0}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Ant.
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page + 1 >= totalPages}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setPage((p) => Math.min(totalPages - 1, p + 1))
                  }
                >
                  Sig.
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-5 p-4 space-y-4">
          <div
            className={cn(
              'rounded-xl border p-3.5 space-y-2',
              profitability.isBelowCost
                ? 'border-rose-300 bg-rose-50/90 text-rose-950'
                : 'border-indigo-200 bg-indigo-50/50 text-slate-900'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {profitability.isBelowCost ? (
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                )}
                <span className="text-xs font-semibold">
                  Escudo Privado de Rentabilidad (Solo Interno)
                </span>
              </div>
              <Badge
                variant={profitability.isBelowCost ? 'danger' : 'indigo'}
              >
                Confidencial
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div className="rounded-lg bg-white/90 border border-slate-200/80 px-2.5 py-1.5">
                <span className="text-[11px] text-slate-500 block">
                  Costo + Flete
                </span>
                <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                  {formatUSD(profitability.costoTotalUsd)}
                </strong>
              </div>

              <div className="rounded-lg bg-white/90 border border-slate-200/80 px-2.5 py-1.5">
                <span className="text-[11px] text-slate-500 block">
                  Ganancia Neta (s/IVA)
                </span>
                <strong
                  className={cn(
                    'tabular-nums whitespace-nowrap',
                    profitability.isBelowCost
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  )}
                >
                  {formatUSD(profitability.gananciaNetaUsd, { showSign: true })}
                </strong>
              </div>

              <div className="rounded-lg bg-white/90 border border-slate-200/80 px-2.5 py-1.5">
                <span className="text-[11px] text-slate-500 block">
                  Markup s/costo
                </span>
                <strong
                  className={cn(
                    'tabular-nums whitespace-nowrap',
                    profitability.isBelowCost
                      ? 'text-rose-600'
                      : 'text-indigo-700'
                  )}
                >
                  {profitability.markupPct !== null
                    ? `${profitability.markupPct.toFixed(1)}%`
                    : '—'}
                </strong>
              </div>

              <div className="rounded-lg bg-white/90 border border-slate-200/80 px-2.5 py-1.5">
                <span className="text-[11px] text-slate-500 block">
                  Margen real s/venta
                </span>
                <strong
                  className={cn(
                    'tabular-nums whitespace-nowrap',
                    profitability.isBelowCost
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  )}
                >
                  {profitability.realMarginPct !== null
                    ? `${profitability.realMarginPct.toFixed(2)}%`
                    : '—'}
                </strong>
              </div>
            </div>

            {profitability.isBelowCost && (
              <p className="text-xs font-semibold text-rose-700 pt-0.5">
                El descuento supera el margen: venta por debajo del costo.
              </p>
            )}
          </div>

          {cartItems.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="h-5 w-5" />}
              title="Cotización B2B vacía"
              description="Selecciona equipos en el listado izquierdo o carga una solicitud entrante desde la pestaña Solicitudes Web."
              className="py-8"
            />
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-indigo-700 tabular-nums">
                        {item.codigo}
                      </span>
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.nombre}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Quitar ${item.nombre}`}
                      onClick={() =>
                        onCartItemsChange((prev) =>
                          prev.filter((x) => x.id !== item.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 items-center text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block">
                        Cant. ({item.unidad})
                      </span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={item.cantidad}
                        onChange={(e) =>
                          handleUpdateQuantity(item.id, e.target.value)
                        }
                        className="h-7 w-full rounded border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">
                        Unitario USD
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.precioUnitarioOfertaUSD}
                        onChange={(e) =>
                          handleUpdateUnitPrice(item.id, e.target.value)
                        }
                        className="h-7 w-full rounded border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 block">
                        Partida
                      </span>
                      <strong className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatUSD(computeLineTotal(item))}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <label className="font-medium text-slate-600 whitespace-nowrap">
                Descuento global USD
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="h-8 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-right text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={aplicaIva}
                  onChange={(e) => setAplicaIva(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                Aplicar IVA 16%
              </label>

              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPhotos}
                  onChange={(e) => setShowPhotos(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                Mostrar fotos en PDF
              </label>
            </div>

            <div className="border-t border-slate-100 pt-2 space-y-1 tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal neto s/IVA:</span>
                <span className="font-semibold text-slate-900">
                  {formatUSD(profitability.ventaNetaSinIvaUsd)}
                </span>
              </div>
              {aplicaIva && (
                <div className="flex justify-between text-slate-600">
                  <span>IVA 16%:</span>
                  <span>{formatUSD(profitability.ivaUsd)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Total Oferta USD:</span>
                <span>{formatUSD(profitability.totalConIvaUsd)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={cartItems.length === 0}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleRestoreCatalogPrices}
            >
              Restaurar precios
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={cartItems.length === 0}
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => setPrintOpen(true)}
            >
              Vista previa / PDF
            </Button>

            {canSaveToPortfolio && (
              <Button
                variant="primary"
                size="sm"
                disabled={cartItems.length === 0}
                leftIcon={<Save className="h-3.5 w-3.5" />}
                onClick={() => setSaveModalOpen(true)}
              >
                Guardar en Cartera Maestra
              </Button>
            )}
          </div>
        </Card>
      </div>

      <QuotePrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        clientMeta={clientMeta}
        items={cartItems}
        profitability={profitability}
        aplicaIva={aplicaIva}
        showPhotos={showPhotos}
      />

      <Modal
        open={saveModalOpen}
        onOpenChange={setSaveModalOpen}
        size="md"
        title="Formalizar propuesta en Cartera Maestra"
        description="Se guardará como VENTA_EQUIPOS en presupuestos_maestro quedando disponible en Comercial y SENIAT."
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={savingQuote}
              onClick={() => setSaveModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="save-b2b-quote-form"
              loading={savingQuote}
            >
              Confirmar y guardar
            </Button>
          </>
        }
      >
        <form
          id="save-b2b-quote-form"
          onSubmit={handleSaveToMasterPortfolio}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Código oferta (opcional = auto)
              </label>
              <input
                type="text"
                value={clientMeta.codigo}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    codigo: e.target.value.toUpperCase()
                  }))
                }
                placeholder="Auto COT-YYYYMMDD-XXXX"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-bold uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Fecha emisión
              </label>
              <input
                type="date"
                required
                value={clientMeta.fechaEmision}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    fechaEmision: e.target.value
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Cliente / Razón social *
              </label>
              <input
                type="text"
                required
                value={clientMeta.clienteNombre}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    clienteNombre: e.target.value
                  }))
                }
                placeholder="Clínica o Empresa..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-medium focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                RIF Cliente
              </label>
              <input
                type="text"
                value={clientMeta.clienteRif}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    clienteRif: e.target.value.toUpperCase()
                  }))
                }
                placeholder="J-00000000-0"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Título / Objeto de la oferta *
            </label>
            <input
              type="text"
              required
              value={clientMeta.titulo}
              onChange={(e) =>
                onClientMetaChange((p) => ({ ...p, titulo: e.target.value }))
              }
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Atención a
              </label>
              <input
                type="text"
                value={clientMeta.atencionA}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    atencionA: e.target.value
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Condición de pago
              </label>
              <input
                type="text"
                value={clientMeta.condicionPago}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    condicionPago: e.target.value
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Validez oferta
              </label>
              <input
                type="text"
                value={clientMeta.validezDias}
                onChange={(e) =>
                  onClientMetaChange((p) => ({
                    ...p,
                    validezDias: e.target.value
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </form>
      </Modal>
    </>
  );
}
