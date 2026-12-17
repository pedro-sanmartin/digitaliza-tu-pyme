import type { LegalDocument } from './types'

/**
 * Términos y condiciones. El texto lo entrega Pedro (la IA no redacta textos legales, D-23).
 * Mientras `sections` esté vacío, la página muestra "Texto en preparación".
 * Sin el texto aprobado no se despliega (bloqueo de 5B-1).
 */
export const TERMINOS: LegalDocument = {
  title: 'Términos y condiciones',
  updatedAt: '',
  sections: [],
}
