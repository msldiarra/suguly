// Appels à l'API de paiement Loga (LBM, canal partenaire M2M) : liens de paiement PI-SPI.
// Module serveur uniquement : ne jamais l'importer dans un composant client.

import { createHmac, timingSafeEqual } from 'crypto'

const PRODUCTION_URL = 'https://backend-backoffice-loga-pay.loga-apps.com:5443'
const TIMEOUT_MS = 15000

function config() {
  return {
    apiBaseUrl: (process.env.LOGA_API_BASE_URL || PRODUCTION_URL).replace(/\/$/, ''),
    clientId: process.env.LOGA_CLIENT_ID || '',
    clientSecret: process.env.LOGA_CLIENT_SECRET || '',
    boxReference: process.env.LOGA_BOX_REFERENCE || '',
    secretKey: process.env.LOGA_SECRET_KEY || '',
    canal: process.env.LOGA_LINK_CANAL || 'SMS',
  }
}

/** Vrai quand les quatre identifiants Loga sont renseignés. */
export function isLogaConfigured(): boolean {
  const c = config()
  return Boolean(c.clientId && c.clientSecret && c.boxReference && c.secretKey)
}

/** Vrai quand Loga est proposé à tous les clients, et pas seulement par le lien d'essai. */
export function isLogaPublic(): boolean {
  return isLogaConfigured() && process.env.LOGA_PUBLIC === '1'
}

let cachedToken: string | null = null
let tokenExpiresAt = 0

async function getAccessToken(): Promise<string> {
  const now = Date.now()
  if (cachedToken && tokenExpiresAt > now) return cachedToken

  const { apiBaseUrl, clientId, clientSecret } = config()
  if (!clientId || !clientSecret) throw new Error('LOGA_CLIENT_ID or LOGA_CLIENT_SECRET is missing')

  const response = await fetch(`${apiBaseUrl}/v1/partner/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(`Loga token error: ${response.status} ${await response.text()}`)
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: string | number }
  if (!data.access_token) throw new Error('Loga token: réponse incomplète')
  // Renouvellement à 80 % de la durée de vie, comme le recommande Loga.
  const expiresIn = Number(data.expires_in) || 900
  cachedToken = data.access_token
  tokenExpiresAt = now + expiresIn * 800
  return data.access_token
}

async function call(path: string, init: { method: string; body?: unknown }): Promise<Response> {
  const { apiBaseUrl } = config()
  const send = async () =>
    fetch(`${apiBaseUrl}${path}`, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${await getAccessToken()}`,
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })

  let response = await send()
  if (response.status === 401) {
    // Jeton expiré ou révoqué plus tôt que prévu : on en redemande un, une seule fois.
    cachedToken = null
    response = await send()
  }
  return response
}

export interface LogaPaymentLink {
  id: string
  /** Page de paiement Loga à ouvrir par le client. */
  url: string
  paymentReference: string | null
}

/** Crée un lien de paiement. Loga l'envoie aussi au client par SMS. */
export async function createPaymentLink(args: {
  amount: number
  orderReference: string
  /** Numéro malien à 8 chiffres. */
  phone: string
}): Promise<LogaPaymentLink> {
  const { boxReference, canal } = config()
  if (!boxReference) throw new Error('LOGA_BOX_REFERENCE is missing')

  const response = await call('/v1/partner/payments/payment-links', {
    method: 'POST',
    body: {
      amount: args.amount,
      boxReference,
      orderReference: args.orderReference,
      recipient: `+223${args.phone}`,
      canal,
    },
  })
  if (!response.ok) {
    throw new Error(`Loga payment-links error: ${response.status} ${await response.text()}`)
  }

  const data = (await response.json()) as { id?: string; codeUrl?: string; paymentReference?: string; reference?: string }
  if (!data.id || !data.codeUrl || !/^https:\/\//.test(data.codeUrl)) {
    throw new Error('Loga payment-links: réponse incomplète')
  }
  return { id: data.id, url: data.codeUrl, paymentReference: data.paymentReference || data.reference || null }
}

export type LogaOutcome = 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'PENDING'

/**
 * Traduit les statuts Loga. Seul IRREVOCABLE vaut paiement reçu. Un lien expiré,
 * révoqué ou bloqué sans paiement abouti ne pourra plus être payé.
 */
export function logaOutcome(paymentStatus: unknown, linkStatus?: unknown): LogaOutcome {
  if (paymentStatus === 'IRREVOCABLE') return 'SUCCESS'
  if (paymentStatus === 'REJECTED' || paymentStatus === 'CANCELLED') return 'FAILED'
  if (linkStatus === 'EXPIRED' || linkStatus === 'REVOKED' || linkStatus === 'MAX_ATTEMPTS_EXCEEDED') return 'EXPIRED'
  return 'PENDING'
}

/** Interroge Loga sur un lien de paiement (secours si le webhook n'arrive pas). */
export async function getPaymentLinkOutcome(
  linkId: string
): Promise<{ status: LogaOutcome; paymentReference: string | null }> {
  const response = await call(`/v1/partner/payments/${encodeURIComponent(linkId)}`, { method: 'GET' })
  if (!response.ok) {
    throw new Error(`Loga payment link error: ${response.status} ${await response.text()}`)
  }
  const data = (await response.json()) as { status?: string; paymentStatus?: string; paymentReference?: string }
  return { status: logaOutcome(data.paymentStatus, data.status), paymentReference: data.paymentReference || null }
}

/**
 * Vérifie l'en-tête X-Signature d'un webhook Loga : « xsk_ » suivi du HMAC-SHA256
 * hexadécimal du corps brut, calculé avec la clé secrète. Comparaison en temps constant.
 */
export function verifyLogaSignature(rawBody: string, received: string | null, secretKey = config().secretKey): boolean {
  if (!rawBody || !received || !secretKey) return false
  const expected = Buffer.from(`xsk_${createHmac('sha256', secretKey).update(rawBody, 'utf8').digest('hex')}`, 'utf8')
  const actual = Buffer.from(received.trim().toLowerCase(), 'utf8')
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
