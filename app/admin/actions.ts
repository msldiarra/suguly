'use server'

import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, checkAdminPassword, createAdminSession, isAdmin, isAdminConfigured } from '@/lib/admin-auth'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { CONTENT_STATUSES, setAdBookingContentStatus, type ContentStatus } from '@/lib/ecran-db'

export async function login(formData: FormData): Promise<void> {
  if (!isAdminConfigured()) redirect('/admin/connexion?erreur=config')

  // 8 essais par quart d'heure et par adresse IP.
  const attempt = rateLimit(`login:${clientIp(headers())}`, 8, 15 * 60 * 1000)
  if (!attempt.allowed) redirect('/admin/connexion?erreur=limite')

  const password = formData.get('password')
  // Petit délai fixe pour ralentir les essais en série.
  await new Promise((resolve) => setTimeout(resolve, 600))

  if (typeof password !== 'string' || !checkAdminPassword(password)) {
    redirect('/admin/connexion?erreur=1')
  }

  const session = createAdminSession()
  cookies().set(ADMIN_COOKIE, session.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: session.maxAge,
  })
  redirect('/admin')
}

export async function logout(): Promise<void> {
  cookies().delete(ADMIN_COOKIE)
  redirect('/admin/connexion')
}

export async function updateContentStatus(formData: FormData): Promise<void> {
  if (!isAdmin()) throw new Error('Non autorisé')

  const reference = formData.get('reference')
  const status = formData.get('status')
  if (typeof reference !== 'string' || !/^SUG-[A-Z0-9]{6}$/.test(reference)) throw new Error('Référence invalide')
  if (typeof status !== 'string' || !CONTENT_STATUSES.includes(status as ContentStatus)) {
    throw new Error('Statut invalide')
  }

  await setAdBookingContentStatus(reference, status as ContentStatus)
  revalidatePath('/admin')
}
