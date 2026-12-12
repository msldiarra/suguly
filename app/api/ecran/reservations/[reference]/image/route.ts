import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { getAdBookingImage } from '@/lib/ecran-db'

export const dynamic = 'force-dynamic'

// Visuel d'une réservation : réservé aux administrateurs.
export async function GET(_req: Request, { params }: { params: { reference: string } }) {
  const user = await getCurrentUser()
  if (!user || user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const image = await getAdBookingImage(params.reference)
  if (!image?.imageData || !image.imageMime) {
    return NextResponse.json({ error: 'Image introuvable' }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(image.imageData), {
    headers: {
      'Content-Type': image.imageMime,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
