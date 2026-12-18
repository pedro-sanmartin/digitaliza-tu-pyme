/** Enlaces de la tienda (spec 1B-2, alcance 8). La vitrina pública vive en `/t/:slug` (D-09, 3B-1). */

export function storefrontUrl(slug: string, origin: string = globalThis.location.origin): string {
  return `${origin}/t/${encodeURIComponent(slug)}`
}

/** "Compartir por WhatsApp": abre WhatsApp con el mensaje listo y deja elegir el contacto. */
export function whatsappShareUrl(storeName: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`¡Visita mi tienda ${storeName}! ${url}`)}`
}

/** `+56912345678` → `9 1234 5678` (lo que se escribe después del prefijo +56). */
export function formatWhatsapp(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^56/, '')
  if (!/^9\d{8}$/.test(digits)) return ''
  return `${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5)}`
}
