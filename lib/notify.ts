// Alerte envoyée à l'exploitant quand une réservation est payée.
// Deux canaux facultatifs, chacun actif seulement si ses variables sont définies :
//  - Telegram (API HTTPS, fonctionne sur tous les plans Railway) ;
//  - e-mail par Resend (API HTTPS : le SMTP sortant est bloqué par Railway sous le plan Pro).
// Une alerte qui échoue ne doit jamais faire échouer le paiement.

import { FORMULAS, describePeriod, formatFcfa, isFormulaId } from './ecran'

export interface PaidBookingSummary {
  reference: string
  formula: string
  startDate: Date
  amount: number
  whatsapp: string
  contentType: string
  messageText: string | null
  omTransactionId: string | null
  paymentProvider?: string | null
  slot?: string | null
}

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export function buildPaidBookingMessage(b: PaidBookingSummary): { subject: string; text: string } {
  const formula = isFormulaId(b.formula) ? FORMULAS[b.formula].shortTitle : b.formula
  const period = isFormulaId(b.formula) ? describePeriod(b.formula, b.startDate, b.slot) : b.startDate.toISOString().slice(0, 10)
  const content = b.contentType === 'IMAGE' ? 'Image à vérifier dans l’administration' : `Texte : « ${b.messageText ?? ''} »`

  const lines = [
    `Nouvelle réservation payée : ${b.reference}`,
    `${formula} — ${formatFcfa(b.amount)}`,
    `Diffusion : ${period}`,
    content,
    `Client WhatsApp : https://wa.me/223${b.whatsapp}`,
    b.omTransactionId ? `Transaction ${b.paymentProvider === 'LOGA' ? 'Loga' : 'Orange'} : ${b.omTransactionId}` : null,
    `Administration : ${SITE_URL}/admin`,
  ].filter((line): line is string => Boolean(line))

  return { subject: `Suguly — réservation payée ${b.reference} (${formatFcfa(b.amount)})`, text: lines.join('\n') }
}

async function sendTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!token || !chatId) return

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`Telegram ${response.status}`)
}

async function sendEmail(subject: string, text: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.NOTIFY_EMAIL_TO
  const from = process.env.NOTIFY_EMAIL_FROM
  if (!apiKey || !to || !from) return

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: to.split(',').map((address) => address.trim()), subject, text }),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`Resend ${response.status} ${await response.text()}`)
}

/** Envoie les alertes en arrière-plan : n'attend pas et ne lève jamais d'erreur. */
export function notifyPaidBooking(booking: PaidBookingSummary): void {
  const { subject, text } = buildPaidBookingMessage(booking)
  void Promise.allSettled([sendTelegram(text), sendEmail(subject, text)]).then((results) => {
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`[notify] ${index === 0 ? 'Telegram' : 'e-mail'} : échec de l'alerte`, result.reason)
      }
    })
  })
}
