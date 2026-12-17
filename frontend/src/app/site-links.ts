import type { PublicFooterLinks } from '@/shared/layouts'

/**
 * Contacto y redes del footer público (decisión 3.a de 1A-1). Cada enlace sale de una variable de
 * entorno y, sin valor válido, no se muestra: nunca enlaces rotos ni datos inventados.
 */
export type SiteLinks = PublicFooterLinks

type SiteLinksEnv = Pick<
  ImportMetaEnv,
  'VITE_CONTACT_EMAIL' | 'VITE_SUPPORT_WHATSAPP' | 'VITE_INSTAGRAM_URL' | 'VITE_FACEBOOK_URL'
>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function httpsUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

/** Número en formato internacional (p. ej. "+56 9 1234 5678") → enlace de WhatsApp. */
function whatsappUrl(value: string | undefined): string | undefined {
  const digits = (value ?? '').replace(/[\s()+-]/g, '')
  return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}` : undefined
}

export function siteLinksFrom(env: SiteLinksEnv): SiteLinks {
  const email = env.VITE_CONTACT_EMAIL?.trim()
  return {
    contact: email && EMAIL.test(email) ? `mailto:${email}` : undefined,
    whatsapp: whatsappUrl(env.VITE_SUPPORT_WHATSAPP),
    instagram: httpsUrl(env.VITE_INSTAGRAM_URL),
    facebook: httpsUrl(env.VITE_FACEBOOK_URL),
  }
}

export const SITE_LINKS: SiteLinks = siteLinksFrom(import.meta.env)
