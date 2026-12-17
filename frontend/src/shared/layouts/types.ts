/** Enlaces opcionales del footer público (spec 1A-1, decisión 3.a): solo se muestran los que existen. */
export interface PublicFooterLinks {
  /** `mailto:` del correo de contacto. */
  contact?: string
  /** Enlace `https://wa.me/…` del soporte por WhatsApp. */
  whatsapp?: string
  instagram?: string
  facebook?: string
}
