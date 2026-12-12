import { NextResponse } from 'next/server'
import {
  ALLOWED_IMAGE_TYPES,
  FORMULAS,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
  bookingPeriod,
  isFormulaId,
  normalizeMaliPhone,
  parseIsoDate,
  todayUtc,
  validateStartDate,
} from '@/lib/ecran'
import { createAdBooking, startAdBookingPayment } from '@/lib/ecran-db'

export const dynamic = 'force-dynamic'

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status })
}

export async function POST(req: Request) {
  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return bad('Requête invalide.')
  }

  const formula = form.get('formula')
  if (!isFormulaId(formula)) return bad('Choisissez une formule.')

  const startDate = parseIsoDate(form.get('date'))
  if (!startDate) return bad('Choisissez une date.')
  const dateError = validateStartDate(startDate, todayUtc())
  if (dateError) return bad(dateError)

  const whatsapp = normalizeMaliPhone(form.get('whatsapp'))
  if (!whatsapp) return bad('Entrez un numéro WhatsApp valide (8 chiffres).')

  const omRaw = form.get('omPhone')
  let omPhone: string | null = null
  if (typeof omRaw === 'string' && omRaw.trim() !== '') {
    omPhone = normalizeMaliPhone(omRaw)
    if (!omPhone) return bad('Entrez un numéro Orange Money valide (8 chiffres).')
  }

  const text = typeof form.get('text') === 'string' ? (form.get('text') as string).trim() : ''
  const file = form.get('image')

  let image: { data: Buffer; mime: string; name: string } | null = null
  if (file instanceof File && file.size > 0) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return bad('Format non accepté. Envoyez une image JPG ou PNG.')
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return bad('Image trop lourde (5 Mo maximum).')
    }
    image = {
      data: Buffer.from(await file.arrayBuffer()),
      mime: file.type,
      name: file.name.slice(0, 120),
    }
  }

  if (!image && !text) return bad('Ajoutez une image ou écrivez votre message.')
  if (text.length > MAX_TEXT_LENGTH) return bad(`Message trop long (${MAX_TEXT_LENGTH} caractères maximum).`)

  const period = bookingPeriod(formula, startDate)

  try {
    const booking = await createAdBooking({
      formula,
      startDate: period.start,
      endDate: period.end,
      amount: FORMULAS[formula].price,
      whatsapp,
      omPhone,
      contentType: image ? 'IMAGE' : 'TEXT',
      messageText: text || null,
      image,
    })

    try {
      const paymentUrl = await startAdBookingPayment(booking)
      return NextResponse.json({ reference: booking.reference, paymentUrl }, { status: 201 })
    } catch {
      return bad('Échec de la connexion au service Orange Money. Veuillez réessayer.', 502)
    }
  } catch (error) {
    console.error('[POST /api/ecran/reservations]', error)
    return bad('Une erreur est survenue. Veuillez réessayer.', 500)
  }
}
