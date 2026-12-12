// Accès administrateur : un mot de passe unique (ADMIN_PASSWORD) et un cookie signé.
// Module serveur uniquement.

import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'

export const ADMIN_COOKIE = 'suguly_admin'
export const ADMIN_SESSION_HOURS = 12

function sessionSecret(): string {
  return process.env.SESSION_SECRET || process.env.JWT_SECRET || ''
}

/** L'administration n'est active que si un mot de passe et un secret assez long sont configurés. */
export function isAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD) && sessionSecret().length >= 16
}

function safeEqual(a: string, b: string): boolean {
  const da = createHash('sha256').update(a).digest()
  const db = createHash('sha256').update(b).digest()
  return timingSafeEqual(da, db)
}

export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD || ''
  if (!isAdminConfigured() || !input) return false
  return safeEqual(input, expected)
}

/** Valeur de session : « expiration.signature ». */
export function signSession(expiresAt: number, secret: string): string {
  const signature = createHmac('sha256', secret).update(`admin.${expiresAt}`).digest('base64url')
  return `${expiresAt}.${signature}`
}

export function verifySession(value: string | undefined, secret: string, now: number = Date.now()): boolean {
  if (!value || secret.length < 16) return false
  const dot = value.indexOf('.')
  if (dot <= 0) return false
  const expiresAt = Number(value.slice(0, dot))
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false
  return safeEqual(value, signSession(expiresAt, secret))
}

export function createAdminSession(): { value: string; maxAge: number } {
  const maxAge = ADMIN_SESSION_HOURS * 60 * 60
  return { value: signSession(Date.now() + maxAge * 1000, sessionSecret()), maxAge }
}

export function isAdmin(): boolean {
  if (!isAdminConfigured()) return false
  return verifySession(cookies().get(ADMIN_COOKIE)?.value, sessionSecret())
}
