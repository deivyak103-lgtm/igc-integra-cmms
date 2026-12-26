import { describe, expect, it } from 'vitest';
import {
  PUBLIC_PRODUCT_EXACT_KEYS,
  PUBLIC_REQUEST_EXACT_KEYS,
  buildPublicQuoteRequestPayload,
  calcQuoteProfitability,
  canUserDeleteCatalogProduct,
  canUserWriteCatalog,
  computeCatalogKpis,
  computeProductUnitCostUsd,
  computeSuggestedPriceUsd,
  filterCatalogProducts,
  recalculatePublicRequestAgainstCatalog,
  sanitizeProductForPublic,
  type InternalCatalogProduct
} from './catalogViewModel';

describe('catalogViewModel — Cotizador B2B, Sábana y Vitrina Sanitizada', () => {
  it('verifica el caso real TOM-CHEM-02 (10 × $69.75, costo+flete $450.00): markup 55% vs margen real 35.48%', () => {
    const summary = calcQuoteProfitability(
      [
        {
          cantidad: 10,
          precioUnitarioOfertaUSD: 69.75,
          costoCompraUSD: 40,
          costoFleteUSD: 5
        }
      ],
      0,
      true
    );

    expect(summary.costoTotalUsd).toBe(450);
    expect(summary.ventaNetaSinIvaUsd).toBe(697.5);
    expect(summary.gananciaNetaUsd).toBe(247.5);
    expect(summary.ivaUsd).toBe(111.6);
    expect(summary.totalConIvaUsd).toBe(809.1);
    expect(summary.markupPct).toBe(55);
    expect(summary.realMarginPct).toBe(35.48);
    expect(summary.isBelowCost).toBe(false);
  });

  it('detecta operación a pérdida (isBelowCost = true) cuando un descuento supera la ganancia bruta', () => {
    const summary = calcQuoteProfitability(
      [
        {
          cantidad: 10,
          precioUnitarioOfertaUSD: 69.75,
          costoCompraUSD: 40,
          costoFleteUSD: 5
        }
      ],
      300,
      true
    );

    // Venta neta: 697.50 - 300 = 397.50 < Costo 450.00 -> Ganancia -52.50
    expect(summary.ventaNetaSinIvaUsd).toBe(397.5);
    expect(summary.gananciaNetaUsd).toBe(-52.5);
    expect(summary.isBelowCost).toBe(true);
    expect(summary.markupPct).toBe(-11.67);
    expect(summary.realMarginPct).toBe(-13.21);
  });

  it('computeProductUnitCostUsd y computeSuggestedPriceUsd operan en centavos exactos tolerando variantes de campos', () => {
    expect(
      computeProductUnitCostUsd({ costoBaseUSD: 19.99, fleteUSD: 5.01 })
    ).toBe(25);
    expect(computeSuggestedPriceUsd(40, 5, 55)).toBe(69.75);
  });

  it('sanitizeProductForPublic emite exactamente las 14 claves de firestore.rules y purga costos, fletes, márgenes y proveedor', () => {
    const dirtyProduct = {
      id: 'prod-tom-02',
      codigo: 'tom-chem-02',
      nombre: 'Toma de Oxígeno Chemetron',
      marcaModelo: 'Chemetron NFPA 99',
      categoria: 'Gases Medicinales',
      incluyeEspecificaciones: 'Cuerpo cromado',
      unidad: 'und',
      garantia: '12 Meses',
      tiempoEntrega: 'Inmediata',
      stockDisponible: 14,
      precioVentaUSD: 69.75,
      fotoUrl: 'https://example.com/toma.png',
      publicado: true,
      updatedAt: '2026-12-16T08:00:00.000Z',
      costoCompraUSD: 40,
      costoBaseUSD: 40,
      costoFleteUSD: 5,
      fleteUSD: 5,
      porcentajeMargen: 55,
      margenPorcentaje: 55,
      proveedor: 'Proveedor Confidencial LLC'
    };

    const clean = sanitizeProductForPublic(dirtyProduct);
    const keys = Object.keys(clean).sort();
    expect(keys).toEqual([...PUBLIC_PRODUCT_EXACT_KEYS].sort());
    expect(keys).toHaveLength(14);
    expect('costoCompraUSD' in clean).toBe(false);
    expect('costoBaseUSD' in clean).toBe(false);
    expect('costoFleteUSD' in clean).toBe(false);
    expect('porcentajeMargen' in clean).toBe(false);
    expect('proveedor' in clean).toBe(false);
    expect(clean.codigo).toBe('TOM-CHEM-02');
    expect(clean.precioVentaUSD).toBe(69.75);
    expect(typeof clean.publicado).toBe('boolean');
  });

  it('buildPublicQuoteRequestPayload construye exactamente las 23 claves permitidas con estadoCotizacion = "Solicitud Web Cliente"', () => {
    const payload = buildPublicQuoteRequestPayload(
      {
        nombreContacto: 'Ing. Carlos Pérez',
        clinicaEmpresa: 'Centro Médico Caracas',
        rifCliente: 'j-00012345-6',
        telefonoContacto: '0414-1234567',
        observaciones: 'Urgente para quirófano 3'
      },
      [
        {
          codigo: 'TOM-CHEM-02',
          nombre: 'Toma Oxígeno',
          cantidad: 4,
          precioVentaUSD: 69.75
        },
        {
          codigo: 'MAN-NFPA-01',
          nombre: 'Manifold Automático',
          cantidad: 1,
          precioVentaUSD: 0 // Bajo cotización
        }
      ]
    );

    const keys = Object.keys(payload).sort();
    expect(keys).toEqual([...PUBLIC_REQUEST_EXACT_KEYS].sort());
    expect(keys).toHaveLength(23);
    expect(payload.estadoCotizacion).toBe('Solicitud Web Cliente');
    expect(payload.aplicaIVA).toBe(false);
    expect(payload.subtotalUSD).toBe(279);
    expect(payload.totalUSD).toBe(279);
    expect(payload.items).toHaveLength(2);
  });

  it('buildPublicQuoteRequestPayload rechaza carritos vacíos o mayores a 100 ítems', () => {
    expect(() =>
      buildPublicQuoteRequestPayload({ nombreContacto: 'Ana' }, [])
    ).toThrow();

    const tooMany = Array.from({ length: 101 }, (_, i) => ({
      codigo: `P-${i}`,
      nombre: `Prod ${i}`,
      cantidad: 1,
      precioVentaUSD: 10
    }));
    expect(() =>
      buildPublicQuoteRequestPayload(
        { nombreContacto: 'Clínica Norte' },
        tooMany
      )
    ).toThrow();
  });

  it('filterCatalogProducts con status NO_PRICE aísla exactamente los ítems en $0.00', () => {
    const catalog: InternalCatalogProduct[] = [
      {
        id: '1',
        codigo: 'EQ-01',
        nombre: 'Toma Oxígeno',
        categoria: 'Gases',
        precioVentaUSD: 69.75,
        publicado: true
      },
      {
        id: '2',
        codigo: 'EQ-02',
        nombre: 'Chiller Industrial',
        categoria: 'HVAC',
        precioVentaUSD: 0,
        publicado: false
      },
      {
        id: '3',
        codigo: 'EQ-03',
        nombre: 'Planta de Vacío',
        categoria: 'Gases',
        precioVentaUSD: 0,
        publicado: false
      }
    ];

    expect(
      filterCatalogProducts(catalog, { status: 'NO_PRICE' }).map((p) => p.codigo)
    ).toEqual(['EQ-02', 'EQ-03']);
    expect(
      filterCatalogProducts(catalog, { status: 'WITH_PRICE' }).map((p) => p.codigo)
    ).toEqual(['EQ-01']);
    expect(
      filterCatalogProducts(catalog, { status: 'PUBLISHED' }).map((p) => p.codigo)
    ).toEqual(['EQ-01']);
  });

  it('recalculatePublicRequestAgainstCatalog ignora precios adulterados desde navegador público y restaura precios/costos internos', () => {
    const internalCatalog: InternalCatalogProduct[] = [
      {
        id: 'prod-1',
        codigo: 'TOM-CHEM-02',
        nombre: 'Toma de Oxígeno Chemetron',
        categoria: 'Gases',
        unidad: 'UND',
        costoCompraUSD: 40,
        costoFleteUSD: 5,
        precioVentaUSD: 69.75
      }
    ];

    // Solicitud web donde un atacante manipuló el precio a $1.00 e incluyó un código inexistente
    const tamperedRequest = {
      aplicaIVA: true,
      items: [
        {
          codigo: 'TOM-CHEM-02',
          nombre: 'Toma Manipulada',
          marcaModelo: '',
          unidad: 'UND',
          cantidad: 10,
          precioUnitarioOfertaUSD: 1.0
        },
        {
          codigo: 'FAKE-999',
          nombre: 'Inexistente',
          marcaModelo: '',
          unidad: 'UND',
          cantidad: 2,
          precioUnitarioOfertaUSD: 500
        }
      ]
    };

    const result = recalculatePublicRequestAgainstCatalog(
      tamperedRequest,
      internalCatalog
    );

    expect(result.matchedCount).toBe(1);
    expect(result.unmatchedCodes).toEqual(['FAKE-999']);
    expect(result.recalculatedItems[0].precioUnitarioOfertaUSD).toBe(69.75);
    expect(result.recalculatedItems[0].costoUnitarioUSD).toBe(45);
    expect(result.recalculatedItems[1].precioUnitarioOfertaUSD).toBe(0);
    expect(result.profitability.ventaNetaSinIvaUsd).toBe(697.5);
    expect(result.profitability.costoTotalUsd).toBe(450);
  });

  it('computeCatalogKpis contabiliza totales, publicados, sin precio, categorías y solicitudes pendientes', () => {
    const products: InternalCatalogProduct[] = [
      {
        id: '1',
        codigo: 'A',
        nombre: 'A',
        categoria: 'Cat1',
        precioVentaUSD: 50,
        publicado: true
      },
      {
        id: '2',
        codigo: 'B',
        nombre: 'B',
        categoria: 'Cat2',
        precioVentaUSD: 0,
        publicado: false
      }
    ];
    const requests = [
      { estadoCotizacion: 'Solicitud Web Cliente' },
      { estadoCotizacion: 'CONVERTIDA' }
    ];

    const kpis = computeCatalogKpis(products, requests);
    expect(kpis.totalProducts).toBe(2);
    expect(kpis.publishedCount).toBe(1);
    expect(kpis.noPriceCount).toBe(1);
    expect(kpis.categoriesCount).toBe(2);
    expect(kpis.pendingWebRequestsCount).toBe(1);
  });

  it('canUserWriteCatalog y canUserDeleteCatalogProduct respetan RBAC de salesCatalog / catalogo_publico', () => {
    expect(canUserWriteCatalog('CEO', true)).toBe(true);
    expect(canUserWriteCatalog('DIRECTOR_OPERACIONES', false)).toBe(true);
    expect(canUserWriteCatalog('COORDINADOR_SEDE', false)).toBe(true);
    expect(canUserWriteCatalog('ADMINISTRACION_FINANZAS', false)).toBe(true);
    expect(canUserWriteCatalog('CONTADORA_SENIAT', false)).toBe(false);

    expect(canUserDeleteCatalogProduct('CEO', false)).toBe(true);
    expect(canUserDeleteCatalogProduct('ADMINISTRACION_FINANZAS', false)).toBe(
      false
    );
  });
});
