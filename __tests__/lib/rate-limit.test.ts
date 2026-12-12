import { beforeEach, describe, expect, it } from 'vitest'
import { clientIp, rateLimit, resetRateLimits } from '@/lib/rate-limit'

describe('rateLimit', () => {
  beforeEach(() => resetRateLimits())

  it('autorise jusqu’à la limite puis bloque', () => {
    const now = 1_000_000
    for (let i = 0; i < 3; i++) expect(rateLimit('a', 3, 60_000, now).allowed).toBe(true)
    const blocked = rateLimit('a', 3, 60_000, now + 1000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSeconds).toBe(59)
  })

  it('repart de zéro quand la fenêtre est écoulée', () => {
    const now = 1_000_000
    for (let i = 0; i < 3; i++) rateLimit('a', 3, 60_000, now)
    expect(rateLimit('a', 3, 60_000, now + 60_001).allowed).toBe(true)
  })

  it('compte chaque clé séparément', () => {
    const now = 1_000_000
    rateLimit('a', 1, 60_000, now)
    expect(rateLimit('a', 1, 60_000, now).allowed).toBe(false)
    expect(rateLimit('b', 1, 60_000, now).allowed).toBe(true)
  })
})

describe('clientIp', () => {
  const headers = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null })

  it('préfère x-real-ip, puis la première adresse de x-forwarded-for', () => {
    expect(clientIp(headers({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.2.3.4')
    expect(clientIp(headers({ 'x-forwarded-for': '5.6.7.8, 10.0.0.1' }))).toBe('5.6.7.8')
    expect(clientIp(headers({}))).toBe('unknown')
  })
})
