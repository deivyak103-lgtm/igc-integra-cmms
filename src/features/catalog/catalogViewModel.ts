import {
  calcPctOfCents,
  fromMinorUnits,
  roundMoney,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import {
  PUBLIC_REQUEST_EXACT_KEYS,
  buildPublicQuoteRequestPayload,
  type PublicCatalogProduct,
  type PublicQuoteRequestForm,
  type PublicQuoteRequestItemPayload,
  type PublicQuoteRequestPayload,
  type PublicRequestCartItem,
  type PublicStoreSettings
} from './publicStorefrontModel';

export {
  PUBLIC_REQUEST_EXACT_KEYS,
  buildPublicQuoteRequestPayload,
  type PublicCatalogProduct,
  type PublicQuoteRequestForm,
  type PublicQuoteRequestItemPayload,
  type PublicQuoteRequestPayload,
  type PublicRequestCartItem,
  type PublicStoreSettings
};

export type CatalogStatusFilter =
  | 'ALL'
  | 'PUBLISHED'
  | 'DRAFT'
  | 'NO_PRICE'
  | 'WITH_PRICE';

export type CatalogWorkspaceTab =
  | 'cotizador'
  | 'sabana'
  | 'vitrina'
  | 'solicitudes';

export interface InternalCatalogProduct {
  id: string;
  codigo: string;
  nombre: string;
  marcaModelo?: string;
  categoria: string;
  incluyeEspecificaciones?: string;
  unidad?: string;
  garantia?: string;
  tiempoEntrega?: string;
  stockDisponible?: number;
  costoCompraUSD?: number;
  costoBaseUSD?: number;
  costoCompra?: number;
  costoBase?: number;
  costoFleteUSD?: number;
  fleteUSD?: number;
  flete?: number;
  porcentajeMargen?: number;
  margenPorcentaje?: number;
  precioVentaUSD: number;
  fotoUrl?: string;
  publicado?: boolean;
  proveedor?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface QuoteBuilderLineItem {
  id: string;
  codigo: string;
  nombre: string;
  marcaModelo?: string;
  categoria?: string;
  incluyeEspecificaciones?: string;
  unidad: string;
  garantia?: string;
  tiempoEntrega?: string;
  fotoUrl?: string;
  cantidad: number;
  precioUnitarioOfertaUSD: number;
  precioCatalogoOriginalUSD: number;
  costoCompraUSD?: number;
  costoFleteUSD?: number;
  costoUnitarioUSD?: number;
}

export interface QuoteProfitabilitySummary {
  subtotalBrutoUsd: number;
  discountAppliedUsd: number;
  ventaNetaSinIvaUsd: number;
  costoTotalUsd: number;
  gananciaNetaUsd: number;
  ivaUsd: number;
  totalConIvaUsd: number;
  markupPct: number | null;
  realMarginPct: number | null;
  isBelowCost: boolean;
}

export interface CatalogFilterCriteria {
  search?: string;
  category?: string;
  status?: CatalogStatusFilter;
}

export interface PublicQuoteRequestRecord extends PublicQuoteRequestPayload {
  updatedAt?: string;
}

export interface RecalculatedPublicRequestResult {
  recalculatedItems: QuoteBuilderLineItem[];
  matchedCount: number;
  unmatchedCodes: string[];
  profitability: QuoteProfitabilitySummary;
}

export interface CatalogKpis {
  totalProducts: number;
  publishedCount: number;
  noPriceCount: number;
  categoriesCount: number;
  pendingWebRequestsCount: number;
}

export const DEFAULT_PRODUCT_CATEGORIES: readonly string[] = [
  'Gases Medicinales y Vacío Clínico (NFPA 99)',
  'Equipos de Climatización, Chillers y UMAs (HVAC)',
  'Electromedicina, Monitores y Soporte de Vida',
  'Esterilización, Autoclaves y Vapor Clínico',
  'Filtros Absolutos HEPA, Prefiltros y Calidad de Aire',
  'Potencia Eléctrica, UPS Clínicos y Tableros Aislados',
  'Señalética en Acero Inoxidable y Mobiliario Clínico',
  'Kits de Repuestos, Sellos Mecánicos y Consumibles'
] as const;

export const PUBLIC_PRODUCT_EXACT_KEYS: readonly (keyof PublicCatalogProduct)[] = [
  'id',
  'codigo',
  'nombre',
  'marcaModelo',
  'categoria',
  'incluyeEspecificaciones',
  'unidad',
  'garantia',
  'tiempoEntrega',
  'stockDisponible',
  'precioVentaUSD',
  'fotoUrl',
  'publicado',
  'updatedAt'
] as const;

const CATALOG_WRITE_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS'
]);

