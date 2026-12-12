import { describe, expect, it } from 'vitest'
import { buildPaidBookingMessage } from '@/lib/notify'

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
