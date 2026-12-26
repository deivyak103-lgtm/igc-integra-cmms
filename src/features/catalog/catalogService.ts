import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  roundMoney,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import { saveMasterBudgetV3 } from '../../services/treasuryV3Service';
import {
  PUBLIC_REQUEST_EXACT_KEYS,
  calcQuoteProfitability,
  sanitizeProductForPublic,
  type InternalCatalogProduct,
  type PublicCatalogProduct,
  type PublicQuoteRequestPayload,
  type PublicQuoteRequestRecord,
  type PublicStoreSettings,
  type QuoteBuilderLineItem
} from './catalogViewModel';

export interface CatalogUserIdentity {
  uid?: string;
  email?: string;
  nombre?: string;
  rol?: string;
}

export interface SaveB2BQuoteToPortfolioParams {
  codigo?: string;
  fechaEmision?: string;
  clienteNombre: string;
  clienteRif?: string;
  atencionA?: string;
  cargoAtencion?: string;
  telefonoCliente?: string;
  direccionFiscal?: string;
  titulo: string;
  condicionPago?: string;
  validezDias?: string;
  tiempoEntregaGeneral?: string;
  garantiaGeneral?: string;
  discountUsd?: number | string;
  aplicaIva: boolean;
  notas?: string;
  items: QuoteBuilderLineItem[];
}

const saveMasterBudgetBridge = saveMasterBudgetV3 as unknown as (
  budget: Record<string, unknown>,
  usuarioActivo: CatalogUserIdentity | null
) => Promise<{ id: string; codigo: string }>;

function safeNonNegativeMoney(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  try {
    const cents = toMinorUnits(val as number | string);
    return cents > 0 ? fromMinorUnits(cents) : 0;
  } catch {
    return 0;
  }
}

/**
 * Lee el catálogo interno `salesCatalog` (lectura pura sin auto-escrituras) y resuelve
 * el estado real de publicación cruzando con `catalogo_publico` para documentos legacy.
 */
export async function getInternalCatalog(): Promise<InternalCatalogProduct[]> {
  const [snapInternal, snapPublic] = await Promise.all([
    getDocs(collection(db, 'salesCatalog')),
    getDocs(collection(db, 'catalogo_publico')).catch(() => null)
  ]);

  const publicIds = new Set<string>();
  if (snapPublic) {
    snapPublic.forEach((d) => {
      const data = d.data();
      if (data?.publicado !== false) {
        publicIds.add(d.id);
      }
    });
  }

  const list: InternalCatalogProduct[] = [];
  snapInternal.forEach((d) => {
    const raw = d.data() || {};
    const resolvedPublished =
      typeof raw.publicado === 'boolean'
        ? raw.publicado
        : publicIds.has(d.id);

    list.push({
      id: d.id,
      codigo: String(raw.codigo || d.id).trim().toUpperCase(),
      nombre: String(raw.nombre || 'EQUIPO SIN NOMBRE').trim(),
      marcaModelo: String(raw.marcaModelo || '').trim(),
      categoria: String(raw.categoria || 'General').trim(),
      incluyeEspecificaciones: String(raw.incluyeEspecificaciones || '').trim(),
      unidad: String(raw.unidad || 'UND').trim().toUpperCase(),
      garantia: String(raw.garantia || '12 Meses').trim(),
      tiempoEntrega: String(raw.tiempoEntrega || 'Consultar').trim(),
      stockDisponible: Number(raw.stockDisponible ?? 0) || 0,
      costoCompraUSD: safeNonNegativeMoney(
        raw.costoCompraUSD ?? raw.costoBaseUSD ?? raw.costoCompra ?? 0
      ),
      costoFleteUSD: safeNonNegativeMoney(
        raw.costoFleteUSD ?? raw.fleteUSD ?? raw.flete ?? 0
      ),
      porcentajeMargen: Number(
        raw.porcentajeMargen ?? raw.margenPorcentaje ?? 35
      ),
      precioVentaUSD: safeNonNegativeMoney(raw.precioVentaUSD ?? 0),
      fotoUrl: String(raw.fotoUrl || '').trim(),
      publicado: resolvedPublished,
      proveedor: raw.proveedor ? String(raw.proveedor).trim() : '',
      updatedAt: raw.updatedAt ? String(raw.updatedAt) : ''
    });
  });

  return list.sort((a, b) => {
    const byCode = a.codigo.localeCompare(b.codigo);
    if (byCode !== 0) return byCode;
    return a.nombre.localeCompare(b.nombre);
  });
}

