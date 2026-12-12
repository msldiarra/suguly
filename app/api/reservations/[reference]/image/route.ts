import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { getAdBookingImage } from '@/lib/ecran-db'

export const dynamic = 'force-dynamic'

// Visuel d'une réservation : réservé aux administrateurs.
export async function GET(req: Request, { params }: { params: { reference: string } }) {
  if (!isAdmin()) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  const image = await getAdBookingImage(params.reference)
  if (!image?.imageData || !image.imageMime) {
    return NextResponse.json({ error: 'Image introuvable' }, { status: 404 })
  }

  // ?download=1 : propose le fichier au téléchargement, nommé d'après la référence.
  const download = new URL(req.url).searchParams.get('download') === '1'
  const extension = image.imageMime === 'image/png' ? 'png' : 'jpg'
  const safeReference = params.reference.replace(/[^A-Za-z0-9-]/g, '')

  return new NextResponse(new Uint8Array(image.imageData), {
    headers: {
      'Content-Type': image.imageMime,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeReference}.${extension}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