const RESOLVED_WEB_REQUEST_STATES = new Set([
  'CONVERTIDA',
  'ATENDIDA',
  'DESCARTADA',
  'ANULADA',
  'CERRADA'
]);

export function canUserWriteCatalog(rol?: string | null, esCEO = false): boolean {
  if (esCEO) return true;
  return CATALOG_WRITE_ROLES.has(String(rol || '').trim());
}

export function canUserDeleteCatalogProduct(
  rol?: string | null,
  esCEO = false
): boolean {
  if (esCEO) return true;
  return String(rol || '').trim() === 'CEO';
}

export function sanitizeCatalogTab(raw: string | null): CatalogWorkspaceTab {
  const clean = String(raw || '').trim().toLowerCase();
  if (
    clean === 'cotizador' ||
    clean === 'sabana' ||
    clean === 'vitrina' ||
    clean === 'solicitudes'
  ) {
    return clean;
  }
  return 'cotizador';
}

function safeNonNegCents(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  try {
    const cents = toMinorUnits(raw as number | string);
    return cents > 0 ? cents : 0;
  } catch {
    return 0;
  }
}

function multiplyCentsByQuantity(unitCents: number, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0 || unitCents <= 0) {
    return 0;
  }
  const qtyScaled = BigInt(Math.round(quantity * 10_000));
  const prod = BigInt(unitCents) * qtyScaled;
  const roundedCents = (prod + 5_000n) / 10_000n;
  return Number(roundedCents);
}

function computeSignedPercentage(
  numeratorCents: number,
  denominatorCents: number
): number | null {
  if (denominatorCents <= 0) return null;
  if (numeratorCents === 0) return 0;

  const negative = numeratorCents < 0;
  const absNum = BigInt(Math.abs(numeratorCents));
  const denom = BigInt(denominatorCents);
  const pctCents = (absNum * 10_000n + denom / 2n) / denom;
  const signedCents = negative ? -Number(pctCents) : Number(pctCents);
  return fromMinorUnits(signedCents);
}

/**
 * Suma en centavos exactos el costo base de compra más el flete unitario.
 */
export function computeProductUnitCostUsd(
  product: Partial<InternalCatalogProduct> | null | undefined
): number {
  if (!product) return 0;
  const baseCents = safeNonNegCents(
    product.costoCompraUSD ??
      product.costoBaseUSD ??
      product.costoCompra ??
      product.costoBase ??
      0
  );
  const freightCents = safeNonNegCents(
    product.costoFleteUSD ?? product.fleteUSD ?? product.flete ?? 0
  );
  return fromMinorUnits(baseCents + freightCents);
}

/**
 * Calcula en centavos el precio de venta sugerido aplicando `markupPct` sobre `(costUsd + freightUsd)`.
 */