/**
 * Crea o actualiza un producto en `salesCatalog` y sincroniza (o retira) su copia
 * estrictamente sanitizada de 14 claves en `catalogo_publico`.
 */
export async function saveInternalProduct(
  product: Partial<InternalCatalogProduct>,
  usuarioActivo: CatalogUserIdentity | null = null
): Promise<InternalCatalogProduct> {
  const codigo = String(product.codigo || '').trim().toUpperCase();
  const nombre = String(product.nombre || '').trim();
  if (!codigo) {
    throw new Error('El código SKU del producto es obligatorio.');
  }
  if (!nombre) {
    throw new Error('El nombre del producto o equipo es obligatorio.');
  }

  const isExisting = Boolean(product.id && String(product.id).trim());
  const id = isExisting
    ? String(product.id).trim()
    : generateEntityId('prod');

  const costoCompraUSD = safeNonNegativeMoney(
    product.costoCompraUSD ?? product.costoBaseUSD ?? 0
  );
  const costoFleteUSD = safeNonNegativeMoney(
    product.costoFleteUSD ?? product.fleteUSD ?? 0
  );
  const markupRaw = Number(
    product.porcentajeMargen ?? product.margenPorcentaje ?? 35
  );
  const porcentajeMargen = Number.isFinite(markupRaw)
    ? roundMoney(markupRaw)
    : 35;
  const precioVentaUSD = safeNonNegativeMoney(product.precioVentaUSD ?? 0);
  const stockNum = Number(product.stockDisponible ?? 0);
  const stockDisponible = Number.isFinite(stockNum) ? stockNum : 0;
  const publicado = Boolean(product.publicado);
  const now = new Date().toISOString();

  const internalPayload: InternalCatalogProduct & {
    updatedByEmail?: string;
    updatedByUid?: string;
  } = {
    id,
    codigo,
    nombre,
    marcaModelo: String(product.marcaModelo || '').trim(),
    categoria: String(product.categoria || 'General').trim(),
    incluyeEspecificaciones: String(
      product.incluyeEspecificaciones || ''
    ).trim(),
    unidad: String(product.unidad || 'UND').trim().toUpperCase(),
    garantia: String(product.garantia || '12 Meses').trim(),
    tiempoEntrega: String(product.tiempoEntrega || 'Consultar').trim(),
    stockDisponible,
    costoCompraUSD,
    costoFleteUSD,
    porcentajeMargen,
    precioVentaUSD,
    fotoUrl: String(product.fotoUrl || '').trim(),
    publicado,
    updatedAt: now,
    updatedByEmail: usuarioActivo?.email || '',
    updatedByUid: usuarioActivo?.uid || ''
  };

  if (product.proveedor !== undefined) {
    internalPayload.proveedor = String(product.proveedor || '').trim();
  }

  await setDoc(doc(db, 'salesCatalog', id), internalPayload, { merge: true });

  if (publicado) {
    const cleanPublic = sanitizeProductForPublic({
      ...internalPayload,
      id,
      publicado: true,
      updatedAt: now
    });
    await setDoc(doc(db, 'catalogo_publico', id), cleanPublic);
  } else {
    await deleteDoc(doc(db, 'catalogo_publico', id)).catch(() => {});
  }

  return internalPayload;
}

/**
 * Cambia el estado de publicación de un producto en `salesCatalog` y actualiza `catalogo_publico`.
 */
