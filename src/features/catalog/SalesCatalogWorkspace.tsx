import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  Copy,
  ExternalLink,
  Globe,
  Inbox,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Save
} from 'lucide-react';
import { formatUSD } from '../../domain/finance/formatters';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { cn } from '../../shared/lib/cn';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  KpiCard,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shared/ui';
import {
  exportCatalogToExcel,
  importCatalogFromExcel
} from './catalogExcel';
import {
  batchUpsertImportedProducts,
  getInternalCatalog,
  getPublicQuoteRequests,
  getPublicStoreConfig,
  savePublicStoreConfig,
  syncAllPublishedToPublic,
  toggleProductPublicStatus,
  type CatalogUserIdentity
} from './catalogService';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  canUserDeleteCatalogProduct,
  canUserWriteCatalog,
  computeCatalogKpis,
  filterCatalogProducts,
  recalculatePublicRequestAgainstCatalog,
  sanitizeCatalogTab,
  type CatalogFilterCriteria,
  type CatalogWorkspaceTab,
  type InternalCatalogProduct,
  type PublicQuoteRequestRecord,
  type PublicStoreSettings,
  type QuoteBuilderLineItem
} from './catalogViewModel';
import { CatalogSheetTable } from './components/CatalogSheetTable';
import { ProductFormModal } from './components/ProductFormModal';
import { PublicRequestsPanel } from './components/PublicRequestsPanel';
import { QuoteBuilderView } from './components/QuoteBuilderView';
import type { QuoteClientMetadata } from './components/QuotePrintModal';

export interface SalesCatalogWorkspaceProps {
  usuarioActivo?: CatalogUserIdentity | null;
  esCEO?: boolean;
  sedeActiva?: { id?: string; nombre?: string } | null;
}

