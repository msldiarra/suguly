import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPaidBookingMessage, notifyPaidBooking } from '@/lib/notify'

describe('buildPaidBookingMessage', () => {
  const base = {
    reference: 'SUG-ABC234',
    formula: 'PRO_SEMAINE',
    startDate: new Date(Date.UTC(2026, 11, 23)),
    amount: 90000,
    whatsapp: '61115295',
    omTransactionId: 'MP261212.1944.B60831',
  }

  it('résume une réservation texte', () => {
    const { subject, text } = buildPaidBookingMessage({ ...base, contentType: 'TEXT', messageText: 'Ouverture samedi' })
    expect(subject).toContain('SUG-ABC234')
    expect(subject).toContain('90 000 F')
    expect(text).toContain('Publicité pro, 7 jours')
    expect(text).toContain('Du 23/12/2026 au 29/12/2026')
    expect(text).toContain('« Ouverture samedi »')
    expect(text).toContain('https://wa.me/22361115295')
    expect(text).toContain('MP261212.1944.B60831')
  })

  it('signale une image à vérifier et omet la transaction absente', () => {
    const { text } = buildPaidBookingMessage({ ...base, contentType: 'IMAGE', messageText: null, omTransactionId: null })
    expect(text).toContain('Image à vérifier')
    expect(text).not.toContain('Transaction Orange')
  })
})

describe('notifyPaidBooking', () => {
  const booking = {
    reference: 'SUG-ABC234',
    formula: 'PRO_JOUR',
    startDate: new Date(Date.UTC(2026, 11, 23)),
    amount: 15000,
    whatsapp: '61115295',
    contentType: 'TEXT',
    messageText: 'Bonjour',
    omTransactionId: null,
  }

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('n’appelle rien quand aucun canal n’est configuré', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('RESEND_API_KEY', '')
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '')
    notifyPaidBooking(booking)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envoie l’e-mail par Resend et ne lève pas d’erreur si l’envoi échoue', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 403, text: async () => 'domaine non vérifié' })
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('NOTIFY_EMAIL_TO', 'a@example.com, b@example.com')
    vi.stubEnv('NOTIFY_EMAIL_FROM', 'Suguly <n@example.com>')
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '')

    expect(() => notifyPaidBooking(booking)).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer re_test')
    const body = JSON.parse(init.body)
    expect(body.to).toEqual(['a@example.com', 'b@example.com'])
    expect(body.from).toBe('Suguly <n@example.com>')
    expect(body.subject).toContain('SUG-ABC234')
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})
