/** Una sección de un texto legal: título y párrafos en texto plano (sin HTML). */
export interface LegalSection {
  heading: string
  paragraphs: string[]
}

export interface LegalDocument {
  title: string
  /** Fecha de la versión vigente (AAAA-MM-DD); vacía mientras no haya texto. */
  updatedAt: string
  /** Texto de demostración (D-27): la página muestra el aviso de que no tiene validez legal. */
  demo?: boolean
  sections: LegalSection[]
}
