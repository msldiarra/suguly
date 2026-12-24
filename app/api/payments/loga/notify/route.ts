import { NextResponse } from 'next/server'
import { handleLogaNotification } from '@/lib/ecran-db'
import { isLogaConfigured, logaOutcome, verifyLogaSignature } from '@/lib/loga-pay'

export const dynamic = 'force-dynamic'

// Webhook envoyé par Loga quand un paiement atteint un statut final.
// Loga relance pendant 48 heures tant qu'il ne reçoit pas un 2xx en moins de 5 secondes :
// le même message peut donc arriver plusieurs fois. Le traitement ne marque « payé » qu'une fois.
export async function POST(req: Request) {
  if (!isLogaConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })

  // La signature porte sur le corps brut : on le lit tel quel avant de l'analyser.
  const rawBody = await req.text()
  if (!verifyLogaSignature(rawBody, req.headers.get('x-signature'))) {
    console.warn('[Loga notify] signature invalide')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
  }

  const text = (value: unknown) => (typeof value === 'string' && value ? value : null)
  try {
    const handled = await handleLogaNotification({
      status: logaOutcome(payload.paymentStatus),
      paymentReference: text(payload.paymentReference) ?? text(payload.txId),
      orderReference: text(payload.refDocNumero),
      amount: typeof payload.montant === 'number' ? payload.montant : null,
      transactionId: text(payload.end2endId),
    })
    if (!handled) console.warn('[Loga notify] aucune réservation ne correspond à ce paiement')
    return NextResponse.json({ success: true })
  } catch (error) {
    // Un 500 demande à Loga de relancer plus tard.
    console.error('[Loga notify]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