export async function toggleProductPublicStatus(
  product: InternalCatalogProduct,
  nextPublished: boolean,
  usuarioActivo: CatalogUserIdentity | null = null
): Promise<void> {
  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'salesCatalog', product.id),
    {
      publicado: Boolean(nextPublished),
      updatedAt: now,
      updatedByEmail: usuarioActivo?.email || '',
      updatedByUid: usuarioActivo?.uid || ''
    },
    { merge: true }
  );

  if (nextPublished) {
    const cleanPublic = sanitizeProductForPublic({
      ...product,
      publicado: true,
      updatedAt: now
    });
    await setDoc(doc(db, 'catalogo_publico', product.id), cleanPublic);
  } else {
    await deleteDoc(doc(db, 'catalogo_publico', product.id)).catch(() => {});
  }
}

/**
 * Sincroniza en lotes todos los productos marcados `publicado === true` hacia `catalogo_publico`
 * y retira de `catalogo_publico` cualquier documento cuyo producto interno esté oculto.
 */
export async function syncAllPublishedToPublic(
  products: InternalCatalogProduct[]
): Promise<{ syncedCount: number; removedCount: number }> {
  const publishedProducts = (products || []).filter((p) => p.publicado === true);
  const publishedIds = new Set(publishedProducts.map((p) => p.id));

  const existingPublicSnap = await getDocs(collection(db, 'catalogo_publico'));
  const idsToRemove: string[] = [];
  existingPublicSnap.forEach((d) => {
    if (!publishedIds.has(d.id)) {
      idsToRemove.push(d.id);
    }
  });

  const now = new Date().toISOString();
  const CHUNK_SIZE = 400;

  for (let i = 0; i < publishedProducts.length; i += CHUNK_SIZE) {
    const slice = publishedProducts.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const prod of slice) {
      const sanitized = sanitizeProductForPublic({
        ...prod,
        publicado: true,
        updatedAt: now
      });
      batch.set(doc(db, 'catalogo_publico', prod.id), sanitized);
    }
    await batch.commit();
  }

  for (let i = 0; i < idsToRemove.length; i += CHUNK_SIZE) {
    const slice = idsToRemove.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const remId of slice) {
      batch.delete(doc(db, 'catalogo_publico', remId));
    }
    await batch.commit();
  }

  return {
    syncedCount: publishedProducts.length,
    removedCount: idsToRemove.length
  };
}

/**
 * Guarda por lotes productos importados desde Excel fusionándolos por `codigo` con el catálogo
 * existente para preservar IDs y estados de publicación actuales.
 */
export async function batchUpsertImportedProducts(
  existingProducts: InternalCatalogProduct[],
  importedProducts: InternalCatalogProduct[],
  usuarioActivo: CatalogUserIdentity | null = null
): Promise<{ upsertedCount: number }> {
  const existingByCode = new Map<string, InternalCatalogProduct>();
  for (const p of existingProducts || []) {
    existingByCode.set(p.codigo.toUpperCase(), p);
  }

  const now = new Date().toISOString();
  const CHUNK_SIZE = 350;

  for (let i = 0; i < importedProducts.length; i += CHUNK_SIZE) {
    const slice = importedProducts.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of slice) {
      const prev = existingByCode.get(item.codigo.toUpperCase());
      const resolvedId = prev?.id || item.id || generateEntityId('prod');
      const resolvedPublished =
        typeof item.publicado === 'boolean'
          ? item.publicado
          : Boolean(prev?.publicado);

      const merged: InternalCatalogProduct & {
        updatedByEmail?: string;
        updatedByUid?: string;
      } = {
        ...prev,
        ...item,
        id: resolvedId,
        publicado: resolvedPublished,
        updatedAt: now,
        updatedByEmail: usuarioActivo?.email || '',
        updatedByUid: usuarioActivo?.uid || ''
      };

      batch.set(doc(db, 'salesCatalog', resolvedId), merged, { merge: true });

      if (resolvedPublished) {
        const cleanPublic = sanitizeProductForPublic({
          ...merged,
          id: resolvedId,
          publicado: true,
          updatedAt: now
        });
        batch.set(doc(db, 'catalogo_publico', resolvedId), cleanPublic);
      }
    }

    await batch.commit();
  }

  return { upsertedCount: importedProducts.length };
}

