/**
 * Guarda en el equipo un archivo descargado con el token de la sesión (CSV de inventario, spec 2B-2;
 * de ventas, spec 3C-2): un enlace temporal a un `blob:` que se libera al rato.
 */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
