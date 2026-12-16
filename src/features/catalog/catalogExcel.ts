import {
  hoyCaracasISO,
  roundMoney
} from '../../domain/finance/treasuryMath.js';
import {
  exportSheetsToExcel,
  type ExcelColumnDefinition
} from '../../shared/lib/exportExcel';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  computeProductUnitCostUsd,
  computeSuggestedPriceUsd,
  type InternalCatalogProduct
} from './catalogViewModel';

const MAX_EXCEL_BYTES = 10 * 1024 * 1024;

export interface CatalogExcelImportResult {
  parsedProducts: InternalCatalogProduct[];
  skippedRows: number;
}

function extractExcelCellValue(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) =>
          part && typeof part === 'object' && 'text' in part
            ? String((part as { text?: unknown }).text ?? '')
            : ''
        )
        .join('');
    }
    if ('formula' in obj || 'sharedFormula' in obj) {
      return extractExcelCellValue(obj.result);
    }
    if ('text' in obj && obj.text !== undefined) {
      return typeof obj.text === 'object'
        ? extractExcelCellValue(obj.text)
        : String(obj.text);
    }
    if ('error' in obj) return '';
    return String(val);
  }
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return val;
  }
  return String(val);
}

function pickField(
  row: Record<string, unknown>,
  candidates: readonly string[]
): unknown {
  for (const key of candidates) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
      return row[key];
    }
  }
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase(), v);
  }
  for (const key of candidates) {
    const found = lowerMap.get(key.toLowerCase());
    if (found !== undefined && found !== null && found !== '') {
      return found;
    }
  }
  return undefined;
}

function safeNonNegNumber(raw: unknown, fallback = 0): number {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const num =
    typeof raw === 'number'
      ? raw
      : Number(String(raw).replace(/,/g, '.').trim());
  if (!Number.isFinite(num) || num < 0) return fallback;
  return roundMoney(num);
}

/**
 * Lee y valida una sábana `.xlsx` usando importación dinámica de `exceljs`
 * (bloqueando `.xls` binarios antiguos y archivos `> 10 MB`).
 */
