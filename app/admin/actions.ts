'use server'

import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, checkAdminPassword, createAdminSession, isAdmin, isAdminConfigured } from '@/lib/admin-auth'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { parseInvoiceDetails } from '@/lib/facture'
import {
  CONTENT_STATUSES,
  setAdBookingContentStatus,
  setAdBookingInvoice,
  setAdBookingNote,
  setAdBookingRefunded,
  setAdBookingTest,
  type ContentStatus,
} from '@/lib/ecran-db'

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

function readReference(formData: FormData): string {
  if (!isAdmin()) throw new Error('Non autorisé')
  const reference = formData.get('reference')
  if (typeof reference !== 'string' || !/^SUG-[A-Z0-9]{6}$/.test(reference)) throw new Error('Référence invalide')
  return reference
}

/** Note qu'un remboursement a été fait par Orange Money. Le virement lui-même reste manuel. */
export async function updateRefunded(formData: FormData): Promise<void> {
  const reference = readReference(formData)
  await setAdBookingRefunded(reference, formData.get('value') === '1')
  revalidatePath('/admin')
}

/** Range une réservation parmi les tests : elle sort des chiffres et de la file de diffusion. */
export async function updateTest(formData: FormData): Promise<void> {
  const reference = readReference(formData)
  await setAdBookingTest(reference, formData.get('value') === '1')
  revalidatePath('/admin')
}

export async function updateNote(formData: FormData): Promise<void> {
  const reference = readReference(formData)
  const note = formData.get('note')
  await setAdBookingNote(reference, typeof note === 'string' ? note.slice(0, 300) : '')
  revalidatePath('/admin')
}

/** Ajoute ou corrige l'entreprise à facturer ; une réservation payée reçoit alors son numéro de facture. */
export async function updateInvoice(formData: FormData): Promise<void> {
  const reference = readReference(formData)
  const invoice = parseInvoiceDetails(formData.get('company'), formData.get('nif'))
  if (!invoice) throw new Error('Nom de l’entreprise manquant')
  await setAdBookingInvoice(reference, invoice)
  revalidatePath('/admin')
}
