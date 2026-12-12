'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentUser } from '@/lib/current-user'
import { CONTENT_STATUSES, setAdBookingContentStatus, type ContentStatus } from '@/lib/ecran-db'

export async function updateContentStatus(formData: FormData): Promise<void> {
  const user = await getCurrentUser()
  if (!user || user.role !== 'ADMIN') throw new Error('Non autorisé')

  const reference = formData.get('reference')
  const status = formData.get('status')
  if (typeof reference !== 'string' || !/^SUG-[A-Z0-9]{6}$/.test(reference)) throw new Error('Référence invalide')
  if (typeof status !== 'string' || !CONTENT_STATUSES.includes(status as ContentStatus)) {
    throw new Error('Statut invalide')
  }

  await setAdBookingContentStatus(reference, status as ContentStatus)
  revalidatePath('/admin/ecran')
}
