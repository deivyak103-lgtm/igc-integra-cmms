import {
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';

export interface PublicCatalogProduct {
  id: string;
  codigo: string;
  nombre: string;
  marcaModelo: string;
  categoria: string;
  incluyeEspecificaciones: string;
  unidad: string;
  garantia: string;
  tiempoEntrega: string;
  stockDisponible: number;
  precioVentaUSD: number;
  fotoUrl: string;
  publicado: boolean;
  updatedAt: string;
}

export interface PublicStoreSettings {
  tituloVitrina?: string;
  subtituloVitrina?: string;
  mostrarPrecios: boolean;
  telefonoWhatsApp: string;
  updatedAt?: string;
}

export interface PublicRequestCartItem {
  id?: string;
  codigo: string;
  nombre: string;
  marcaModelo?: string;
  unidad?: string;
  cantidad: number;
  precioVentaUSD?: number;
  precioUnitarioOfertaUSD?: number;
}

export interface PublicQuoteRequestForm {
  nombreContacto: string;
  clinicaEmpresa?: string;
  rifCliente?: string;
  direccionFiscal?: string;
  telefonoContacto?: string;
  cargoContacto?: string;
  observaciones?: string;
}

export interface PublicQuoteRequestItemPayload {
  codigo: string;
  nombre: string;
  marcaModelo: string;
  unidad: string;
  cantidad: number;
  precioUnitarioOfertaUSD: number;
}

export interface PublicQuoteRequestPayload {
  id: string;
  codigoOferta: string;
  codigoCliente: string;
  clienteNombre: string;
  clienteRif: string;
  direccionFiscal: string;
  telefonoCliente: string;
  atencionA: string;
  cargoAtencion: string;
  fechaEmision: string;
  tituloGeneralOferta: string;
  condicionPago: string;
  validezDias: string;
  tiempoProcura: string;
  tiempoEjecucion: string;
  garantiaGeneral: string;
  aplicaIVA: boolean;
  items: PublicQuoteRequestItemPayload[];
  subtotalUSD: number;
  ivaUSD: number;
  totalUSD: number;
  estadoCotizacion: 'Solicitud Web Cliente';
  createdAt: string;
}

export const PUBLIC_REQUEST_EXACT_KEYS: readonly (keyof PublicQuoteRequestPayload)[] = [
  'id',
  'codigoOferta',
  'codigoCliente',
  'clienteNombre',
  'clienteRif',
  'direccionFiscal',
  'telefonoCliente',
  'atencionA',
  'cargoAtencion',
  'fechaEmision',
  'tituloGeneralOferta',
  'condicionPago',
  'validezDias',
  'tiempoProcura',
  'tiempoEjecucion',
  'garantiaGeneral',
  'aplicaIVA',
  'items',
  'subtotalUSD',
  'ivaUSD',
  'totalUSD',
  'estadoCotizacion',
  'createdAt'
] as const;

function boundText(raw: unknown, maxLen: number, fallback = ''): string {
  const txt = String(raw ?? '').trim();
  const effective = txt || fallback;
  return effective.slice(0, maxLen);
}

function safePublicPriceCents(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  try {
    const cents = toMinorUnits(raw as number | string);
    return cents > 0 ? cents : 0;
  } catch {
    return 0;
  }
}

/**
 * Construye el documento de solicitud web pública respetando estrictamente
 * las 23 claves y límites de longitud exigidos por `isValidPublicCatalogRequest()`.
 */
export function buildPublicQuoteRequestPayload(
  form: PublicQuoteRequestForm,
  cartItems: PublicRequestCartItem[]
): PublicQuoteRequestPayload {
  if (!Array.isArray(cartItems) || cartItems.length < 1) {
    throw new Error('Debes seleccionar al menos un equipo en la solicitud.');
  }
  if (cartItems.length > 100) {
    throw new Error('La solicitud admite un máximo de 100 renglones por envío.');
  }

  const rawClient =
    String(form?.clinicaEmpresa || '').trim() ||
    String(form?.nombreContacto || '').trim();
  if (rawClient.length < 2) {
    throw new Error('Indica el nombre de la empresa, clínica o solicitante.');
  }

  const id = generateEntityId('webreq').slice(0, 120);
  const fechaEmision = hoyCaracasISO();
  const shortSuffix = id.replace(/[^A-Za-z0-9]/g, '').slice(-5).toUpperCase();
  const codigoOferta = `WEB-${fechaEmision.replace(/-/g, '')}-${shortSuffix}`.slice(
    0,
    80
  );

  let subtotalCents = 0;
  const sanitizedItems: PublicQuoteRequestItemPayload[] = cartItems.map((it) => {
    const qtyRaw = Number(it?.cantidad);
    const cantidad =
      Number.isFinite(qtyRaw) && qtyRaw >= 1
        ? Math.min(99_999, Math.trunc(qtyRaw))
        : 1;
    const unitPriceCents = safePublicPriceCents(
      it?.precioUnitarioOfertaUSD ?? it?.precioVentaUSD ?? 0
    );
    subtotalCents += unitPriceCents * cantidad;

    return {
      codigo: boundText(it?.codigo, 120, 'S-COD').toUpperCase(),
      nombre: boundText(it?.nombre, 400, 'EQUIPO SOLICITADO'),
      marcaModelo: boundText(it?.marcaModelo, 250, ''),
      unidad: boundText(it?.unidad, 40, 'UND').toUpperCase(),
      cantidad,
      precioUnitarioOfertaUSD: fromMinorUnits(unitPriceCents)
    };
  });

  const subtotalUSD = fromMinorUnits(subtotalCents);
  const noteClean = String(form?.observaciones || '').trim();
  const tituloBase = noteClean
    ? `SOLICITUD WEB — ${noteClean}`
    : 'SOLICITUD DE COTIZACIÓN RECIBIDA DESDE CATÁLOGO WEB';

  return {
    id,
    codigoOferta,
    codigoCliente: 'WEB',
    clienteNombre: boundText(rawClient.toUpperCase(), 250),
    clienteRif: boundText(
      String(form?.rifCliente || '').trim().toUpperCase(),
      60,
      'POR CONFIRMAR'
    ),
    direccionFiscal: boundText(
      form?.direccionFiscal,
      350,
      'Solicitud recibida desde Vitrina Digital IGC INTEGRA'
    ),
    telefonoCliente: boundText(form?.telefonoContacto, 60, ''),
    atencionA: boundText(
      form?.nombreContacto,
      180,
      'Gerencia de Compras / Ingeniería'
    ),
    cargoAtencion: boundText(form?.cargoContacto, 150, 'Compras / Ingeniería'),
    fechaEmision,
    tituloGeneralOferta: boundText(tituloBase, 300),
    condicionPago: '50% Anticipo con Orden de Compra',
    validezDias: '5 días hábiles',
    tiempoProcura: 'Según disponibilidad',
    tiempoEjecucion: 'Inmediata',
    garantiaGeneral: '12 Meses',
    aplicaIVA: false,
    items: sanitizedItems,
    subtotalUSD,
    ivaUSD: 0,
    totalUSD: subtotalUSD,
    estadoCotizacion: 'Solicitud Web Cliente',
    createdAt: new Date().toISOString()
  };
}
