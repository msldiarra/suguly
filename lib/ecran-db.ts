// Accès base et paiement pour les réservations d'écran. Module serveur uniquement.

import { randomInt } from 'crypto'
import { prisma } from './db'
import { createWebPayment, getTransactionStatus, type TransactionStatus } from './orange-money-webpay'
import { createPaymentLink, getPaymentLinkOutcome, type LogaOutcome } from './loga-pay'
import type { FormulaId } from './ecran'
import { notifyPaidBooking } from './notify'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export type PaymentProvider = 'ORANGE' | 'LOGA'

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateReference(): string {
  let code = ''
  for (let i = 0; i < 6; i++) code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]
  return `SUG-${code}`
}

export interface NewAdBooking {
  formula: FormulaId
  startDate: Date
  endDate: Date
  amount: number
  whatsapp: string
  omPhone: string | null
  contentType: 'IMAGE' | 'TEXT'
  messageText: string | null
  image: { data: Buffer; mime: string; name: string } | null
  /** Coordonnées de facturation, quand le client a demandé une facture. */
  invoice?: { company: string; nif: string | null } | null
  /** Créneau d'un message personnel. */
  slot?: string | null
  paymentProvider?: PaymentProvider
}

export async function createAdBooking(input: NewAdBooking) {
  // La référence est aléatoire : on réessaie en cas de collision (très rare).
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.adBooking.create({
        data: {
          reference: generateReference(),
          formula: input.formula,
          startDate: input.startDate,
          endDate: input.endDate,
          amount: input.amount,
          whatsapp: input.whatsapp,
          omPhone: input.omPhone,
          contentType: input.contentType,
          messageText: input.messageText,
          imageData: input.image?.data ?? null,
          imageMime: input.image?.mime ?? null,
          imageName: input.image?.name ?? null,
          invoiceCompany: input.invoice?.company ?? null,
          invoiceNif: input.invoice?.nif ?? null,
          slot: input.slot ?? null,
          paymentProvider: input.paymentProvider ?? 'ORANGE',
        },
        select: { id: true, reference: true, amount: true, whatsapp: true, paymentProvider: true },
      })
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
    }
  }
  throw new Error('Impossible de générer une référence de réservation unique.')
}

/** Crée le paiement chez le prestataire choisi et renvoie l'adresse où envoyer le client. */
export async function startAdBookingPayment(booking: {
  id: number
  reference: string
  amount: number
  whatsapp: string
  paymentProvider: string
}) {
  try {
    if (booking.paymentProvider === 'LOGA') {
      const link = await createPaymentLink({
        amount: booking.amount,
        orderReference: booking.reference,
        phone: booking.whatsapp,
      })
      await prisma.adBooking.update({
        where: { id: booking.id },
        data: { logaLinkId: link.id, logaLinkUrl: link.url, logaPaymentReference: link.paymentReference },
      })
      // Loga ne renvoie pas le client vers le site après le paiement : la page de
      // confirmation lui donne le lien et surveille l'arrivée du paiement.
      return `/confirmation/${booking.reference}`
    }

    const payment = await createWebPayment({
      orderId: booking.reference,
      amount: booking.amount,
      returnUrl: `${SITE_URL}/confirmation/${booking.reference}`,
      cancelUrl: `${SITE_URL}/?annule=1`,
      notifUrl: `${SITE_URL}/api/payments/orangemoney/notify`,
      reference: 'Suguly',
    })

    await prisma.adBooking.update({
      where: { id: booking.id },
      data: { omPayToken: payment.payToken, omNotifToken: payment.notifToken },
    })

    return payment.paymentUrl
  } catch (error) {
    console.error(`[ecran] ${booking.paymentProvider} payment initiation failed:`, error)
    await prisma.adBooking.update({
      where: { id: booking.id },
      data: { paymentStatus: 'PAYMENT_FAILED' },
    })
    throw error
  }
}

async function applyPaymentStatus(bookingId: number, status: TransactionStatus, txnid: string | null) {
  if (status === 'SUCCESS') {
    // updateMany + condition : seul le premier passage à « payé » déclenche l'alerte,
    // même si la notification du prestataire et la vérification de statut arrivent toutes les deux.
    const changed = await prisma.adBooking.updateMany({
      where: { id: bookingId, paymentStatus: { not: 'PAID' } },
      data: { paymentStatus: 'PAID', paidAt: new Date(), ...(txnid ? { omTransactionId: txnid } : {}) },
    })
    if (changed.count > 0) {
      // La facture reçoit son numéro au moment du paiement, pour que la suite suive l'ordre des encaissements.
      await assignInvoiceNumber(bookingId).catch((error) => console.error('[facture] numérotation impossible', error))
      const booking = await prisma.adBooking.findUnique({
        where: { id: bookingId },
        select: {
          reference: true,
          formula: true,
          startDate: true,
          slot: true,
          amount: true,
          whatsapp: true,
          contentType: true,
          messageText: true,
          omTransactionId: true,
          paymentProvider: true,
        },
      })
      if (booking) notifyPaidBooking(booking)
    }
  } else if (status === 'FAILED' || status === 'EXPIRED') {
    // Ne jamais repasser en échec une réservation déjà payée.
    await prisma.adBooking.updateMany({
      where: { id: bookingId, paymentStatus: { not: 'PAID' } },
      data: { paymentStatus: 'PAYMENT_FAILED' },
    })
  }
  // PENDING / INITIATED : on attend le résultat final.
}

