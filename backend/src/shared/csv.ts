/**
 * CSV para Excel en español (inventario, spec 2B-1 decisión 5; reportes, spec 3C-1): separador `;`, UTF-8 con BOM
 * para que las tildes se vean bien, y líneas CRLF.
 */

export const CSV_SEPARATOR = ';'
const BOM = '﻿'
const LINE_END = '\r\n'

/** Una celda que empieza así se interpreta como fórmula en Excel o LibreOffice (inyección de fórmulas). */
const FORMULA_START = /^[=+\-@\t\r]/

/** Neutraliza fórmulas con un apóstrofo y encierra entre comillas lo que lo necesita. */
export function csvCell(value: string | number): string {
  let text = String(value)
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`
  if (/[";\r\n]/.test(text) || text !== text.trim()) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return BOM + rows.map((row) => row.map(csvCell).join(CSV_SEPARATOR)).join(LINE_END) + LINE_END
}