export async function importCatalogFromExcel(
  file: File
): Promise<CatalogExcelImportResult> {
  if (!file) {
    throw new Error('Selecciona un archivo Excel (.xlsx) válido.');
  }

  const lowerName = String(file.name || '').trim().toLowerCase();
  if (lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')) {
    throw new Error(
      'Por seguridad no se admite el formato antiguo .xls. Guárdalo en Excel como .xlsx e inténtalo de nuevo.'
    );
  }

  if (file.size > MAX_EXCEL_BYTES) {
    throw new Error('El archivo supera el límite máximo permitido de 10 MB.');
  }

  const buffer = await file.arrayBuffer();
  const excelMod = await import('exceljs');
  const ExcelJS =
    (excelMod as unknown as { default?: typeof excelMod }).default || excelMod;

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const firstSheet = workbook.worksheets[0];
  if (!firstSheet || firstSheet.rowCount < 2) {
    throw new Error('El archivo Excel está vacío o no contiene filas de datos.');
  }

  const headers: Record<number, string> = {};
  firstSheet.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const headerTxt = String(extractExcelCellValue(cell.value) ?? '').trim();
    if (headerTxt) {
      headers[colNumber] = headerTxt;
    }
  });

  const colIndexes = Object.keys(headers).map(Number);
  if (colIndexes.length === 0) {
    throw new Error('No se detectaron encabezados de columna en la primera fila.');
  }

  const parsedProducts: InternalCatalogProduct[] = [];
  let skippedRows = 0;

  for (let rowIdx = 2; rowIdx <= firstSheet.rowCount; rowIdx += 1) {
    const row = firstSheet.getRow(rowIdx);
    if (!row || !row.hasValues) continue;

    const rowObj: Record<string, unknown> = {};
    let hasValues = false;

    for (const colIdx of colIndexes) {
      const rawVal = row.getCell(colIdx).value;
      if (rawVal === null || rawVal === undefined) continue;
      const cleanVal = extractExcelCellValue(rawVal);
      if (typeof cleanVal === 'string' && cleanVal.trim() === '') continue;
      rowObj[headers[colIdx]] = cleanVal;
      hasValues = true;
    }

    if (!hasValues) continue;

    const rawCode = pickField(rowObj, ['Codigo', 'Código', 'SKU', 'Code']);
    const rawName = pickField(rowObj, [
      'Nombre_Equipo',
      'Nombre',
      'Equipo',
      'Producto'
    ]);

    if (!rawCode && !rawName) {
      skippedRows += 1;
      continue;
    }

    const codigo = String(
      rawCode || `EQ-IMP-${String(parsedProducts.length + 1).padStart(3, '0')}`
    )
      .trim()
      .toUpperCase();

    const nombre = String(rawName || 'EQUIPO IMPORTADO').trim();
    const costoCompraUSD = safeNonNegNumber(
      pickField(rowObj, [
        'Costo_Compra_USD',
        'Costo',
        'Costo_Base_USD',
        'CostoBase'
      ]),
      0
    );
    const costoFleteUSD = safeNonNegNumber(
      pickField(rowObj, ['Costo_Flete_USD', 'Flete', 'Flete_USD']),
      0
    );
    const porcentajeMargen = safeNonNegNumber(
      pickField(rowObj, ['Porcentaje_Ganancia', 'Margen', 'Markup']),
      35
    );
    const presetPrice = safeNonNegNumber(
      pickField(rowObj, [
        'Precio_Venta_Preestablecido_USD',
        'Precio_Venta',
        'Precio_USD',
        'Precio'
      ]),
      0
    );

    const precioVentaUSD =
      presetPrice > 0
        ? presetPrice
        : costoCompraUSD + costoFleteUSD > 0
        ? computeSuggestedPriceUsd(
            costoCompraUSD,
            costoFleteUSD,
            porcentajeMargen
          )
        : 0;

    const stockRaw = Number(
      pickField(rowObj, ['Stock_Disponible', 'Stock']) ?? 1
    );
    const stockDisponible = Number.isFinite(stockRaw) ? stockRaw : 0;

    const pubRaw = pickField(rowObj, ['Publicado_Vitrina', 'Publicado']);
    const explicitPublished =
      pubRaw !== undefined
        ? ['true', '1', 'si', 'sí', 'publicado'].includes(
            String(pubRaw).trim().toLowerCase()
          )
        : undefined;

    const rawFoto = String(
      pickField(rowObj, ['URL_Foto_Opcional', 'Foto_URL', 'Foto']) || ''
    ).trim();

    parsedProducts.push({
      id: codigo.replace(/[^A-Za-z0-9_-]/g, '_'),
      codigo,
      nombre,
      marcaModelo: String(
        pickField(rowObj, ['Marca_Modelo', 'Marca', 'Modelo']) || ''
      ).trim(),
      categoria: String(
        pickField(rowObj, ['Categoria', 'Categoría']) ||
          DEFAULT_PRODUCT_CATEGORIES[0]
      ).trim(),
      incluyeEspecificaciones: String(
        pickField(rowObj, [
          'Incluye_Especificaciones',
          'Descripcion',
          'Descripción',
          'Especificaciones'
        ]) || ''
      ).trim(),
      unidad: String(pickField(rowObj, ['Unidad']) || 'UND')
        .trim()
        .toUpperCase(),
      garantia: String(
        pickField(rowObj, ['Garantia', 'Garantía']) || '12 Meses'
      ).trim(),
      tiempoEntrega: String(
        pickField(rowObj, ['Tiempo_Entrega', 'Entrega']) || 'Entrega Inmediata'
      ).trim(),
      stockDisponible,
      costoCompraUSD,
      costoFleteUSD,
      porcentajeMargen,
      precioVentaUSD,
      fotoUrl: rawFoto,
      publicado: explicitPublished,
      updatedAt: new Date().toISOString()
    });
  }

  if (parsedProducts.length === 0) {
    throw new Error('No se encontraron productos válidos para importar.');
  }

  return { parsedProducts, skippedRows };
}