export function computeSuggestedPriceUsd(
  costUsd: number | string | null | undefined,
  freightUsd: number | string | null | undefined,
  markupPct: number | string | null | undefined
): number {
  const totalCostCents = safeNonNegCents(costUsd) + safeNonNegCents(freightUsd);
  const pct = Number(markupPct ?? 0);
  if (!Number.isFinite(pct) || totalCostCents === 0) {
    return fromMinorUnits(totalCostCents);
  }
  if (pct <= 0) {
    const lossCents = calcPctOfCents(totalCostCents, Math.abs(pct));
    return fromMinorUnits(Math.max(0, totalCostCents - lossCents));
  }
  const gainCents = calcPctOfCents(totalCostCents, pct);
  return fromMinorUnits(totalCostCents + gainCents);
}

/**
 * Calcula la rentabilidad exacta de una cotización B2B exponiendo simultáneamente:
 * - `markupPct`: ganancia / costoTotal
 * - `realMarginPct`: ganancia / ventaNetaSinIva
 * - `isBelowCost`: alerta automática cuando un descuento deja la venta a pérdida
 */
export function calcQuoteProfitability(
  items: Array<{
    cantidad: number;
    precioUnitarioOfertaUSD?: number | string;
    precioVentaUSD?: number | string;
    costoUnitarioUSD?: number | string;
    costoCompraUSD?: number | string;
    costoBaseUSD?: number | string;
    costoFleteUSD?: number | string;
    fleteUSD?: number | string;
  }> = [],
  discountUsd: number | string = 0,
  applyIva = true
): QuoteProfitabilitySummary {
  let subtotalBrutoCents = 0;
  let costoTotalCents = 0;

  for (const item of items || []) {
    if (!item) continue;
    const qty = Number(item.cantidad);
    if (!Number.isFinite(qty) || qty <= 0) continue;

    const unitPriceCents = safeNonNegCents(
      item.precioUnitarioOfertaUSD ?? item.precioVentaUSD ?? 0
    );
    const unitCostCents =
      item.costoUnitarioUSD !== undefined
        ? safeNonNegCents(item.costoUnitarioUSD)
        : toMinorUnits(
            computeProductUnitCostUsd({
              costoCompraUSD: Number(
                item.costoCompraUSD ?? item.costoBaseUSD ?? 0
              ),
              costoFleteUSD: Number(item.costoFleteUSD ?? item.fleteUSD ?? 0)
            })
          );

    subtotalBrutoCents += multiplyCentsByQuantity(unitPriceCents, qty);
    costoTotalCents += multiplyCentsByQuantity(unitCostCents, qty);
  }

  const rawDiscountCents = safeNonNegCents(discountUsd);
  const discountAppliedCents = Math.min(subtotalBrutoCents, rawDiscountCents);
  const ventaNetaCents = Math.max(0, subtotalBrutoCents - rawDiscountCents);
  const gananciaCents = ventaNetaCents - costoTotalCents;

  const ivaCents = applyIva ? calcPctOfCents(ventaNetaCents, 16) : 0;
  const totalConIvaCents = ventaNetaCents + ivaCents;

  return {
    subtotalBrutoUsd: fromMinorUnits(subtotalBrutoCents),
    discountAppliedUsd: fromMinorUnits(discountAppliedCents),
    ventaNetaSinIvaUsd: fromMinorUnits(ventaNetaCents),
    costoTotalUsd: fromMinorUnits(costoTotalCents),
    gananciaNetaUsd: fromMinorUnits(gananciaCents),
    ivaUsd: fromMinorUnits(ivaCents),
    totalConIvaUsd: fromMinorUnits(totalConIvaCents),
    markupPct: computeSignedPercentage(gananciaCents, costoTotalCents),
    realMarginPct: computeSignedPercentage(gananciaCents, ventaNetaCents),
    isBelowCost: gananciaCents < 0
  };
}

/**
 * Filtra el catálogo interno por texto libre, categoría y estado de precio/publicación.
 */
