import type { LegalDocument } from './types'

/**
 * Política de privacidad (RB-08). El texto lo entrega Pedro (la IA no redacta textos legales, D-23).
 * Mientras `sections` esté vacío, la página muestra "Texto en preparación".
 * Sin el texto aprobado no se despliega (bloqueo de 5B-1).
 */
export const PRIVACIDAD: LegalDocument = {
  title: 'Política de privacidad',
  updatedAt: '',
  sections: [],
}