/** Traite une notification Orange. Renvoie false si elle ne concerne aucune réservation d'écran. */
export async function handleAdBookingNotification(payload: {
  status: TransactionStatus
  notif_token: string
  txnid?: string
}): Promise<boolean> {
  const booking = await prisma.adBooking.findFirst({
    where: { omNotifToken: payload.notif_token },
    select: { id: true },
  })
  if (!booking) return false

  await applyPaymentStatus(booking.id, payload.status, payload.txnid || null)
  return true
}

/** Traite un webhook Loga déjà authentifié. Renvoie false s'il ne concerne aucune réservation. */
export async function handleLogaNotification(payload: {
  status: LogaOutcome
  paymentReference: string | null
  orderReference: string | null
  amount: number | null
  transactionId: string | null
}): Promise<boolean> {
  const keys = [
    payload.paymentReference ? { logaPaymentReference: payload.paymentReference } : null,
    payload.orderReference ? { reference: payload.orderReference } : null,
  ].filter((key): key is NonNullable<typeof key> => key !== null)
  if (keys.length === 0) return false

  const booking = await prisma.adBooking.findFirst({
    where: { paymentProvider: 'LOGA', OR: keys },
    select: { id: true, reference: true, amount: true },
  })
  if (!booking) return false

  if (payload.status === 'SUCCESS' && payload.amount !== null && payload.amount !== booking.amount) {
    // Montant différent du prix : on ne valide pas tout seul, l'exploitant doit regarder.
    console.error(`[Loga notify] ${booking.reference} : ${payload.amount} reçus pour ${booking.amount} attendus`)
    return true
  }

  await applyPaymentStatus(booking.id, payload.status, payload.transactionId || payload.paymentReference)
  return true
}

const PUBLIC_FIELDS = {
  id: true,
  reference: true,
  formula: true,
  startDate: true,
  endDate: true,
  amount: true,
  paymentStatus: true,
  contentStatus: true,
  omPayToken: true,
  paymentProvider: true,
  logaLinkId: true,
  logaLinkUrl: true,
  slot: true,
  invoiceNumber: true,
  createdAt: true,
} as const

/**
 * Charge une réservation pour la page de confirmation. Si le paiement est encore
 * en attente, interroge le prestataire : la notification peut être en retard ou perdue.
 */
export async function getAdBookingWithFreshStatus(reference: string) {
  const booking = await prisma.adBooking.findUnique({ where: { reference }, select: PUBLIC_FIELDS })
  if (!booking) return null

  if (booking.paymentStatus === 'PENDING' && booking.paymentProvider === 'LOGA' && booking.logaLinkId) {
    try {
      const result = await getPaymentLinkOutcome(booking.logaLinkId)
      await applyPaymentStatus(booking.id, result.status, result.paymentReference)
      return prisma.adBooking.findUnique({ where: { reference }, select: PUBLIC_FIELDS })
    } catch (error) {
      console.error('[ecran] Loga status check failed:', error)
    }
  } else if (booking.paymentStatus === 'PENDING' && booking.omPayToken) {
    try {
      const result = await getTransactionStatus({
        orderId: booking.reference,
        amount: booking.amount,
        payToken: booking.omPayToken,
      })
      await applyPaymentStatus(booking.id, result.status, result.txnid)
      return prisma.adBooking.findUnique({ where: { reference }, select: PUBLIC_FIELDS })
    } catch (error) {
      console.error('[ecran] transaction status check failed:', error)
    }
  }

  return booking
}

export async function listAdBookingsForAdmin() {
  return prisma.adBooking.findMany({
    // Les plus récentes d'abord : le tableau de bord les trie ensuite par onglet.
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: {
      id: true,
      reference: true,
      formula: true,
      startDate: true,
      endDate: true,
      amount: true,
      whatsapp: true,
      omPhone: true,
      contentType: true,
      messageText: true,
      imageName: true,
      paymentStatus: true,
      contentStatus: true,
      omTransactionId: true,
      paymentProvider: true,
      refundedAt: true,
      isTest: true,
      adminNote: true,
      invoiceCompany: true,
      invoiceNif: true,
      invoiceNumber: true,
      slot: true,
      createdAt: true,
    },
  })
}

