// Factures des annonceurs professionnels.
// Module pur pour les calculs ; la configuration vient des variables d'environnement.

export type VatMode = 'incluse' | 'aucune'

export interface InvoiceConfig {
  /** Régime de TVA. Par défaut « incluse » : les prix du site sont TTC, TVA à 18 % comprise. */
  vat: VatMode
  /** Mention ajoutée sous les totaux, par exemple la raison d'une absence de TVA. */
  note: string
  address: string
}

export const VAT_RATE = 0.18

/** Mentions de l'émetteur, reprises du papier à en-tête de Nivel SARL. */
export const ISSUER = {
  name: 'NIVEL SARL',
  activity: 'Ingénierie logicielle et solutions numériques',
  rccm: 'MA.BKO.2016.B.6470',
  nif: '083334151J',
  phone: '+223 73 03 46 03',
  email: 'contact@nivel.africa',
  website: 'nivel.africa',
}

/**
 * Configuration des factures. Les prix du site sont TTC, TVA à 18 % incluse : c'est le réglage par défaut.
 * FACTURE_TVA=aucune retire la ligne de TVA ; FACTURE_TVA=desactivee coupe les factures (renvoie null).
 */
export function getInvoiceConfig(env: Record<string, string | undefined> = process.env): InvoiceConfig | null {
  const vat = env.FACTURE_TVA?.trim() || 'incluse'
  if (vat !== 'incluse' && vat !== 'aucune') return null
  return { vat, note: env.FACTURE_MENTION?.trim() ?? '', address: env.FACTURE_ADRESSE?.trim() || 'Bamako, Mali' }
}

export interface InvoiceTotals {
  /** Montant hors taxes, en francs entiers. */
  net: number
  /** TVA, ou null quand la facture n'en porte pas. */
  vat: number | null
  total: number
}

/** Les prix du site sont ceux que paie le client : avec TVA « incluse », on en extrait le hors-taxes. */
export function computeInvoiceTotals(amount: number, mode: VatMode): InvoiceTotals {
  if (mode === 'aucune') return { net: amount, vat: null, total: amount }
  const net = Math.round(amount / (1 + VAT_RATE))
  return { net, vat: amount - net, total: amount }
}

/** Numéro de facture lisible, par exemple « SUG-2026-0007 ». La suite est continue, sans trou. */
export function formatInvoiceNumber(sequence: number, date: Date): string {
  return `SUG-${date.getUTCFullYear()}-${String(sequence).padStart(4, '0')}`
}

export const INVOICE_COMPANY_MAX = 80
export const INVOICE_NIF_MAX = 30

/** Nettoie les coordonnées de facturation saisies par le client. Null si le nom manque. */
export function parseInvoiceDetails(company: unknown, nif: unknown): { company: string; nif: string | null } | null {
  if (typeof company !== 'string') return null
  const name = company.replace(/\s+/g, ' ').trim().slice(0, INVOICE_COMPANY_MAX)
  if (!name) return null
  const cleanNif = typeof nif === 'string' ? nif.replace(/\s+/g, ' ').trim().slice(0, INVOICE_NIF_MAX) : ''
  return { company: name, nif: cleanNif || null }
}
