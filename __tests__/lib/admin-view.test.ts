import { describe, expect, it } from 'vitest'
import { broadcastInstruction, broadcastInstructionLink, clientMessageLink, clientMessagesFor, computeStats, countByView, isOnAir, viewOf, type AdminBooking } from '@/lib/admin-view'

const today = new Date(Date.UTC(2026, 11, 15))
const make = (over: Partial<AdminBooking>): AdminBooking => ({
  reference: 'SUG-ABC123',
  formula: 'PERSO',
  startDate: new Date(Date.UTC(2026, 11, 15)),
  endDate: new Date(Date.UTC(2026, 11, 15)),
  amount: 5000,
  whatsapp: '61115295',
  paymentStatus: 'PAID',
  contentStatus: 'PENDING',
  refundedAt: null,
  isTest: false,
  ...over,
})

describe('tableau de bord', () => {
  it('range chaque réservation dans un seul onglet', () => {
    expect(viewOf(make({}), today)).toBe('a-traiter')
    expect(viewOf(make({ contentStatus: 'APPROVED' }), today)).toBe('a-diffuser')
    expect(viewOf(make({ contentStatus: 'APPROVED', startDate: new Date(Date.UTC(2026, 11, 1)), endDate: new Date(Date.UTC(2026, 11, 1)) }), today)).toBe('terminees')
    expect(viewOf(make({ contentStatus: 'BROADCAST' }), today)).toBe('terminees')
    expect(viewOf(make({ refundedAt: today }), today)).toBe('terminees')
    expect(viewOf(make({ paymentStatus: 'PENDING' }), today)).toBe('non-payees')
    expect(viewOf(make({ isTest: true, paymentStatus: 'PENDING' }), today)).toBe('tests')
  })

  it('sait si une réservation passe aujourd’hui, y compris sur 7 jours', () => {
    const week = make({ formula: 'PRO_SEMAINE', startDate: new Date(Date.UTC(2026, 11, 10)), endDate: new Date(Date.UTC(2026, 11, 16)) })
    expect(isOnAir(week, today)).toBe(true)
    expect(isOnAir(make({ startDate: new Date(Date.UTC(2026, 11, 16)), endDate: new Date(Date.UTC(2026, 11, 16)) }), today)).toBe(false)
  })

  it('calcule les chiffres sans les tests et net des remboursements', () => {
    const list = [
      make({ contentStatus: 'APPROVED' }),
      make({ formula: 'PRO_JOUR', amount: 15000, refundedAt: today, contentStatus: 'REJECTED' }),
      make({ paymentStatus: 'PENDING' }),
      make({ paymentStatus: 'PAYMENT_FAILED' }),
      make({ isTest: true }),
    ]
    const stats = computeStats(list, today)
    expect(stats).toMatchObject({ started: 4, paid: 2, unpaid: 2, conversion: 50, collected: 20000, refunded: 15000, net: 5000, personal: 1, ads: 1, onAirToday: 1 })
    expect(computeStats([], today).conversion).toBeNull()
    expect(countByView(list, today)).toEqual({ 'a-traiter': 0, 'a-diffuser': 1, terminees: 1, 'non-payees': 2, tests: 1 })
  })

  it('propose le bon message au client', () => {
    expect(clientMessagesFor(make({}))).toEqual([])
    expect(clientMessagesFor(make({ contentStatus: 'APPROVED' }))).toEqual(['approved'])
    expect(clientMessagesFor(make({ paymentStatus: 'PENDING' }))).toEqual(['unpaid'])
    expect(clientMessagesFor(make({ contentStatus: 'REJECTED', refundedAt: today }))).toEqual(['refunded'])
    const link = clientMessageLink(make({ contentStatus: 'APPROVED' }), 'approved')
    expect(link.startsWith('https://wa.me/22361115295?text=')).toBe(true)
    expect(decodeURIComponent(link)).toContain('SUG-ABC123')
  })

  it('rédige la consigne de diffusion, jours et heures', () => {
    const day = new Date(Date.UTC(2027, 0, 19))
    expect(broadcastInstruction(make({ startDate: day, endDate: day, slot: 'MATIN' }))).toBe(
      'SUG-ABC123 · le mardi 19 janvier 2027 · de 7 h à 12 h'
    )
    expect(broadcastInstruction(make({ startDate: day, endDate: day }))).toBe('SUG-ABC123 · le mardi 19 janvier 2027 · de 18 h à 22 h')
    expect(broadcastInstruction(make({ startDate: day, endDate: day, slot: 'JOURNEE' }))).toContain('de 7 h à 22 h')
    expect(broadcastInstruction(make({ formula: 'PRO_SEMAINE', startDate: day, endDate: new Date(Date.UTC(2027, 0, 25)) }))).toBe(
      'SUG-ABC123 · du mardi 19 janvier 2027 au lundi 25 janvier 2027 · chaque jour de 7 h à 22 h'
    )
    expect(broadcastInstructionLink(make({ startDate: day, endDate: day }), null).startsWith('https://wa.me/?text=')).toBe(true)
    expect(broadcastInstructionLink(make({ startDate: day, endDate: day }), '22370000000')).toContain('wa.me/22370000000?text=')
  })
})
