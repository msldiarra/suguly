import { describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }))

import { signSession, verifySession } from '@/lib/admin-auth'

const SECRET = 'un-secret-de-test-assez-long'
const NOW = 1_800_000_000_000

describe('session administrateur', () => {
  it('accepte une session valide et non expirée', () => {
    const value = signSession(NOW + 60_000, SECRET)
    expect(verifySession(value, SECRET, NOW)).toBe(true)
  })

  it('refuse une session expirée', () => {
    const value = signSession(NOW - 1, SECRET)
    expect(verifySession(value, SECRET, NOW)).toBe(false)
  })

  it('refuse une expiration modifiée sans la bonne signature', () => {
    const value = signSession(NOW + 60_000, SECRET)
    const signature = value.slice(value.indexOf('.') + 1)
    expect(verifySession(`${NOW + 999_999_999}.${signature}`, SECRET, NOW)).toBe(false)
  })

  it('refuse une session signée avec un autre secret', () => {
    const value = signSession(NOW + 60_000, 'un-autre-secret-assez-long')
    expect(verifySession(value, SECRET, NOW)).toBe(false)
  })

  it('refuse les valeurs vides, mal formées ou un secret trop court', () => {
    expect(verifySession(undefined, SECRET, NOW)).toBe(false)
    expect(verifySession('', SECRET, NOW)).toBe(false)
    expect(verifySession('pas-de-point', SECRET, NOW)).toBe(false)
    expect(verifySession(signSession(NOW + 60_000, 'court'), 'court', NOW)).toBe(false)
  })
})