export function SalesCatalogWorkspace({
  usuarioActivo = null,
  esCEO = false
}: SalesCatalogWorkspaceProps) {
  const canWriteCatalog = canUserWriteCatalog(usuarioActivo?.rol, esCEO);
  const canDeleteProduct = canUserDeleteCatalogProduct(
    usuarioActivo?.rol,
    esCEO
  );
  const canSaveQuotes =
    canWriteCatalog || usuarioActivo?.rol === 'CONTADORA_SENIAT';

  const [activeTab, setActiveTab] = useUrlState<CatalogWorkspaceTab>(
    'ctab',
    'cotizador',
    { sanitize: sanitizeCatalogTab }
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [syncingPublic, setSyncingPublic] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const [products, setProducts] = useState<InternalCatalogProduct[]>([]);
  const [webRequests, setWebRequests] = useState<PublicQuoteRequestRecord[]>(
    []
  );
  const [storeConfig, setStoreConfig] = useState<PublicStoreSettings>({
    tituloVitrina: 'Catálogo Corporativo de Equipos e Ingeniería',
    subtituloVitrina:
      'Suministro clínico, industrial y comercial con respaldo técnico IGC INTEGRA, C.A.',
    mostrarPrecios: true,
    telefonoWhatsApp: ''
  });

  const [sheetFilters, setSheetFilters] = useState<CatalogFilterCriteria>({
    search: '',
    category: 'ALL',
    status: 'ALL'
  });

  const [cartItems, setCartItems] = useState<QuoteBuilderLineItem[]>([]);
  const [clientMeta, setClientMeta] = useState<QuoteClientMetadata>(() => ({
    codigo: '',
    fechaEmision: hoyCaracasISO(),
    clienteNombre: '',
    clienteRif: '',
    atencionA: '',
    cargoAtencion: '',
    telefonoCliente: '',
    direccionFiscal: '',
    titulo: 'Suministro y Venta de Equipos Corporativos',
    condicionPago: '50% Anticipo con Orden de Compra, 50% contra entrega',
    validezDias: '5 días hábiles',
    garantiaGeneral: '12 Meses contra defectos de fabricación',
    tiempoEntregaGeneral: 'Inmediata salvo venta previa',
    notas: ''
  }));

  const [productModal, setProductModal] = useState<{
    open: boolean;
    product: InternalCatalogProduct | null;
  }>({ open: false, product: null });

  const loadWorkspace = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [catalogList, requestsList, publicCfg] = await Promise.all([
        getInternalCatalog(),
        getPublicQuoteRequests().catch(() => []),
        getPublicStoreConfig().catch(() => null)
      ]);

      setProducts(catalogList);
      setWebRequests(requestsList);
      if (publicCfg) setStoreConfig(publicCfg);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Error cargando el catálogo comercial.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_PRODUCT_CATEGORIES);
    for (const p of products) {
      if (p.categoria) set.add(p.categoria);
    }
    return Array.from(set);
  }, [products]);

  const kpis = useMemo(
    () => computeCatalogKpis(products, webRequests),
    [products, webRequests]
  );

  const filteredSheetProducts = useMemo(
    () => filterCatalogProducts(products, sheetFilters),
    [products, sheetFilters]
  );

  const publishedProducts = useMemo(
    () => products.filter((p) => p.publicado === true),
    [products]
  );

  const resolvePublicUrl = () => {
    if (typeof window === 'undefined') return 'https://catalogo.igcintegra.com';
    const host = window.location.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return `${window.location.origin}/?catalogo=publico`;
    }
    return 'https://catalogo.igcintegra.com';
  };

  const handleCopyPublicLink = async () => {
    const url = resolvePublicUrl();
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Enlace copiado: ${url}`);
    } catch {
      toast.info(`Enlace de Vitrina Pública: ${url}`);
    }
  };

  const handleImportExcel = async (file: File) => {
    if (!canWriteCatalog || importingExcel) return;
    setImportingExcel(true);
    try {
      const { parsedProducts, skippedRows } = await importCatalogFromExcel(file);
      const { upsertedCount } = await batchUpsertImportedProducts(
        products,
        parsedProducts,
        usuarioActivo
      );
      toast.success(
        `Sábana importada: ${upsertedCount} equipos sincronizados${
          skippedRows > 0 ? ` (${skippedRows} filas vacías omitidas)` : ''
        }.`
      );
      await loadWorkspace(true);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo importar el archivo Excel.'
      );
    } finally {
      setImportingExcel(false);
    }
  };

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      await exportCatalogToExcel(filteredSheetProducts, true);
      toast.success('Sábana de catálogo exportada.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar la sábana.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const handleSyncAllPublic = async () => {
    if (!canWriteCatalog || syncingPublic) return;
    setSyncingPublic(true);
    try {
      const { syncedCount, removedCount } =
        await syncAllPublishedToPublic(products);
      toast.success(
        `Vitrina sincronizada: ${syncedCount} publicados${
          removedCount > 0 ? ` · ${removedCount} retirados` : ''
        }.`
      );
      await loadWorkspace(true);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar la vitrina pública.'
      );
    } finally {
      setSyncingPublic(false);
    }
  };

  const handleTogglePublish = async (product: InternalCatalogProduct) => {
    if (!canWriteCatalog) return;
    const next = !product.publicado;
    try {
      await toggleProductPublicStatus(product, next, usuarioActivo);
      toast.success(
        next
          ? `${product.codigo} publicado en Vitrina Pública.`
          : `${product.codigo} retirado de Vitrina Pública.`
      );
      await loadWorkspace(true);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo cambiar el estado de publicación.'
      );
    }
  };

  const handleLoadRequestIntoBuilder = (req: PublicQuoteRequestRecord) => {
    const { recalculatedItems, matchedCount, unmatchedCodes } =
      recalculatePublicRequestAgainstCatalog(req, products);

    setCartItems(recalculatedItems);
    setClientMeta((prev) => ({
      ...prev,
      codigo: '',
      fechaEmision: hoyCaracasISO(),
      clienteNombre: req.clienteNombre || '',
      clienteRif:
        req.clienteRif && req.clienteRif !== 'POR CONFIRMAR'
          ? req.clienteRif
          : '',
      atencionA: req.atencionA || '',
      cargoAtencion: req.cargoAtencion || '',
      telefonoCliente: req.telefonoCliente || '',
      direccionFiscal: req.direccionFiscal || '',
      titulo: `Cotización en respuesta a ${req.codigoOferta}`
    }));
    setActiveTab('cotizador');

    if (unmatchedCodes.length > 0) {
      toast.warning(
        `${matchedCount} ítems recalculados con costos y precios internos. Códigos no encontrados: ${unmatchedCodes.join(
          ', '
        )}.`
      );
    } else {
      toast.success(
        `${matchedCount} ítems recalculados contra precios y costos reales del catálogo interno.`
      );
    }
  };

  const handleSaveStoreConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteCatalog || savingConfig) return;
    setSavingConfig(true);
    try {
      const saved = await savePublicStoreConfig(storeConfig);
      setStoreConfig(saved);
      toast.success('Configuración de Vitrina Pública guardada.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la configuración pública.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ventas y Catálogo"
        subtitle={`${kpis.totalProducts} productos en catálogo · ${kpis.publishedCount} en vitrina pública`}
        badge={
          !canWriteCatalog ? (
            <Badge variant="neutral">
              <Lock className="h-3 w-3" />
              Solo lectura
            </Badge>
          ) : undefined
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => void handleCopyPublicLink()}
            >
              Copiar enlace Vitrina
            </Button>

            <Button
              variant="ghost"
              size="sm"
              leftIcon={
                <RefreshCw
                  className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
                />
              }
              onClick={() => void loadWorkspace(true)}
            >
              Actualizar
            </Button>

            {canWriteCatalog && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setProductModal({ open: true, product: null })}
              >
                Nuevo producto
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="Catálogo Interno"
          icon={<Package className="h-4 w-4" />}
          value={String(kpis.totalProducts)}
          subtext={`${kpis.categoriesCount} categorías técnicas activas`}
        />

        <KpiCard
          loading={loading}
          label="En Vitrina Pública"
          icon={<Globe className="h-4 w-4" />}
          value={String(kpis.publishedCount)}
          delta={{ label: 'Sanitizados', tone: 'positive' }}
          subtext="Visibles en catalogo.igcintegra.com sin costos"
        />

        <KpiCard
          loading={loading}
          label="Sin Precio ($0.00)"
          icon={<AlertCircle className="h-4 w-4" />}
          value={String(kpis.noPriceCount)}
          action={
            kpis.noPriceCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSheetFilters({
                    search: '',
                    category: 'ALL',
                    status: 'NO_PRICE'
                  });
                  setActiveTab('sabana');
                }}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
              >
                Depurar
              </button>
            ) : undefined
          }
          subtext="Clic en Depurar para filtrar ítems sin precio"
        />

        <KpiCard
          loading={loading}
          label="Solicitudes Web"
          icon={<Inbox className="h-4 w-4" />}
          value={String(kpis.pendingWebRequestsCount)}
          action={
            <button
              type="button"
              onClick={() => setActiveTab('solicitudes')}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
            >
              Abrir bandeja
            </button>
          }
          delta={
            kpis.pendingWebRequestsCount > 0
              ? { label: 'Por atender', tone: 'neutral' }
              : { label: 'Al día', tone: 'positive' }
          }
          subtext="Cotizaciones solicitadas desde el portal público"
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(sanitizeCatalogTab(val))}
      >
        <div className="rounded-xl border border-slate-200/90 bg-white px-4">
          <TabsList className="w-auto border-b-0">
            <TabsTrigger value="cotizador" count={cartItems.length}>
              Cotizador B2B
            </TabsTrigger>
            <TabsTrigger value="sabana" count={products.length}>
              Sábana y Costos
            </TabsTrigger>
            <TabsTrigger value="vitrina" count={kpis.publishedCount}>
              Configuración Vitrina
            </TabsTrigger>
            <TabsTrigger
              value="solicitudes"
              count={kpis.pendingWebRequestsCount}
            >
              Solicitudes Web
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="cotizador" className="pt-3">
          <QuoteBuilderView
            products={products}
            categories={categories}
            cartItems={cartItems}
            onCartItemsChange={setCartItems}
            clientMeta={clientMeta}
            onClientMetaChange={setClientMeta}
            canSaveToPortfolio={canSaveQuotes}
            usuarioActivo={usuarioActivo}
          />
        </TabsContent>

        <TabsContent value="sabana" className="pt-3">
          <CatalogSheetTable
            products={filteredSheetProducts}
            allProductsCount={products.length}
            noPriceTotalCount={kpis.noPriceCount}
            publishedTotalCount={kpis.publishedCount}
            categories={categories}
            filters={sheetFilters}
            onFiltersChange={setSheetFilters}
            canWriteCatalog={canWriteCatalog}
            importingExcel={importingExcel}
            exportingExcel={exportingExcel}
            syncingPublic={syncingPublic}
            onImportExcelFile={(f) => void handleImportExcel(f)}
            onExportExcel={() => void handleExportExcel()}
            onSyncPublic={() => void handleSyncAllPublic()}
            onNewProduct={() => setProductModal({ open: true, product: null })}
            onEditProduct={(prod) =>
              setProductModal({ open: true, product: prod })
            }
            onTogglePublish={(prod) => void handleTogglePublish(prod)}
          />
        </TabsContent>

        <TabsContent value="vitrina" className="pt-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>Parámetros de Vitrina Pública</CardTitle>
                <a
                  href={resolvePublicUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
                >
                  Abrir vitrina <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSaveStoreConfig}
                  className="space-y-3.5 text-xs"
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Título principal de la vitrina
                    </label>
                    <input
                      type="text"
                      disabled={!canWriteCatalog}
                      value={storeConfig.tituloVitrina || ''}
                      onChange={(e) =>
                        setStoreConfig((p) => ({
                          ...p,
                          tituloVitrina: e.target.value
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 disabled:bg-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Subtítulo descriptivo
                    </label>
                    <input
                      type="text"
                      disabled={!canWriteCatalog}
                      value={storeConfig.subtituloVitrina || ''}
                      onChange={(e) =>
                        setStoreConfig((p) => ({
                          ...p,
                          subtituloVitrina: e.target.value
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 disabled:bg-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Teléfono / WhatsApp comercial
                    </label>
                    <input
                      type="text"
                      disabled={!canWriteCatalog}
                      value={storeConfig.telefonoWhatsApp}
                      onChange={(e) =>
                        setStoreConfig((p) => ({
                          ...p,
                          telefonoWhatsApp: e.target.value
                        }))
                      }
                      placeholder="Ej. +58 412-0000000"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums disabled:bg-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer">
                    <div>
                      <span className="font-semibold text-slate-800 block">
                        Mostrar precios públicos referenciales
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Si se desactiva, todos los ítems mostrarán «Bajo cotización».
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!canWriteCatalog}
                      checked={storeConfig.mostrarPrecios}
                      onChange={(e) =>
                        setStoreConfig((p) => ({
                          ...p,
                          mostrarPrecios: e.target.checked
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </label>

                  {canWriteCatalog && (
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={syncingPublic}
                        leftIcon={<Globe className="h-3.5 w-3.5" />}
                        onClick={() => void handleSyncAllPublic()}
                      >
                        Re-sincronizar publicados
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        type="submit"
                        loading={savingConfig}
                        leftIcon={<Save className="h-3.5 w-3.5" />}
                      >
                        Guardar configuración
                      </Button>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>
                  Productos activos en Vitrina ({publishedProducts.length})
                </CardTitle>
                <Badge variant="success">14 claves sanitizadas</Badge>
              </CardHeader>
              <CardContent className="space-y-2">
                {publishedProducts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No hay productos publicados actualmente. Activa «Publicar» en cualquier fila de Sábana y Costos.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {publishedProducts.slice(0, 12).map((p) => (
                      <div
                        key={p.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 tabular-nums">
                            {p.codigo}
                          </span>
                          <p className="text-slate-700 truncate">{p.nombre}</p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {Number(p.precioVentaUSD) > 0
                            ? formatUSD(p.precioVentaUSD)
                            : 'Bajo cotización'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="solicitudes" className="pt-3">
          <PublicRequestsPanel
            requests={webRequests}
            onLoadIntoQuoteBuilder={handleLoadRequestIntoBuilder}
            onRefresh={() => loadWorkspace(true)}
          />
        </TabsContent>
      </Tabs>

      <ProductFormModal
        open={productModal.open}
        onOpenChange={(open) =>
          setProductModal((prev) => ({ ...prev, open }))
        }
        productToEdit={productModal.product}
        categories={categories}
        canDeleteProduct={canDeleteProduct}
        usuarioActivo={usuarioActivo}
        onSuccess={() => loadWorkspace(true)}
      />
    </div>
  );
}

export default SalesCatalogWorkspace;
