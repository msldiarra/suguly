// Appels bas niveau à l'API Orange Money Web Payment.
// Module serveur uniquement : ne jamais l'importer dans un composant client.

interface TokenResponse {
  access_token: string
  expires_in: string | number
}

function config() {
  return {
    authHeader: process.env.OM_AUTH_HEADER || '',
    merchantKey: process.env.OM_MERCHANT_KEY || '',
    apiBaseUrl: process.env.OM_API_BASE_URL || 'https://api.orange.com',
    webpayPath: process.env.OM_WEBPAY_PATH || '/orange-money-webpay/dev/v1/webpayment',
    currency: process.env.OM_CURRENCY || 'OUV',
  }
}

function statusPath(webpayPath: string): string {
  return process.env.OM_STATUS_PATH || webpayPath.replace(/webpayment\/?$/, 'transactionstatus')
}

let cachedToken: string | null = null
let tokenExpiresAt = 0

async function getAccessToken(): Promise<string> {
  const now = Date.now()
  if (cachedToken && tokenExpiresAt > now) return cachedToken

  const { authHeader, apiBaseUrl } = config()
  if (!authHeader) throw new Error('OM_AUTH_HEADER is missing')

  const response = await fetch(`${apiBaseUrl}/oauth/v3/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: authHeader,
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Orange Money token error: ${response.status} ${await response.text()}`)
  }

  const data = (await response.json()) as TokenResponse
  const expiresIn = Number(data.expires_in) || 3600
  cachedToken = data.access_token
  tokenExpiresAt = now + Math.max(expiresIn - 60, 60) * 1000
  return data.access_token
}

export interface CreateWebPaymentArgs {
  orderId: string
  amount: number
  returnUrl: string
  cancelUrl: string
  notifUrl: string
  reference: string
  lang?: 'fr' | 'en'
}

export interface CreatedWebPayment {
  paymentUrl: string
  payToken: string
  notifToken: string
}

export async function createWebPayment(args: CreateWebPaymentArgs): Promise<CreatedWebPayment> {
  const { merchantKey, apiBaseUrl, webpayPath, currency } = config()
  if (!merchantKey) throw new Error('OM_MERCHANT_KEY is missing')

  const accessToken = await getAccessToken()

  const response = await fetch(`${apiBaseUrl}${webpayPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      merchant_key: merchantKey,
      currency,
      order_id: args.orderId,
      amount: args.amount,
      return_url: args.returnUrl,
      cancel_url: args.cancelUrl,
      notif_url: args.notifUrl,
      lang: args.lang ?? 'fr',
      reference: args.reference,
    }),
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Orange Money webpayment error: ${response.status} ${await response.text()}`)
  }

  const data = (await response.json()) as { payment_url?: string; pay_token?: string; notif_token?: string }
  if (!data.payment_url || !data.pay_token || !data.notif_token) {
    throw new Error('Orange Money webpayment: réponse incomplète')
  }

  return { paymentUrl: data.payment_url, payToken: data.pay_token, notifToken: data.notif_token }
}

export type TransactionStatus = 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'PENDING' | 'INITIATED'

export interface TransactionStatusResult {
  status: TransactionStatus
  txnid: string | null
}

/** Interroge Orange sur l'état d'un paiement (secours si la notification n'arrive pas). */
export async function getTransactionStatus(args: {
  orderId: string
  amount: number
  payToken: string
}): Promise<TransactionStatusResult> {
  const { apiBaseUrl, webpayPath } = config()
  const accessToken = await getAccessToken()

  const response = await fetch(`${apiBaseUrl}${statusPath(webpayPath)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ order_id: args.orderId, amount: args.amount, pay_token: args.payToken }),
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Orange Money transactionstatus error: ${response.status} ${await response.text()}`)
  }

  const data = (await response.json()) as { status?: string; txnid?: string }
  const known: TransactionStatus[] = ['SUCCESS', 'FAILED', 'EXPIRED', 'PENDING', 'INITIATED']
  const status = known.includes(data.status as TransactionStatus) ? (data.status as TransactionStatus) : 'PENDING'
  return { status, txnid: data.txnid || null }
}
