// Accès base et paiement pour les réservations d'écran. Module serveur uniquement.

import { randomInt } from 'crypto'
import { prisma } from './db'
import { createWebPayment, getTransactionStatus, type TransactionStatus } from './orange-money-webpay'
import type { FormulaId } from './ecran'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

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
        },
        select: { id: true, reference: true, amount: true },
      })
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
    }
  }
  throw new Error('Impossible de générer une référence de réservation unique.')
}

/** Crée le paiement chez Orange et renvoie l'adresse où envoyer le client. */
export async function startAdBookingPayment(booking: { id: number; reference: string; amount: number }) {
  try {
    const payment = await createWebPayment({
      orderId: booking.reference,
      amount: booking.amount,
      returnUrl: `${SITE_URL}/ecran/confirmation/${booking.reference}`,
      cancelUrl: `${SITE_URL}/ecran?annule=1`,
      notifUrl: `${SITE_URL}/api/payments/orangemoney/notify`,
      reference: 'Suguly',
    })

    await prisma.adBooking.update({
      where: { id: booking.id },
      data: { omPayToken: payment.payToken, omNotifToken: payment.notifToken },
    })

    return payment.paymentUrl
  } catch (error) {
    console.error('[ecran] Orange Money initiation failed:', error)
    await prisma.adBooking.update({
      where: { id: booking.id },
      data: { paymentStatus: 'PAYMENT_FAILED' },
    })
    throw error
  }
}

async function applyPaymentStatus(bookingId: number, status: TransactionStatus, txnid: string | null) {
  if (status === 'SUCCESS') {
    await prisma.adBooking.update({
      where: { id: bookingId },
      data: { paymentStatus: 'PAID', ...(txnid ? { omTransactionId: txnid } : {}) },
    })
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
  createdAt: true,
} as const

/**
 * Charge une réservation pour la page de confirmation. Si le paiement est encore
 * en attente, interroge Orange : la notification peut être en retard ou perdue.
 */
export async function getAdBookingWithFreshStatus(reference: string) {
  const booking = await prisma.adBooking.findUnique({ where: { reference }, select: PUBLIC_FIELDS })
  if (!booking) return null

  if (booking.paymentStatus === 'PENDING' && booking.omPayToken) {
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
    orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
    take: 300,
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
