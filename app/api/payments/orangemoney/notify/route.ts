import { NextResponse } from 'next/server'
import { handleAdBookingNotification } from '@/lib/ecran-db'
import type { TransactionStatus } from '@/lib/orange-money-webpay'

export const dynamic = 'force-dynamic'

const STATUSES: TransactionStatus[] = ['SUCCESS', 'FAILED', 'EXPIRED', 'PENDING', 'INITIATED']

// Notification envoyée par Orange Money après un paiement.
// La réservation est retrouvée grâce au notif_token reçu à la création du paiement.
export async function POST(req: Request) {
  try {
    const payload = await req.json().catch(() => null)

    if (
      !payload ||
      typeof payload.notif_token !== 'string' ||
      !payload.notif_token ||
      !STATUSES.includes(payload.status)
    ) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
    }

    const handled = await handleAdBookingNotification({
      status: payload.status,
      notif_token: payload.notif_token,
      txnid: typeof payload.txnid === 'string' ? payload.txnid : undefined,
    })
    if (!handled) console.warn('[OM notify] aucun paiement ne correspond à ce jeton')

    // Orange attend un 200 pour considérer la notification comme reçue.
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[OM notify]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
