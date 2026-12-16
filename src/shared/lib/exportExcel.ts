export interface ExcelColumnDefinition {
  header: string;
  key: string;
  width?: number;
  numFmt?: string;
}

export interface ExcelSheetDefinition {
  name: string;
  columns: ExcelColumnDefinition[];
  rows: Array<Record<string, unknown>>;
}

function sanitizeSheetName(rawName: string, fallbackIndex: number): string {
  const cleaned = String(rawName || '')
    .replace(/[\\/*?:[\]]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Hoja_${fallbackIndex + 1}`;
}

/**
 * Genera y descarga un libro `.xlsx` real con estilo corporativo usando carga dinámica de `exceljs`
 * para mantener liviano el bundle inicial y evitar dependencias legacy vulnerables.
 */
export async function exportSheetsToExcel(
  filename: string,
  sheets: ExcelSheetDefinition[]
): Promise<void> {
  if (!Array.isArray(sheets) || sheets.length === 0) {
    throw new Error('Se requiere al menos una hoja para exportar a Excel.');
  }

  const mod = await import('exceljs');
  const ExcelJS =
    (mod as unknown as { default?: typeof mod }).default || mod;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IGC INTEGRA CMMS-ERP v3.0';
  workbook.created = new Date();

  sheets.forEach((sheetSpec, idx) => {
    const ws = workbook.addWorksheet(sanitizeSheetName(sheetSpec.name, idx), {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    ws.columns = sheetSpec.columns.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width ?? 18
    }));

    const headerRow = ws.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' }
      };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: 'FFFFFFFF' }
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'left'
      };
    });

    sheetSpec.rows.forEach((rowObj) => {
      const addedRow = ws.addRow(rowObj);
      addedRow.height = 19;
      sheetSpec.columns.forEach((col, colIdx) => {
        const cell = addedRow.getCell(colIdx + 1);
        if (col.numFmt && typeof cell.value === 'number') {
          cell.numFmt = col.numFmt;
        }
        cell.font = {
          name: 'Calibri',
          size: 10,
          color: { argb: 'FF0F172A' }
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
      });
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  const cleanFilename = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename}.xlsx`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = cleanFilename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
