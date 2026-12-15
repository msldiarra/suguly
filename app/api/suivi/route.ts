import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { recordVisit } from '@/lib/ecran-db'
import { deviceOf, isBotUserAgent, parseVisitPayload } from '@/lib/funnel'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const DONE = () => new NextResponse(null, { status: 204 })

// Reçoit les passages d'étape envoyés par le site. Ne renvoie jamais d'erreur au visiteur.
export async function POST(request: Request) {
  const userAgent = request.headers.get('user-agent')
  if (isBotUserAgent(userAgent)) return DONE()
  // Vos propres visites, connecté à l'admin, ne comptent pas.
  if (isAdmin()) return DONE()
  if (!rateLimit(`suivi:${clientIp(request.headers)}`, 120, 10 * 60 * 1000).allowed) return DONE()

  let payload = null
  try {
    payload = parseVisitPayload(await request.json())
  } catch {
    payload = null
  }
  if (!payload) return new NextResponse(null, { status: 400 })

  try {
    await recordVisit(payload, deviceOf(userAgent))
  } catch (error) {
    console.error('[suivi] enregistrement impossible', error)
  }
  return DONE()
}
