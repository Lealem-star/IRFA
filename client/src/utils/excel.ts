import * as XLSX from 'xlsx';

function excelSafe(value: unknown): string | number | boolean {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'boolean') return value;
  if (value == null) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

export function downloadExcel(filename: string, sheetName: string, rows: unknown[][]): void {
  const safeRows = rows.map((row) => row.map(excelSafe));
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(safeRows);
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function readExcelRows(file: ArrayBuffer): Record<string, string>[] {
  const workbook = XLSX.read(file, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((cell) => String(cell).trim());
  return matrix.slice(1).filter((row) => row.some((cell) => String(cell).trim() !== '')).map((row) => {
    const item: Record<string, string> = {};
    headers.forEach((header, index) => {
      if (header) item[header] = String(row[index] ?? '').trim();
    });
    return item;
  });
}
