import { NextResponse } from 'next/server'
import {
  DEFAULT_SLOT,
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
  isSlotId,
  priceOf,
} from '@/lib/ecran'
import { createAdBooking, purgeStaleUnpaidImages, startAdBookingPayment } from '@/lib/ecran-db'
import { getInvoiceConfig, parseInvoiceDetails } from '@/lib/facture'
import { isLogaConfigured } from '@/lib/loga-pay'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

interface UploadedFile {
  size: number
  type: string
  name?: string
  arrayBuffer(): Promise<ArrayBuffer>
}

// On ne teste pas `instanceof File` : cette classe globale n'existe pas sous Node 18.
function isUploadedFile(value: unknown): value is UploadedFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as UploadedFile).arrayBuffer === 'function' &&
    typeof (value as UploadedFile).size === 'number' &&
    typeof (value as UploadedFile).type === 'string'
  )
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status })
}

// Limites par adresse IP. Elles restent larges : au Mali, beaucoup de clients mobiles
// partagent la même adresse chez leur opérateur.
const SHORT_LIMIT = { max: 10, windowMs: 10 * 60 * 1000 }
const DAILY_LIMIT = { max: 60, windowMs: 24 * 60 * 60 * 1000 }

export async function POST(req: Request) {
  const ip = clientIp(req.headers)
  const short = rateLimit(`booking:short:${ip}`, SHORT_LIMIT.max, SHORT_LIMIT.windowMs)
  const daily = rateLimit(`booking:day:${ip}`, DAILY_LIMIT.max, DAILY_LIMIT.windowMs)
  if (!short.allowed || !daily.allowed) {
    const retryAfter = Math.max(short.retryAfterSeconds, daily.retryAfterSeconds)
    return NextResponse.json(
      { error: 'Trop de tentatives. Patientez quelques minutes, ou écrivez-nous sur WhatsApp.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    )
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return bad('Requête invalide.')
  }

  // Champ piège invisible pour les humains : un robot qui le remplit est ignoré.
  if (typeof form.get('website') === 'string' && (form.get('website') as string).trim() !== '') {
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
  if (isUploadedFile(file) && file.size > 0) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return bad('Format non accepté. Envoyez une image JPG ou PNG.')
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return bad('Image trop lourde (5 Mo maximum).')
    }
    image = {
      data: Buffer.from(await file.arrayBuffer()),
      mime: file.type,
      name: (typeof file.name === 'string' ? file.name : 'image').slice(0, 120),
    }
  }

  if (!image && !text) return bad('Ajoutez une image ou écrivez votre message.')
  if (text.length > MAX_TEXT_LENGTH) return bad(`Message trop long (${MAX_TEXT_LENGTH} caractères maximum).`)

  const period = bookingPeriod(formula, startDate)
  const slotInput = form.get('slot')
  const slot = formula === 'PERSO' ? (isSlotId(slotInput) ? slotInput : DEFAULT_SLOT) : null

  // Facture : pour les publicités seulement, et seulement une fois le régime de TVA fixé.
  const invoice =
    formula !== 'PERSO' && getInvoiceConfig() ? parseInvoiceDetails(form.get('invoiceCompany'), form.get('invoiceNif')) : null

  // Loga n'est accepté que si ses identifiants sont en place ; sinon, Orange Money.
  const paymentProvider = form.get('provider') === 'LOGA' && isLogaConfigured() ? 'LOGA' : 'ORANGE'

  try {
    // Nettoyage opportuniste : ne doit pas empêcher une réservation.
    purgeStaleUnpaidImages().catch((error) => console.error('[ecran] purge failed:', error))

    const booking = await createAdBooking({
      formula,
      startDate: period.start,
      endDate: period.end,
      amount: priceOf(formula, slot),
      whatsapp,
      omPhone,
      contentType: image ? 'IMAGE' : 'TEXT',
      messageText: text || null,
      image,
      invoice,
      slot,
      paymentProvider,
    })

    try {
      const paymentUrl = await startAdBookingPayment(booking)
      return NextResponse.json({ reference: booking.reference, paymentUrl }, { status: 201 })
    } catch {
      return bad(
        paymentProvider === 'LOGA'
          ? 'Échec de la connexion au service de paiement. Réessayez, ou payez par Orange Money.'
          : 'Échec de la connexion au service Orange Money. Veuillez réessayer.',
        502
      )
    }
  } catch (error) {
    console.error('[POST /api/reservations]', error)
    return bad('Une erreur est survenue. Veuillez réessayer.', 500)
  }
}
