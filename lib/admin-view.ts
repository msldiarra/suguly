// Tri et résumé des réservations pour le tableau de bord.
// Module pur : aucune dépendance à la base, pour pouvoir être testé seul.

import { bookingPeriod, broadcastHours, describePeriod, formatDateLong, formatFcfa, isFormulaId } from './ecran'

export interface AdminBooking {
  reference: string
  formula: string
  startDate: Date
  endDate: Date
  amount: number
  whatsapp: string
  paymentStatus: string
  contentStatus: string
  refundedAt: Date | null
  isTest: boolean
  slot?: string | null
  paymentProvider?: string | null
}

export const ADMIN_VIEWS = ['a-traiter', 'a-diffuser', 'terminees', 'non-payees', 'tests'] as const
export type AdminView = (typeof ADMIN_VIEWS)[number]

export const VIEW_LABELS: Record<AdminView, string> = {
  'a-traiter': 'À vérifier',
  'a-diffuser': 'À diffuser',
  terminees: 'Terminées',
  'non-payees': 'Non payées',
  tests: 'Tests',
}

export function isAdminView(value: unknown): value is AdminView {
  return typeof value === 'string' && (ADMIN_VIEWS as readonly string[]).includes(value)
}

const day = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())

/** Vrai si la réservation doit passer sur l'écran le jour donné. */
export function isOnAir(booking: AdminBooking, today: Date): boolean {
  return day(booking.startDate) <= day(today) && day(today) <= day(booking.endDate)
}

/** Range une réservation dans un seul onglet. */
export function viewOf(booking: AdminBooking, today: Date): AdminView {
  if (booking.isTest) return 'tests'
  if (booking.paymentStatus !== 'PAID') return 'non-payees'
  if (booking.refundedAt || booking.contentStatus === 'REJECTED' || booking.contentStatus === 'BROADCAST') return 'terminees'
  if (booking.contentStatus === 'PENDING') return 'a-traiter'
  // Validée : à diffuser tant que sa période n'est pas passée.
  return day(booking.endDate) >= day(today) ? 'a-diffuser' : 'terminees'
}

export function countByView(bookings: AdminBooking[], today: Date): Record<AdminView, number> {
  const counts: Record<AdminView, number> = { 'a-traiter': 0, 'a-diffuser': 0, terminees: 0, 'non-payees': 0, tests: 0 }
  for (const booking of bookings) counts[viewOf(booking, today)] += 1
  return counts
}

export interface AdminStats {
  started: number
  paid: number
  unpaid: number
  /** Part des réservations commencées qui ont été payées, en pourcentage entier. */
  conversion: number | null
  collected: number
  refunded: number
  net: number
  personal: number
  ads: number
  onAirToday: number
}

/** Chiffres de la période, réservations de test exclues. */
export function computeStats(bookings: AdminBooking[], today: Date): AdminStats {
  const real = bookings.filter((booking) => !booking.isTest)
  const paid = real.filter((booking) => booking.paymentStatus === 'PAID')
  const collected = paid.reduce((sum, booking) => sum + booking.amount, 0)
  const refunded = paid.filter((booking) => booking.refundedAt).reduce((sum, booking) => sum + booking.amount, 0)
  return {
    started: real.length,
    paid: paid.length,
    unpaid: real.length - paid.length,
    conversion: real.length > 0 ? Math.round((paid.length / real.length) * 100) : null,
    collected,
    refunded,
    net: collected - refunded,
    personal: paid.filter((booking) => booking.formula === 'PERSO').length,
    ads: paid.filter((booking) => booking.formula !== 'PERSO').length,
    onAirToday: paid.filter(
      (booking) => booking.contentStatus === 'APPROVED' && !booking.refundedAt && isOnAir(booking, today)
    ).length,
  }
}

export type ClientMessage = 'approved' | 'rejected' | 'broadcast' | 'refunded' | 'unpaid'

export const CLIENT_MESSAGE_LABELS: Record<ClientMessage, string> = {
  approved: 'Prévenir : validé',
  rejected: 'Prévenir : refusé',
  broadcast: 'Envoyer la photo',
  refunded: 'Prévenir : remboursé',
  unpaid: 'Demander ce qui a bloqué',
}

/** Messages utiles au client selon l'état de sa réservation. */
export function clientMessagesFor(booking: AdminBooking): ClientMessage[] {
  if (booking.paymentStatus !== 'PAID') return ['unpaid']
  if (booking.refundedAt) return ['refunded']
  if (booking.contentStatus === 'APPROVED') return ['approved']
  if (booking.contentStatus === 'REJECTED') return ['rejected']
  if (booking.contentStatus === 'BROADCAST') return ['broadcast']
  return []
}

export function clientMessageText(booking: AdminBooking, kind: ClientMessage): string {
  const period = isFormulaId(booking.formula) ? describePeriod(booking.formula, booking.startDate, booking.slot) : ''
  switch (kind) {
    case 'approved':
      return `Bonjour, ici Suguly. Votre message ${booking.reference} est validé. Diffusion : ${period}. Nous vous enverrons la photo de votre message à l’écran.`
    case 'rejected':
      return `Bonjour, ici Suguly. Nous ne pouvons pas diffuser le contenu de votre réservation ${booking.reference} tel quel. Vous pouvez nous envoyer ici une version corrigée, ou demander le remboursement.`
    case 'broadcast':
      return `Bonjour, ici Suguly. Votre message ${booking.reference} est passé sur l’écran. Voici la photo. Merci de votre confiance !`
    case 'refunded':
      return `Bonjour, ici Suguly. Votre réservation ${booking.reference} a été remboursée : ${formatFcfa(booking.amount)} sur ${booking.paymentProvider === 'LOGA' ? 'le compte utilisé pour le paiement' : 'votre compte Orange Money'}.`
    case 'unpaid':
      return 'Bonjour, ici Suguly. Vous avez commencé une réservation sur suguly.com sans la terminer. Avez-vous rencontré une difficulté ? Nous pouvons vous aider.'
  }
}

export function clientMessageLink(booking: AdminBooking, kind: ClientMessage): string {
  return `https://wa.me/223${booking.whatsapp}?text=${encodeURIComponent(clientMessageText(booking, kind))}`
}

/**
 * Consigne pour la personne qui charge l'écran : la référence, les jours et les heures, sans ambiguïté.
 * Exemple : « SUG-AB12CD · le mardi 19 janvier 2027 · de 7 h à 12 h ».
 */
export function broadcastInstruction(booking: AdminBooking): string {
  if (!isFormulaId(booking.formula)) return booking.reference
  const { start, end } = bookingPeriod(booking.formula, booking.startDate)
  const hours = broadcastHours(booking.formula, booking.slot)
  const sameDay = start.getTime() === end.getTime()
  const days = sameDay ? `le ${formatDateLong(start)}` : `du ${formatDateLong(start)} au ${formatDateLong(end)}`
  return `${booking.reference} · ${days} · ${sameDay ? '' : 'chaque jour '}de ${hours.from} à ${hours.to}`
}

/** Lien WhatsApp avec la consigne déjà écrite ; sans numéro configuré, WhatsApp demande le destinataire. */
export function broadcastInstructionLink(booking: AdminBooking, operatorWhatsapp: string | null): string {
  const text = encodeURIComponent(`Suguly, à diffuser : ${broadcastInstruction(booking)}. L’image suit.`)
  return operatorWhatsapp ? `https://wa.me/${operatorWhatsapp}?text=${text}` : `https://wa.me/?text=${text}`
}