/**
 * Elimina un producto del catálogo interno (restringido a rol CEO por `firestore.rules`)
 * y limpia su documento espejo en `catalogo_publico`.
 */
export async function deleteInternalProduct(
  productId: string,
  productLabel = ''
): Promise<void> {
  const idClean = String(productId || '').trim();
  if (!idClean) {
    throw new Error('Identificador de producto inválido.');
  }

  await deleteDoc(doc(db, 'salesCatalog', idClean));
  await deleteDoc(doc(db, 'catalogo_publico', idClean)).catch(() => {});

  try {
    const win = globalThis.window as unknown as {
      registrarAuditoriaIGC?: (info: Record<string, unknown>) => Promise<void>;
    };
    if (typeof win?.registrarAuditoriaIGC === 'function') {
      await win.registrarAuditoriaIGC({
        modulo: 'MOD_12_VENTAS',
        accion: 'ELIMINAR_PRODUCTO_CATALOGO',
        coleccion: 'salesCatalog',
        documentoId: idClean,
        resumenRegistro: productLabel || idClean
      });
    }
  } catch {
    // No interrumpir si falla el hook opcional de auditoría
  }
}

export async function getPublicCatalogItems(): Promise<PublicCatalogProduct[]> {
  const snap = await getDocs(collection(db, 'catalogo_publico'));
  const items: PublicCatalogProduct[] = [];
  snap.forEach((d) => {
    const raw = d.data() || {};
    if (raw.publicado === false) return;
    items.push(
      sanitizeProductForPublic({
        ...raw,
        id: d.id,
        publicado: true
      })
    );
  });
  return items.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export async function getPublicStoreConfig(): Promise<PublicStoreSettings> {
  const snap = await getDoc(doc(db, 'igc_public_config', 'catalogo_settings'));
  if (!snap.exists()) {
    return {
      tituloVitrina: 'Catálogo Corporativo de Equipos e Ingeniería',
      subtituloVitrina:
        'Suministro clínico, industrial y comercial con respaldo técnico IGC INTEGRA, C.A.',
      mostrarPrecios: true,
      telefonoWhatsApp: ''
    };
  }
  const raw = snap.data() || {};
  return {
    tituloVitrina: String(
      raw.tituloVitrina || 'Catálogo Corporativo de Equipos e Ingeniería'
    ),
    subtituloVitrina: String(
      raw.subtituloVitrina ||
        'Suministro clínico, industrial y comercial con respaldo técnico IGC INTEGRA, C.A.'
    ),
    mostrarPrecios: raw.mostrarPrecios !== false,
    telefonoWhatsApp: String(raw.telefonoWhatsApp || ''),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined
  };
}

export async function savePublicStoreConfig(
  settings: PublicStoreSettings
): Promise<PublicStoreSettings> {
  const payload = {
    tituloVitrina: String(
      settings.tituloVitrina || 'Catálogo Corporativo de Equipos e Ingeniería'
    )
      .trim()
      .slice(0, 180),
    subtituloVitrina: String(settings.subtituloVitrina || '')
      .trim()
      .slice(0, 240),
    mostrarPrecios: Boolean(settings.mostrarPrecios),
    telefonoWhatsApp: String(settings.telefonoWhatsApp || '')
      .trim()
      .slice(0, 60),
    updatedAt: new Date().toISOString()
  };

  await setDoc(doc(db, 'igc_public_config', 'catalogo_settings'), payload, {
    merge: true
  });
  return payload;
}

export async function getPublicQuoteRequests(): Promise<
  PublicQuoteRequestRecord[]
> {
  const snap = await getDocs(collection(db, 'solicitudes_catalogo_publico'));
  const list: PublicQuoteRequestRecord[] = [];
  snap.forEach((d) => {
    const raw = d.data() || {};
    list.push({
      ...(raw as PublicQuoteRequestRecord),
      id: d.id
    });
  });
  return list.sort((a, b) =>
    String(b.createdAt || b.fechaEmision || '').localeCompare(
      String(a.createdAt || a.fechaEmision || '')
    )
  );
}

export async function updatePublicQuoteRequestStatus(
  reqId: string,
  estadoCotizacion: string
): Promise<void> {
  const idClean = String(reqId || '').trim();
  if (!idClean) {
    throw new Error('ID de solicitud inválido.');
  }
  await setDoc(
    doc(db, 'solicitudes_catalogo_publico', idClean),
    {
      estadoCotizacion: String(estadoCotizacion || '').trim().slice(0, 80),
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export async function submitPublicQuoteRequest(
  payload: PublicQuoteRequestPayload
): Promise<PublicQuoteRequestPayload> {
  const keys = Object.keys(payload);
  const allowedSet = new Set<string>(PUBLIC_REQUEST_EXACT_KEYS);
  if (
    keys.length !== PUBLIC_REQUEST_EXACT_KEYS.length ||
    keys.some((k) => !allowedSet.has(k))
  ) {
    throw new Error(
      'La solicitud pública no cumple el esquema estricto de 23 claves.'
    );
  }
  if (payload.estadoCotizacion !== 'Solicitud Web Cliente') {
    throw new Error('Estado inicial inválido para solicitud web pública.');
  }

  await setDoc(doc(db, 'solicitudes_catalogo_publico', payload.id), payload);
  return payload;
}

/**
 * Persiste una cotización B2B emitida directamente en `presupuestos_maestro`
 * como `VENTA_EQUIPOS` para unificación inmediata con `MOD_6_COMERCIAL` y `MOD_7_SENIAT`.
 */
export async function saveQuoteToMasterPortfolio(
  quoteData: SaveB2BQuoteToPortfolioParams,
  usuarioActivo: CatalogUserIdentity | null = null
): Promise<{ id: string; codigo: string }> {
  if (!Array.isArray(quoteData.items) || quoteData.items.length === 0) {
    throw new Error('Agrega al menos un equipo a la cotización antes de guardarla.');
  }

  const profitability = calcQuoteProfitability(
    quoteData.items,
    quoteData.discountUsd ?? 0,
    quoteData.aplicaIva
  );

  const fecha = quoteData.fechaEmision || hoyCaracasISO();
  const autoSuffix = generateEntityId('cot')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(-4)
    .toUpperCase();
  const codigoFinal =
    String(quoteData.codigo || '').trim().toUpperCase() ||
    `COT-${fecha.replace(/-/g, '')}-${autoSuffix}`;

  const itemsSummary = quoteData.items
    .slice(0, 12)
    .map((it) => `${it.cantidad}x ${it.codigo} (${it.nombre})`)
    .join('; ');

  const notesParts = [
    quoteData.atencionA ? `Atención: ${quoteData.atencionA}` : null,
    quoteData.condicionPago ? `Pago: ${quoteData.condicionPago}` : null,
    quoteData.validezDias ? `Validez: ${quoteData.validezDias}` : null,
    quoteData.garantiaGeneral ? `Garantía: ${quoteData.garantiaGeneral}` : null,
    profitability.discountAppliedUsd > 0
      ? `Descuento comercial: $${profitability.discountAppliedUsd.toFixed(2)}`
      : null,
    itemsSummary ? `Partidas: ${itemsSummary}` : null,
    quoteData.notas ? quoteData.notas : null
  ]
    .filter(Boolean)
    .join(' · ');

  const saved = await saveMasterBudgetBridge(
    {
      origen: 'VENTA_EQUIPOS',
      codigo: codigoFinal,
      fechaEmision: fecha,
      clienteNombre: quoteData.clienteNombre,
      clienteRif: quoteData.clienteRif || '',
      titulo:
        String(quoteData.titulo || '').trim() ||
        'Suministro y Venta de Equipos Corporativos',
      subtotalUsd: profitability.ventaNetaSinIvaUsd,
      aplicaIva: Boolean(quoteData.aplicaIva),
      ivaUsd: profitability.ivaUsd,
      costoHistoricoEstimadoUsd: profitability.costoTotalUsd,
      esHistorico: false,
      sinDesgloseHistorico: false,
      cobradoPrevioUsd: 0,
      estado: 'EMITIDO',
      observaciones: notesParts
    },
    usuarioActivo
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
  }

  return saved;
}