export function filterCatalogProducts(
  products: InternalCatalogProduct[] = [],
  filters: CatalogFilterCriteria = {}
): InternalCatalogProduct[] {
  const searchClean = String(filters.search || '').trim().toLowerCase();
  const category = filters.category ?? 'ALL';
  const status = filters.status ?? 'ALL';

  return (products || []).filter((p) => {
    if (!p) return false;

    if (category !== 'ALL' && String(p.categoria || '').trim() !== category) {
      return false;
    }

    const hasPositivePrice = safeNonNegCents(p.precioVentaUSD) > 0;
    const isPublished = Boolean(p.publicado);

    if (status === 'PUBLISHED' && !isPublished) return false;
    if (status === 'DRAFT' && isPublished) return false;
    if (status === 'NO_PRICE' && hasPositivePrice) return false;
    if (status === 'WITH_PRICE' && !hasPositivePrice) return false;

    if (searchClean) {
      const haystack = [
        p.codigo,
        p.nombre,
        p.marcaModelo,
        p.categoria,
        p.incluyeEspecificaciones
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(searchClean)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Sanitiza un producto interno produciendo EXACTAMENTE las 14 claves permitidas
 * por `isValidPublicCatalogProduct()` en `firestore.rules` (cero costos/fletes/márgenes/proveedor).
 */
export function sanitizeProductForPublic(
  product: Partial<InternalCatalogProduct> & { id?: string; codigo?: string }
): PublicCatalogProduct {
  const rawCode = String(product?.codigo || '').trim().toUpperCase();
  const rawId =
    String(product?.id || '').trim() ||
    rawCode.replace(/[^A-Za-z0-9_-]/g, '_') ||
    'prod_publico';

  const priceCents = safeNonNegCents(product?.precioVentaUSD);
  const stockNum = Number(product?.stockDisponible ?? 0);
  const safeStock = Number.isFinite(stockNum) ? stockNum : 0;

  return {
    id: rawId.slice(0, 150),
    codigo: rawCode.slice(0, 120),
    nombre: String(product?.nombre || 'EQUIPO CORPORATIVO')
      .trim()
      .slice(0, 400),
    marcaModelo: String(product?.marcaModelo || '')
      .trim()
      .slice(0, 250),
    categoria: String(product?.categoria || 'General')
      .trim()
      .slice(0, 250),
    incluyeEspecificaciones: String(product?.incluyeEspecificaciones || '')
      .trim()
      .slice(0, 4000),
    unidad: String(product?.unidad || 'UND')
      .trim()
      .toUpperCase()
      .slice(0, 40),
    garantia: String(product?.garantia || '12 Meses')
      .trim()
      .slice(0, 250),
    tiempoEntrega: String(product?.tiempoEntrega || 'Consultar')
      .trim()
      .slice(0, 250),
    stockDisponible: safeStock,
    precioVentaUSD: roundMoney(fromMinorUnits(priceCents)),
    fotoUrl: String(product?.fotoUrl || '')
      .trim()
      .slice(0, 750_000),
    publicado: Boolean(product?.publicado ?? true),
    updatedAt: String(product?.updatedAt || new Date().toISOString()).slice(0, 60)
  };
}

/**
 * Seguridad anti-manipulación: recalcula cualquier solicitud pública contra los precios
 * y costos reales de `salesCatalog`, descartando importes alterados en el cliente web.
 */
export function recalculatePublicRequestAgainstCatalog(
  request: Pick<PublicQuoteRequestPayload, 'items' | 'aplicaIVA'>,
  salesCatalog: InternalCatalogProduct[] = []
): RecalculatedPublicRequestResult {
  const byId = new Map<string, InternalCatalogProduct>();
  const byCode = new Map<string, InternalCatalogProduct>();

  for (const prod of salesCatalog || []) {
    if (!prod) continue;
    if (prod.id) byId.set(String(prod.id).trim(), prod);
    if (prod.codigo) {
      byCode.set(String(prod.codigo).trim().toUpperCase(), prod);
    }
  }

  const unmatchedCodes: string[] = [];
  let matchedCount = 0;

  const recalculatedItems: QuoteBuilderLineItem[] = (request?.items || []).map(
    (reqItem, idx) => {
      const codeUpper = String(reqItem?.codigo || '').trim().toUpperCase();
      const rawId = (reqItem as { id?: string })?.id
        ? String((reqItem as { id?: string }).id).trim()
        : '';

      const catalogMatch =
        (rawId ? byId.get(rawId) : undefined) ||
        (codeUpper ? byCode.get(codeUpper) : undefined);

      const qtyRaw = Number(reqItem?.cantidad);
      const cantidad =
        Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.trunc(qtyRaw) : 1;

      if (catalogMatch) {
        matchedCount += 1;
        const unitCost = computeProductUnitCostUsd(catalogMatch);
        const authoritativePrice = fromMinorUnits(
          safeNonNegCents(catalogMatch.precioVentaUSD)
        );
        return {
          id: catalogMatch.id,
          codigo: catalogMatch.codigo,
          nombre: catalogMatch.nombre,
          marcaModelo: catalogMatch.marcaModelo || '',
          categoria: catalogMatch.categoria,
          incluyeEspecificaciones: catalogMatch.incluyeEspecificaciones || '',
          unidad: catalogMatch.unidad || 'UND',
          garantia: catalogMatch.garantia || '12 Meses',
          tiempoEntrega: catalogMatch.tiempoEntrega || 'Consultar',
          fotoUrl: catalogMatch.fotoUrl || '',
          cantidad,
          precioUnitarioOfertaUSD: authoritativePrice,
          precioCatalogoOriginalUSD: authoritativePrice,
          costoCompraUSD: Number(catalogMatch.costoCompraUSD ?? 0),
          costoFleteUSD: Number(catalogMatch.costoFleteUSD ?? 0),
          costoUnitarioUSD: unitCost
        };
      }

      const missingLabel = codeUpper || `ITEM-${idx + 1}`;
      unmatchedCodes.push(missingLabel);
      return {
        id: `unmatched-${idx + 1}`,
        codigo: missingLabel,
        nombre: String(reqItem?.nombre || 'Ítem no encontrado en catálogo'),
        marcaModelo: String(reqItem?.marcaModelo || ''),
        unidad: String(reqItem?.unidad || 'UND'),
        cantidad,
        precioUnitarioOfertaUSD: 0,
        precioCatalogoOriginalUSD: 0,
        costoCompraUSD: 0,
        costoFleteUSD: 0,
        costoUnitarioUSD: 0
      };
    }
  );

  const profitability = calcQuoteProfitability(
    recalculatedItems,
    0,
    Boolean(request?.aplicaIVA ?? true)
  );

  return {
    recalculatedItems,
    matchedCount,
    unmatchedCodes,
    profitability
  };
}

/**
 * Calcula los 4 indicadores principales de Ventas y Catálogo.
 */
export function computeCatalogKpis(
  products: InternalCatalogProduct[] = [],
  requests: Array<{ estadoCotizacion?: string }> = []
): CatalogKpis {
  let publishedCount = 0;
  let noPriceCount = 0;
  const categories = new Set<string>();

  for (const p of products || []) {
    if (!p) continue;
    if (p.publicado === true) publishedCount += 1;
    if (safeNonNegCents(p.precioVentaUSD) === 0) noPriceCount += 1;
    const cat = String(p.categoria || '').trim();
    if (cat) categories.add(cat);
  }

  let pendingWebRequestsCount = 0;
  for (const req of requests || []) {
    if (!req) continue;
    const st = String(req.estadoCotizacion || 'Solicitud Web Cliente')
      .trim()
      .toUpperCase();
    if (!RESOLVED_WEB_REQUEST_STATES.has(st)) {
      pendingWebRequestsCount += 1;
    }
  }

  return {
    totalProducts: (products || []).length,
    publishedCount,
    noPriceCount,
    categoriesCount: categories.size,
    pendingWebRequestsCount
  };
}