/**
 * Exporta la sábana de catálogo a Excel mediante `exportSheetsToExcel` (`exceljs` dinámico).
 */
export async function exportCatalogToExcel(
  products: InternalCatalogProduct[],
  includeCosts = true
): Promise<void> {
  const columns: ExcelColumnDefinition[] = [
    { header: 'Codigo', key: 'Codigo', width: 18 },
    { header: 'Nombre_Equipo', key: 'Nombre_Equipo', width: 38 },
    { header: 'Marca_Modelo', key: 'Marca_Modelo', width: 24 },
    { header: 'Categoria', key: 'Categoria', width: 32 },
    {
      header: 'Incluye_Especificaciones',
      key: 'Incluye_Especificaciones',
      width: 40
    },
    { header: 'Unidad', key: 'Unidad', width: 10 },
    { header: 'Garantia', key: 'Garantia', width: 16 },
    { header: 'Tiempo_Entrega', key: 'Tiempo_Entrega', width: 20 },
    { header: 'Stock_Disponible', key: 'Stock_Disponible', width: 14 }
  ];

  if (includeCosts) {
    columns.push(
      {
        header: 'Costo_Compra_USD',
        key: 'Costo_Compra_USD',
        width: 18,
        numFmt: '#,##0.00'
      },
      {
        header: 'Costo_Flete_USD',
        key: 'Costo_Flete_USD',
        width: 16,
        numFmt: '#,##0.00'
      },
      {
        header: 'Costo_Total_Unit_USD',
        key: 'Costo_Total_Unit_USD',
        width: 20,
        numFmt: '#,##0.00'
      },
      {
        header: 'Porcentaje_Ganancia',
        key: 'Porcentaje_Ganancia',
        width: 18,
        numFmt: '#,##0.00'
      }
    );
  }

  columns.push(
    {
      header: 'Precio_Venta_Preestablecido_USD',
      key: 'Precio_Venta_Preestablecido_USD',
      width: 24,
      numFmt: '#,##0.00'
    },
    { header: 'Publicado_Vitrina', key: 'Publicado_Vitrina', width: 16 },
    { header: 'URL_Foto_Opcional', key: 'URL_Foto_Opcional', width: 32 }
  );

  const rows = (products || []).map((p) => ({
    Codigo: p.codigo,
    Nombre_Equipo: p.nombre,
    Marca_Modelo: p.marcaModelo || '',
    Categoria: p.categoria || '',
    Incluye_Especificaciones: p.incluyeEspecificaciones || '',
    Unidad: p.unidad || 'UND',
    Garantia: p.garantia || '12 Meses',
    Tiempo_Entrega: p.tiempoEntrega || 'Consultar',
    Stock_Disponible: Number(p.stockDisponible ?? 0),
    Costo_Compra_USD: Number(p.costoCompraUSD ?? 0),
    Costo_Flete_USD: Number(p.costoFleteUSD ?? 0),
    Costo_Total_Unit_USD: computeProductUnitCostUsd(p),
    Porcentaje_Ganancia: Number(p.porcentajeMargen ?? 0),
    Precio_Venta_Preestablecido_USD: Number(p.precioVentaUSD ?? 0),
    Publicado_Vitrina: p.publicado ? 'SI' : 'NO',
    URL_Foto_Opcional:
      p.fotoUrl && !p.fotoUrl.startsWith('data:') ? p.fotoUrl : ''
  }));

  await exportSheetsToExcel(`Sabana_Catalogo_IGC_${hoyCaracasISO()}`, [
    {
      name: 'Sabana_Equipos_IGC',
      columns,
      rows
    }
  ]);
}
