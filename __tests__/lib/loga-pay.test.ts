import { createHmac } from 'crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createPaymentLink,
  getPaymentLinkOutcome,
  isLogaConfigured,
  isLogaPublic,
  logaOutcome,
  verifyLogaSignature,
} from '@/lib/loga-pay'

const sign = (body: string, key: string) => `xsk_${createHmac('sha256', key).update(body, 'utf8').digest('hex')}`

describe('verifyLogaSignature', () => {
  const body = '{"paymentReference":"PLK-1","paymentStatus":"IRREVOCABLE","montant":5000}'

  it('accepte la signature calculée sur le corps brut', () => {
    expect(verifyLogaSignature(body, sign(body, 'cle'), 'cle')).toBe(true)
    expect(verifyLogaSignature(body, ` ${sign(body, 'cle').toUpperCase().replace('XSK_', 'xsk_')} `, 'cle')).toBe(true)
  })

  it('refuse une autre clé, un corps modifié, un préfixe absent ou une signature vide', () => {
    expect(verifyLogaSignature(body, sign(body, 'autre'), 'cle')).toBe(false)
    expect(verifyLogaSignature(body.replace('5000', '50'), sign(body, 'cle'), 'cle')).toBe(false)
    expect(verifyLogaSignature(body, sign(body, 'cle').slice(4), 'cle')).toBe(false)
    expect(verifyLogaSignature(body, null, 'cle')).toBe(false)
    expect(verifyLogaSignature(body, sign(body, ''), '')).toBe(false)
  })
})

describe('logaOutcome', () => {
  it('ne compte que IRREVOCABLE comme payé', () => {
    expect(logaOutcome('IRREVOCABLE', 'CONSUMED')).toBe('SUCCESS')
    expect(logaOutcome('INITIALIZED', 'CONSUMED')).toBe('PENDING')
    expect(logaOutcome(undefined, 'ACTIVE')).toBe('PENDING')
    expect(logaOutcome('REJECTED')).toBe('FAILED')
    expect(logaOutcome('CANCELLED')).toBe('FAILED')
    expect(logaOutcome(undefined, 'EXPIRED')).toBe('EXPIRED')
    expect(logaOutcome(undefined, 'REVOKED')).toBe('EXPIRED')
    expect(logaOutcome(undefined, 'MAX_ATTEMPTS_EXCEEDED')).toBe('EXPIRED')
    expect(logaOutcome('PAYE')).toBe('PENDING')
  })
})

describe('appels à Loga', () => {
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

  beforeEach(() => {
    vi.stubEnv('LOGA_API_BASE_URL', 'https://loga.test')
    vi.stubEnv('LOGA_CLIENT_ID', 'client')
    vi.stubEnv('LOGA_CLIENT_SECRET', 'secret')
    vi.stubEnv('LOGA_BOX_REFERENCE', 'CAIS-1')
    vi.stubEnv('LOGA_SECRET_KEY', 'cle')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('n’est configuré qu’avec les quatre identifiants, et public seulement sur demande', () => {
    expect(isLogaConfigured()).toBe(true)
    expect(isLogaPublic()).toBe(false)
    vi.stubEnv('LOGA_PUBLIC', '1')
    expect(isLogaPublic()).toBe(true)
    vi.stubEnv('LOGA_SECRET_KEY', '')
    expect(isLogaConfigured()).toBe(false)
    expect(isLogaPublic()).toBe(false)
  })

  it('crée un lien, redemande un jeton après un 401, puis lit le statut', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    let tokens = 0
    let linkCalls = 0
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (url.endsWith('/v1/partner/token')) return json({ access_token: `jeton-${++tokens}`, expires_in: 900 })
      if (url.endsWith('/payment-links')) {
        // Premier essai : jeton refusé.
        if (++linkCalls === 1) return new Response('', { status: 401 })
        return json({ id: 'lien-1', codeUrl: 'https://pay.loga.test/confirm/lien-1?sig=abc', paymentReference: 'PLK-1' })
      }
      return json({ id: 'lien-1', status: 'CONSUMED', paymentStatus: 'IRREVOCABLE', paymentReference: 'PLK-1' })
    })

    const link = await createPaymentLink({ amount: 5000, orderReference: 'SUG-ABC234', phone: '70000000' })
    expect(link).toEqual({ id: 'lien-1', url: 'https://pay.loga.test/confirm/lien-1?sig=abc', paymentReference: 'PLK-1' })
    expect(tokens).toBe(2)

    const tokenCall = calls[0]
    expect(String(tokenCall.init.body)).toBe('grant_type=client_credentials&client_id=client&client_secret=secret')
    const linkCall = calls[calls.length - 1]
    expect(linkCall.url).toBe('https://loga.test/v1/partner/payments/payment-links')
    expect((linkCall.init.headers as Record<string, string>).Authorization).toBe('Bearer jeton-2')
    expect(JSON.parse(String(linkCall.init.body))).toEqual({
      amount: 5000,
      boxReference: 'CAIS-1',
      orderReference: 'SUG-ABC234',
      recipient: '+22370000000',
      canal: 'SMS',
    })

    // Le jeton est gardé en mémoire : pas de nouvel appel au serveur d'authentification.
    expect(await getPaymentLinkOutcome('lien-1')).toEqual({ status: 'SUCCESS', paymentReference: 'PLK-1' })
    expect(tokens).toBe(2)
    expect(calls[calls.length - 1].url).toBe('https://loga.test/v1/partner/payments/lien-1')
  })

  it('refuse une réponse sans adresse de paiement https, et remonte les erreurs de Loga', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/v1/partner/token')) return json({ access_token: 'jeton', expires_in: 900 })
      if (url.endsWith('/payment-links')) return json({ id: 'lien-1', codeUrl: 'javascript:alert(1)' })
      return new Response('Paiement introuvable', { status: 400 })
    })
    await expect(createPaymentLink({ amount: 5000, orderReference: 'SUG-ABC234', phone: '70000000' })).rejects.toThrow(
      'réponse incomplète'
    )
    await expect(getPaymentLinkOutcome('inconnu')).rejects.toThrow('400 Paiement introuvable')
  })
})
