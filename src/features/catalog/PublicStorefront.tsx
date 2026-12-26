import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Clock,
  Minus,
  Package,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Trash2
} from 'lucide-react';
import { db } from '../../config/firebase';
import { formatUSD } from '../../domain/finance/formatters';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Skeleton
} from '../../shared/ui';
import {
  buildPublicQuoteRequestPayload,
  type PublicCatalogProduct,
  type PublicQuoteRequestForm,
  type PublicQuoteRequestPayload,
  type PublicRequestCartItem,
  type PublicStoreSettings
} from './publicStorefrontModel';

const DEFAULT_SETTINGS: PublicStoreSettings = {
  tituloVitrina: 'Catálogo Corporativo de Equipos e Ingeniería',
  subtituloVitrina:
    'Suministro clínico, industrial y comercial con respaldo técnico IGC INTEGRA, C.A.',
  mostrarPrecios: true,
  telefonoWhatsApp: ''
};

export function PublicStorefront() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PublicCatalogProduct[]>([]);
  const [settings, setSettings] =
    useState<PublicStoreSettings>(DEFAULT_SETTINGS);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [cart, setCart] = useState<PublicRequestCartItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] =
    useState<PublicQuoteRequestPayload | null>(null);

  const [form, setForm] = useState<PublicQuoteRequestForm>({
    nombreContacto: '',
    clinicaEmpresa: '',
    rifCliente: '',
    direccionFiscal: '',
    telefonoContacto: '',
    cargoContacto: '',
    observaciones: ''
  });

  useEffect(() => {
    let active = true;

    async function fetchStorefront() {
      setLoading(true);
      try {
        const [productsSnap, configSnap] = await Promise.all([
          getDocs(collection(db, 'catalogo_publico')),
          getDoc(doc(db, 'igc_public_config', 'catalogo_settings')).catch(
            () => null
          )
        ]);

        if (!active) return;

        const list: PublicCatalogProduct[] = [];
        productsSnap.forEach((d) => {
          const raw = d.data() || {};
          if (raw.publicado === false) return;
          list.push({
            id: d.id,
            codigo: String(raw.codigo || d.id).trim().toUpperCase(),
            nombre: String(raw.nombre || 'Equipo Corporativo').trim(),
            marcaModelo: String(raw.marcaModelo || '').trim(),
            categoria: String(raw.categoria || 'General').trim(),
            incluyeEspecificaciones: String(
              raw.incluyeEspecificaciones || ''
            ).trim(),
            unidad: String(raw.unidad || 'UND').trim().toUpperCase(),
            garantia: String(raw.garantia || '12 Meses').trim(),
            tiempoEntrega: String(raw.tiempoEntrega || 'Consultar').trim(),
            stockDisponible: Number(raw.stockDisponible ?? 0) || 0,
            precioVentaUSD: Number(raw.precioVentaUSD ?? 0) || 0,
            fotoUrl: String(raw.fotoUrl || '').trim(),
            publicado: true,
            updatedAt: String(raw.updatedAt || '')
          });
        });

        list.sort((a, b) => a.nombre.localeCompare(b.nombre));
        setItems(list);

        if (configSnap && configSnap.exists()) {
          const cfg = configSnap.data() || {};
          setSettings({
            tituloVitrina: String(
              cfg.tituloVitrina || DEFAULT_SETTINGS.tituloVitrina
            ),
            subtituloVitrina: String(
              cfg.subtituloVitrina || DEFAULT_SETTINGS.subtituloVitrina
            ),
            mostrarPrecios: cfg.mostrarPrecios !== false,
            telefonoWhatsApp: String(cfg.telefonoWhatsApp || '')
          });
        }
      } catch {
        toast.error(
          'No fue posible cargar el catálogo digital en este momento.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchStorefront();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      if (it.categoria) set.add(it.categoria);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (category !== 'ALL' && it.categoria !== category) return false;
      if (q) {
        const txt = [
          it.codigo,
          it.nombre,
          it.marcaModelo,
          it.categoria,
          it.incluyeEspecificaciones
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [items, category, search]);

  const totalUnitsInCart = useMemo(
    () => cart.reduce((acc, c) => acc + c.cantidad, 0),
    [cart]
  );

  const qtyByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(c.codigo, c.cantidad);
    }
    return map;
  }, [cart]);

  const addToRequest = (product: PublicCatalogProduct) => {
    const visiblePrice =
      settings.mostrarPrecios && product.precioVentaUSD > 0
        ? product.precioVentaUSD
        : 0;

    setSubmittedOrder(null);
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.codigo === product.codigo);
      if (idx >= 0) {
        return prev.map((entry, i) =>
          i === idx ? { ...entry, cantidad: entry.cantidad + 1 } : entry
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          codigo: product.codigo,
          nombre: product.nombre,
          marcaModelo: product.marcaModelo,
          unidad: product.unidad,
          cantidad: 1,
          precioVentaUSD: visiblePrice,
          precioUnitarioOfertaUSD: visiblePrice
        }
      ];
    });
    toast.success(`${product.nombre} agregado a tu solicitud.`);
  };

  const adjustQty = (codigo: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.codigo === codigo ? { ...c, cantidad: c.cantidad + delta } : c
        )
        .filter((c) => c.cantidad > 0)
    );
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || cart.length === 0) return;

    setSubmitting(true);
    try {
      const payload = buildPublicQuoteRequestPayload(form, cart);
      await setDoc(
        doc(db, 'solicitudes_catalogo_publico', payload.id),
        payload
      );
      setSubmittedOrder(payload);
      setCart([]);
      toast.success(
        `Solicitud ${payload.codigoOferta} recibida por IGC INTEGRA, C.A.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la solicitud de cotización.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsAppHref = (phoneRaw: string, orderCode?: string): string => {
    let digits = phoneRaw.replace(/\D/g, '');
    if (digits.startsWith('0')) {
      digits = `58${digits.slice(1)}`;
    }
    const msg = orderCode
      ? `Hola IGC INTEGRA, C.A. He registrado la solicitud web ${orderCode} y deseo recibir la propuesta formal.`
      : 'Hola IGC INTEGRA, C.A. Deseo consultar disponibilidad en su catálogo digital.';
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-5 pb-12">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Badge variant="indigo">Vitrina Comercial B2B</Badge>
              <span className="text-xs font-medium text-slate-500">
                IGC INTEGRA, C.A. · RIF J-507899632
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {settings.tituloVitrina}
            </h1>
            {settings.subtituloVitrina && (
              <p className="text-xs sm:text-sm text-slate-500">
                {settings.subtituloVitrina}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {settings.telefonoWhatsApp && (
              <a
                href={buildWhatsAppHref(settings.telefonoWhatsApp)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Phone className="h-3.5 w-3.5 text-emerald-600" />
                <span>Contacto directo</span>
              </a>
            )}

            <Button
              variant="primary"
              size="md"
              leftIcon={<ShoppingBag className="h-4 w-4" />}
              onClick={() => setDrawerOpen(true)}
            >
              Mi Solicitud ({totalUnitsInCart})
            </Button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar equipo, código, marca o aplicación técnica..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <select
            aria-label="Filtrar categoría pública"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 max-w-xs rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL">Todas las líneas ({items.length})</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="p-4 space-y-3">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-8 w-full" />
            </Card>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No se encontraron equipos publicados con ese filtro"
          description="Prueba con otro término de búsqueda o comunícate con nuestro departamento de ingeniería comercial para requerimientos especiales."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((product) => {
            const showPrice =
              settings.mostrarPrecios && Number(product.precioVentaUSD) > 0;
            const currentQty = qtyByCode.get(product.codigo) ?? 0;
            const hasValidPhoto =
              Boolean(product.fotoUrl) && !brokenImages[product.id];

            return (
              <Card
                key={product.id}
                className="p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  {hasValidPhoto && (
                    <div className="h-40 w-full rounded-lg border border-slate-100 bg-slate-50/70 flex items-center justify-center overflow-hidden p-2">
                      <img
                        src={product.fotoUrl}
                        alt={product.nombre}
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [product.id]: true
                          }))
                        }
                        className="h-full w-full object-contain"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-600 tabular-nums whitespace-nowrap">
                        {product.codigo}
                      </span>
                      <Badge variant="neutral">{product.categoria}</Badge>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {product.nombre}
                    </h3>

                    {product.marcaModelo && (
                      <p className="text-xs font-medium text-slate-600">
                        {product.marcaModelo}
                      </p>
                    )}

                    {product.incluyeEspecificaciones && (
                      <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed pt-1">
                        {product.incluyeEspecificaciones}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {product.garantia}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {product.tiempoEntrega}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      {showPrice ? (
                        <div>
                          <span className="text-base font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatUSD(product.precioVentaUSD)}
                          </span>
                          <span className="text-[11px] text-slate-500 ml-1">
                            / {product.unidad}
                          </span>
                        </div>
                      ) : (
                        <Badge variant="indigo">Bajo cotización</Badge>
                      )}
                    </div>

                    <Button
                      variant={currentQty > 0 ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => addToRequest(product)}
                    >
                      {currentQty > 0
                        ? `En solicitud (${currentQty})`
                        : 'Agregar a solicitud'}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        size="lg"
        title="Solicitud de Cotización Corporativa"
        description="Recibirás una propuesta formal de IGC INTEGRA, C.A. adaptada a tu requerimiento."
      >
        {submittedOrder ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-center space-y-3">
            <CheckCircle2 className="h-9 w-9 text-emerald-600 mx-auto" />
            <h4 className="text-sm font-bold text-slate-900">
              Solicitud registrada con éxito
            </h4>
            <p className="text-xs text-slate-600">
              Código de seguimiento:{' '}
              <strong className="text-slate-900 tabular-nums">
                {submittedOrder.codigoOferta}
              </strong>
            </p>
            <p className="text-xs text-slate-500">
              Nuestro equipo de ingeniería comercial validará disponibilidad y condiciones para responderte a la brevedad.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              {settings.telefonoWhatsApp && (
                <a
                  href={buildWhatsAppHref(
                    settings.telefonoWhatsApp,
                    submittedOrder.codigoOferta
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Notificar por WhatsApp
                </a>
              )}
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setSubmittedOrder(null);
                  setDrawerOpen(false);
                }}
              >
                Seguir explorando
              </Button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" />}
            title="Tu solicitud aún no tiene equipos"
            description="Agrega uno o más productos desde la vitrina para solicitar tu cotización formal."
          />
        ) : (
          <form onSubmit={handleSubmitRequest} className="space-y-4 text-xs">
            <div className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Equipos seleccionados ({cart.length})
              </h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {cart.map((entry) => (
                  <div
                    key={entry.codigo}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-indigo-600 tabular-nums">
                        {entry.codigo}
                      </span>
                      <p className="font-semibold text-slate-900 truncate">
                        {entry.nombre}
                      </p>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {Number(entry.precioVentaUSD) > 0
                          ? formatUSD(entry.precioVentaUSD)
                          : 'Bajo cotización'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Disminuir cantidad"
                        onClick={() => adjustQty(entry.codigo, -1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-8 text-center font-bold text-slate-900 tabular-nums">
                        {entry.cantidad}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar cantidad"
                        onClick={() => adjustQty(entry.codigo, 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Quitar ítem"
                        onClick={() =>
                          setCart((prev) =>
                            prev.filter((x) => x.codigo !== entry.codigo)
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <h4 className="font-semibold text-slate-800">
                Datos de contacto corporativo
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Clínica / Empresa *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.clinicaEmpresa || ''}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, clinicaEmpresa: e.target.value }))
                    }
                    placeholder="Razón social o institución"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    RIF
                  </label>
                  <input
                    type="text"
                    value={form.rifCliente || ''}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        rifCliente: e.target.value.toUpperCase()
                      }))
                    }
                    placeholder="J-00000000-0"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 uppercase tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Persona de contacto *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nombreContacto}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, nombreContacto: e.target.value }))
                    }
                    placeholder="Nombre y apellido"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.telefonoContacto || ''}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        telefonoContacto: e.target.value
                      }))
                    }
                    placeholder="0414-0000000"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cargo / Departamento
                  </label>
                  <input
                    type="text"
                    value={form.cargoContacto || ''}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, cargoContacto: e.target.value }))
                    }
                    placeholder="Compras / Ingeniería"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ciudad / Dirección
                  </label>
                  <input
                    type="text"
                    value={form.direccionFiscal || ''}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        direccionFiscal: e.target.value
                      }))
                    }
                    placeholder="Caracas, Distrito Capital"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notas o especificaciones adicionales
                </label>
                <textarea
                  rows={2}
                  value={form.observaciones || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, observaciones: e.target.value }))
                  }
                  placeholder="Requerimientos de instalación, urgencia o alcance..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              type="submit"
              loading={submitting}
              className="w-full"
              leftIcon={<Send className="h-4 w-4" />}
            >
              Enviar solicitud de cotización
            </Button>
          </form>
        )}
      </Drawer>
    </div>
  );
}

export default PublicStorefront;
