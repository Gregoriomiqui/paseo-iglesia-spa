export type LegalDocumentId = 'privacy' | 'terms'

export interface LegalSection {
  /** Stable slug, used as the anchor. */
  id: string
  heading: string
  paragraphs: string[]
  items?: string[]
}

export interface LegalDocument {
  id: LegalDocumentId
  title: string
  /** Version date `YYYY-MM-DD`. Bump it in the same commit as any substantive change. */
  version: string
  effectiveDate: string
  sections: LegalSection[]
}