export const CONTENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'BROADCAST'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

export async function setAdBookingContentStatus(reference: string, status: ContentStatus) {
  await prisma.adBooking.update({ where: { reference }, data: { contentStatus: status } })
}

export async function getAdBookingImage(reference: string) {
  return prisma.adBooking.findUnique({
    where: { reference },
    select: { imageData: true, imageMime: true, imageName: true },
  })
}

const STALE_UNPAID_HOURS = 24

/** Libère la place prise par les images de réservations jamais payées. */
export async function purgeStaleUnpaidImages(now: Date = new Date()): Promise<void> {
  const limit = new Date(now.getTime() - STALE_UNPAID_HOURS * 60 * 60 * 1000)
  await prisma.adBooking.updateMany({
    where: { paymentStatus: { not: 'PAID' }, createdAt: { lt: limit }, imageData: { not: null } },
    data: { imageData: null },
  })
}

export async function setAdBookingRefunded(reference: string, refunded: boolean) {
  await prisma.adBooking.update({ where: { reference }, data: { refundedAt: refunded ? new Date() : null } })
}

export async function setAdBookingTest(reference: string, isTest: boolean) {
  await prisma.adBooking.update({ where: { reference }, data: { isTest } })
}

export async function setAdBookingNote(reference: string, note: string) {
  await prisma.adBooking.update({ where: { reference }, data: { adminNote: note.trim() || null } })
}

/** Enregistre l'étape atteinte par un visiteur, sans jamais faire reculer l'étape déjà notée ce jour-là. */
export async function recordVisit(
  payload: { visitorId: string; step: number; source: string; demo?: boolean },
  device: string,
  now: Date = new Date()
): Promise<void> {
  const day = now.toISOString().slice(0, 10)
  await prisma.visit.upsert({
    where: { visitorId_day: { visitorId: payload.visitorId, day } },
    create: {
      visitorId: payload.visitorId,
      day,
      source: payload.source,
      device,
      maxStep: payload.step,
      triedDemo: payload.demo === true,
    },
    update: payload.demo ? { triedDemo: true } : {},
  })
  await prisma.visit.updateMany({
    where: { visitorId: payload.visitorId, day, maxStep: { lt: payload.step } },
    data: { maxStep: payload.step },
  })
}

export async function listVisitsSince(from: Date) {
  return prisma.visit.findMany({
    where: { createdAt: { gte: from } },
    select: { visitorId: true, source: true, maxStep: true, triedDemo: true },
    take: 20000,
  })
}

/**
 * Donne à une réservation payée, avec coordonnées de facturation, le numéro de facture suivant.
 * La contrainte d'unicité protège la suite : en cas de collision, on reprend avec le numéro d'après.
 */
export async function assignInvoiceNumber(bookingId: number): Promise<number | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const booking = await prisma.adBooking.findUnique({
      where: { id: bookingId },
      select: { paymentStatus: true, invoiceCompany: true, invoiceNumber: true },
    })
    if (!booking || booking.paymentStatus !== 'PAID' || !booking.invoiceCompany) return null
    if (booking.invoiceNumber) return booking.invoiceNumber
    const last = await prisma.adBooking.aggregate({ _max: { invoiceNumber: true } })
    const next = (last._max.invoiceNumber ?? 0) + 1
    try {
      const changed = await prisma.adBooking.updateMany({
        where: { id: bookingId, invoiceNumber: null },
        data: { invoiceNumber: next },
      })
      if (changed.count > 0) return next
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
    }
  }
  throw new Error('Impossible d’attribuer un numéro de facture.')
}

/** Ajoute ou corrige les coordonnées de facturation depuis l'admin, puis numérote si la réservation est payée. */
export async function setAdBookingInvoice(reference: string, invoice: { company: string; nif: string | null }) {
  const booking = await prisma.adBooking.update({
    where: { reference },
    data: { invoiceCompany: invoice.company, invoiceNif: invoice.nif },
    select: { id: true },
  })
  await assignInvoiceNumber(booking.id)
}

export async function getInvoiceData(reference: string) {
  return prisma.adBooking.findUnique({
    where: { reference },
    select: {
      reference: true,
      formula: true,
      startDate: true,
      amount: true,
      whatsapp: true,
      paymentStatus: true,
      omTransactionId: true,
      paymentProvider: true,
      refundedAt: true,
      paidAt: true,
      updatedAt: true,
      invoiceCompany: true,
      invoiceNif: true,
      invoiceNumber: true,
    },
  })
}
