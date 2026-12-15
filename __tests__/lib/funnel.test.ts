import { describe, expect, it } from 'vitest'
import { cleanSource, computeDemo, computeFunnel, computeSources, deviceOf, isBotUserAgent, parseVisitPayload, periodStart } from '@/lib/funnel'

const id = (n: number) => `visiteur-0000-0000-${String(n).padStart(4, '0')}`

describe('entonnoir de réservation', () => {
  it('écarte les robots et reconnaît l’appareil', () => {
    expect(isBotUserAgent(null)).toBe(true)
    expect(isBotUserAgent('WhatsApp/2.23')).toBe(true)
    expect(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true)
    const phone = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
    expect(isBotUserAgent(phone)).toBe(false)
    expect(deviceOf(phone)).toBe('mobile')
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('ordinateur')
  })

  it('valide les envois du navigateur', () => {
    expect(parseVisitPayload({ visitorId: id(1), step: 2, source: 'Ecran' })).toEqual({ visitorId: id(1), step: 2, source: 'ecran', demo: false })
    expect(parseVisitPayload({ visitorId: id(1), step: 0, demo: true })?.demo).toBe(true)
    expect(parseVisitPayload({ visitorId: id(1), step: 0, demo: 'oui' })?.demo).toBe(false)
    expect(parseVisitPayload({ visitorId: 'court', step: 1 })).toBeNull()
    expect(parseVisitPayload({ visitorId: id(1), step: 6 })).toBeNull()
    expect(parseVisitPayload({ visitorId: id(1), step: 1.5 })).toBeNull()
    expect(parseVisitPayload(null)).toBeNull()
    expect(cleanSource('<script>')).toBe('script')
    expect(cleanSource('')).toBe('direct')
  })

  it('compte chaque visiteur une fois, à son étape la plus avancée', () => {
    const rows = [
      { visitorId: id(1), source: 'ecran', maxStep: 0 },
      { visitorId: id(1), source: 'ecran', maxStep: 3 },
      { visitorId: id(2), source: 'direct', maxStep: 5 },
      { visitorId: id(3), source: 'direct', maxStep: 0 },
      { visitorId: id(4), source: 'direct', maxStep: 1 },
    ]
    const funnel = computeFunnel(rows, 1)
    expect(funnel.map((s) => s.count)).toEqual([4, 3, 2, 2, 1, 1, 1])
    expect(funnel[1]).toMatchObject({ share: 75, lost: 1 })
    expect(funnel[6].label).toBe('Ont payé')
    expect(computeFunnel([], 0)[0].share).toBeNull()
    expect(computeSources(rows)).toEqual([
      { source: 'direct', visitors: 3, started: 2 },
      { source: 'ecran', visitors: 1, started: 1 },
    ])
  })

  it('mesure l’usage du champ d’essai', () => {
    const rows = [
      { visitorId: id(1), source: 'direct', maxStep: 0, triedDemo: true },
      { visitorId: id(1), source: 'direct', maxStep: 2, triedDemo: false },
      { visitorId: id(2), source: 'direct', maxStep: 0, triedDemo: true },
      { visitorId: id(3), source: 'direct', maxStep: 4 },
    ]
    expect(computeDemo(rows)).toEqual({ tried: 2, continued: 1 })
  })

  it('calcule le début de chaque période', () => {
    const now = new Date(Date.UTC(2026, 11, 20, 15, 0))
    const launch = new Date(Date.UTC(2026, 11, 14, 18, 30))
    expect(periodStart('lancement', now, launch)).toEqual(launch)
    expect(periodStart('aujourdhui', now, launch)).toEqual(new Date(Date.UTC(2026, 11, 20)))
    expect(periodStart('7j', now, launch)).toEqual(new Date(Date.UTC(2026, 11, 14)))
  })
})
