/** Una sección de un texto legal: título y párrafos en texto plano (sin HTML). */
export interface LegalSection {
  heading: string
  paragraphs: string[]
}

export interface LegalDocument {
  title: string
  /** Fecha de la versión vigente (AAAA-MM-DD); vacía mientras el texto no esté aprobado. */
  updatedAt: string
  sections: LegalSection[]
}
