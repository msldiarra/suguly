'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ALLOWED_IMAGE_TYPES,
  CALENDAR_START_DAYS,
  DEFAULT_SLOT,
  MAX_DAYS_AHEAD,
  SLOTS,
  SLOT_IDS,
  isSlotId,
  priceOf,
  type SlotId,
  FORMULAS,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  addDays,
  calendarMonths,
  calendarRange,
  describePeriodLong,
  describePeriod,
  formatFcfa,
  monthLong,
  nextSaturdayOffset,
  normalizeMaliPhone,
  parseIsoDate,
  toIsoDate,
  type FormulaId,
} from '@/lib/ecran'
import {
  AD_BADGE_MAX,
  AD_OFFER_MAX,
  AD_PHONE_MAX,
  AD_PLACE_MAX,
  AD_SHOP_MAX,
  AD_TEMPLATES,
  EMPTY_AD_FIELDS,
  adFieldsError,
  adSummary,
  getAdTemplate,
  isAdTemplateId,
  type AdFields,
  type AdTemplateId,
} from '@/lib/ad-templates'
import { INVOICE_COMPANY_MAX, INVOICE_NIF_MAX } from '@/lib/facture'
import { MESSAGE_STYLES, type MessageStyleId } from '@/lib/message-styles'
import { drawAd, loadAdFonts, loadPhoto } from '@/lib/render-ad'
import { canvasToFile, drawMessage, loadMessageFonts } from '@/lib/render-message'
import { recordDemo, recordStep } from '@/lib/suivi'
import { track } from '@/lib/track'
import { Logo } from './Logo'
import { PanelPhoto } from './PanelPhoto'
import { ScreenPreview } from './ScreenPreview'

export interface ScreenInfo {
  name: string
  landmark: string
  hours: string
  mapUrl: string
  photoUrl: string
}

interface Props {
  today: string
  screen: ScreenInfo
  cancelled: boolean
  supportWhatsapp: string
  /** Vrai quand les factures sont activées : la demande de facture est alors proposée aux annonceurs. */
  invoiceEnabled?: boolean
  /** Vrai quand le paiement par Loga (banque ou portefeuille, PI-SPI) est proposé en plus d'Orange Money. */
  logaOffered?: boolean
}

type Kind = 'PERSO' | 'PRO'
type Mode = 'TEXT' | 'IMAGE' | 'TEMPLATE'
// 0 : présentation. 1 à 4 : étapes de la réservation.
type Step = 0 | 1 | 2 | 3 | 4

const ANTON = { fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400 } as const
const WEEKDAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const WEEK_HEADER = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const INPUT =
  'w-full min-h-[54px] px-3.5 py-3 text-[18px] text-[#101014] bg-white border-2 border-[#101014] rounded-[10px]'
const PRIMARY =
  'w-full min-h-[58px] rounded-xl bg-[#101014] text-[#FFD500] text-[22px] uppercase flex items-center justify-center disabled:opacity-60'
const CHOICE = 'w-full text-left border-2 border-[#101014] rounded-xl p-4 flex items-center gap-3'
const SCREEN_RATIO = SCREEN_WIDTH / SCREEN_HEIGHT
const SCREEN_SIZE = `${SCREEN_WIDTH} × ${SCREEN_HEIGHT} px`
const SCREEN_SIZE_2X = `${SCREEN_WIDTH * 2} × ${SCREEN_HEIGHT * 2} px`
const STEP_EVENTS = ['step_1_message', 'step_2_date', 'step_3_whatsapp', 'step_4_paiement']
const DRAFT_KEY = 'suguly:brouillon'
// Ce qui défile sur le panneau de l'accueil : un visuel prêt à diffuser, puis un message écrit.
type Example = { image: string } | { text: string; style: MessageStyleId }
const EXAMPLES: Example[] = [
  { image: '/votre-pub-ici.png' },
  { text: 'Joyeux anniversaire Awa !', style: 'festif' },
  { image: '/exemple-publicite.jpg' },
]
// Côté commerçant, le panneau de l'accueil ne montre que des publicités.
const EXAMPLES_PRO: Example[] = [{ image: '/exemple-publicite.jpg' }, { image: '/votre-pub-ici.png' }]
type Audience = 'perso' | 'pro'
const STEP_TITLES = ['', 'Votre message', 'La date', 'Votre numéro', 'Paiement']

function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 w-6 h-6 rounded-full border-2 border-[#101014] flex items-center justify-center ${
        on ? 'bg-[#101014]' : 'bg-white'
      }`}
    >
      {on ? (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="#FFD500" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  )
}

export function BookingWizard({ today, screen, cancelled, supportWhatsapp, invoiceEnabled, logaOffered }: Props) {
  const [step, setStep] = useState<Step>(0)
  const [kind, setKind] = useState<Kind | null>(null)
  const [mode, setMode] = useState<Mode>('TEXT')
  const [text, setText] = useState('')
  const [styleId, setStyleId] = useState<MessageStyleId>('classique')
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [templateId, setTemplateId] = useState<AdTemplateId>('arrivage')
  const [ad, setAd] = useState<AdFields>(EMPTY_AD_FIELDS)
  const [adPhoto, setAdPhoto] = useState<File | null>(null)
  const [adPhotoImage, setAdPhotoImage] = useState<HTMLImageElement | null>(null)
  const [week, setWeek] = useState(false)
  const [slot, setSlot] = useState<SlotId>(DEFAULT_SLOT)
  const [dayOffset, setDayOffset] = useState<number | null>(null)
  const [whatsapp, setWhatsapp] = useState('')
  const [website, setWebsite] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [example, setExample] = useState(0)
  // Essai libre sur l'accueil : ce que le visiteur tape s'affiche aussitôt sur le panneau.
  const [demo, setDemo] = useState('')
  const [shownDays, setShownDays] = useState(CALENDAR_START_DAYS)
  const [wantInvoice, setWantInvoice] = useState(false)
  const [invoiceCompany, setInvoiceCompany] = useState('')
  const [invoiceNif, setInvoiceNif] = useState('')
  const [provider, setProvider] = useState<'ORANGE' | 'LOGA'>('ORANGE')
  const payWithLoga = Boolean(logaOffered) && provider === 'LOGA'
  const askInvoice = Boolean(invoiceEnabled) && kind === 'PRO'
  // L'accueil parle soit aux particuliers, soit aux commerçants ; le visiteur choisit en haut de page.
  const [audience, setAudience] = useState<Audience>('perso')
  const examples = audience === 'pro' ? EXAMPLES_PRO : EXAMPLES
  const demoText = demo.trim()
  const [demoFocused, setDemoFocused] = useState(false)
  // Pendant l'essai, le panneau ne défile plus : il montre le message, sans animation.
  // Côté commerçant, l'essai accepte aussi l'affiche du visiteur.
  const homeImage = audience === 'pro' && Boolean(file) ? previewUrl : null
  const demoActive = Boolean(demoText) || demoFocused || Boolean(homeImage)
  const demoPanelRef = useRef<HTMLDivElement>(null)

  // Sur téléphone, le clavier cache la moitié de l'écran : on remonte le panneau en haut
  // pour que le visiteur voie son message s'afficher pendant qu'il tape.
  const alignDemoPanel = useCallback((smooth: boolean) => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return
    demoPanelRef.current?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => {
    if (!demoFocused) return
    // Le clavier met un instant à s'ouvrir, puis réduit la zone visible : on recale à chaque fois.
    const timer = window.setTimeout(() => alignDemoPanel(true), 300)
    const viewport = window.visualViewport
    const onResize = () => alignDemoPanel(false)
    viewport?.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(timer)
      viewport?.removeEventListener('resize', onResize)
    }
  }, [demoFocused, alignDemoPanel])
  const [exampleUrl, setExampleUrl] = useState<string | null>('/votre-pub-ici.png')
  const topRef = useRef<HTMLDivElement>(null)

  const todayDate = useMemo(() => parseIsoDate(today) ?? new Date(), [today])
  const formula: FormulaId = kind === 'PERSO' ? 'PERSO' : week ? 'PRO_SEMAINE' : 'PRO_JOUR'
  const current = FORMULAS[formula]
  const price = priceOf(formula, slot)
  const template = getAdTemplate(templateId)
  const startDate = dayOffset ? addDays(todayDate, dayOffset) : null
  const period = startDate ? describePeriod(formula, startDate, slot) : ''
  const waLink = `https://wa.me/${supportWhatsapp}`
  // Jours réservables affichés : trois semaines au départ, étendues à la demande ou par une date déjà choisie.
  const selectableDays = Math.min(MAX_DAYS_AHEAD, Math.max(shownDays, dayOffset ?? 0))
  const range = calendarRange(todayDate, formula, dayOffset, selectableDays)
  const saturdayOffset = nextSaturdayOffset(todayDate)
  const supportLabel = `+${supportWhatsapp.slice(0, 3)} ${supportWhatsapp.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ')}`

  // Change d'étape, en gardant le bouton « retour » du téléphone utilisable.
  const goTo = useCallback((next: Step, push = true) => {
    setError(null)
    setStep(next)
    if (push && typeof window !== 'undefined') {
      window.history.pushState({ step: next }, '', next === 0 ? window.location.pathname : `#etape-${next}`)
    }
    track('booking_step', { step: next })
    // Un événement par étape, pour construire un entonnoir dans Analytics sans réglage.
    if (next >= 1) {
      track(STEP_EVENTS[next - 1])
      recordStep(next)
    }
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }))
  }, [])

  // Compte la visite après trois secondes de présence : les robots de prévisualisation sont déjà repartis.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') recordStep(0)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const target = Number(event.state?.step ?? 0)
      setError(null)
      setStep((target >= 0 && target <= 4 ? target : 0) as Step)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Reprise du brouillon (texte, date, numéro) après un rechargement ou un paiement annulé.
  useEffect(() => {
    let restoredStep: Step = 0
    let draftMode: unknown = null
    try {
      const raw = window.sessionStorage.getItem(DRAFT_KEY)
      if (raw) {
        const draft = JSON.parse(raw)
        if (draft.kind === 'PERSO' || draft.kind === 'PRO') setKind(draft.kind)
        if (typeof draft.text === 'string') setText(draft.text.slice(0, MAX_TEXT_LENGTH))
        if (typeof draft.week === 'boolean') setWeek(draft.week)
        if (isSlotId(draft.slot)) setSlot(draft.slot)
        if (MESSAGE_STYLES.some((style) => style.id === draft.styleId)) setStyleId(draft.styleId)
        if (typeof draft.whatsapp === 'string') setWhatsapp(draft.whatsapp)
        if (draft.kind === 'PRO' && draft.mode !== 'IMAGE') setMode('TEMPLATE')
        if (isAdTemplateId(draft.templateId)) setTemplateId(draft.templateId)
        if (draft.ad && typeof draft.ad === 'object') {
          const saved = draft.ad as Record<string, unknown>
          const read = (key: keyof AdFields, max: number) => (typeof saved[key] === 'string' ? (saved[key] as string).slice(0, max) : '')
          setAd({
            shop: read('shop', AD_SHOP_MAX),
            offer: read('offer', AD_OFFER_MAX),
            badge: read('badge', AD_BADGE_MAX),
            place: read('place', AD_PLACE_MAX),
            phone: read('phone', AD_PHONE_MAX),
          })
        }
        if (typeof draft.date === 'string') {
          const saved = parseIsoDate(draft.date)
          const offset = saved ? Math.round((saved.getTime() - todayDate.getTime()) / 86400000) : 0
          if (offset >= 1 && offset <= CALENDAR_START_DAYS) setDayOffset(offset)
        }
        draftMode = draft.mode
        if (cancelled && draft.kind) restoredStep = draft.mode === 'TEXT' && draft.text ? 4 : 1
      }
    } catch {
      // Brouillon illisible : on repart de zéro.
    }
    if (cancelled) {
      track('payment_cancelled')
      setStep(restoredStep)
      setError(
        restoredStep === 1 && draftMode === 'IMAGE'
          ? 'Paiement annulé. Ajoutez de nouveau votre image pour reprendre.'
          : 'Paiement annulé. Vous pouvez reprendre votre réservation.'
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ kind, mode, text, styleId, templateId, ad, week, slot, whatsapp, date: startDate ? toIsoDate(startDate) : null })
      )
    } catch {
      // Stockage indisponible : sans conséquence.
    }
  }, [kind, mode, text, styleId, templateId, ad, week, slot, whatsapp, startDate])

  useEffect(() => {
    setImageSize(null)
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    // Dimensions de l'image, pour prévenir si elle n'est pas au format de l'écran.
    const probe = new window.Image()
    probe.onload = () => setImageSize({ width: probe.naturalWidth, height: probe.naturalHeight })
    probe.src = url
    return () => {
      probe.onload = null
      URL.revokeObjectURL(url)
    }
  }, [file])

  // Dessine le message écrit dans le modèle choisi : cette image est aussi celle qui sera diffusée.
  useEffect(() => {
    if (mode === 'IMAGE' || (mode === 'TEXT' && !text.trim())) {
      setRenderedUrl(null)
      return
    }
    let cancelledRender = false
    const timer = window.setTimeout(async () => {
      if (mode === 'TEMPLATE') {
        await loadAdFonts()
        if (cancelledRender) return
        const canvas = drawAd(templateId, ad, adPhotoImage)
        setRenderedUrl(canvas ? canvas.toDataURL('image/jpeg', 0.85) : null)
        return
      }
      await loadMessageFonts()
      if (cancelledRender) return
      const canvas = drawMessage(text, styleId)
      setRenderedUrl(canvas ? canvas.toDataURL('image/png') : null)
    }, 120)
    return () => {
      cancelledRender = true
      window.clearTimeout(timer)
    }
  }, [mode, text, styleId, templateId, ad, adPhotoImage])

  // Photo du produit pour un modèle de publicité.
  useEffect(() => {
    if (!adPhoto) {
      setAdPhotoImage(null)
      return
    }
    let stale = false
    loadPhoto(adPhoto).then((image) => {
      if (!stale) setAdPhotoImage(image)
    })
    return () => {
      stale = true
    }
  }, [adPhoto])

  // L'exemple de la présentation est dessiné avec les mêmes modèles que les vrais messages.
  useEffect(() => {
    if (step !== 0) return
    if (homeImage) {
      setExampleUrl(homeImage)
      return
    }
    if (demoText) {
      let staleDemo = false
      const timer = window.setTimeout(async () => {
        if (audience === 'pro') await loadAdFonts()
        else await loadMessageFonts()
        if (staleDemo) return
        const canvas =
          audience === 'pro'
            ? drawAd('arrivage', { ...EMPTY_AD_FIELDS, shop: demoText }, null)
            : drawMessage(demoText, 'festif')
        setExampleUrl(canvas ? canvas.toDataURL('image/png') : null)
      }, 150)
      return () => {
        staleDemo = true
        window.clearTimeout(timer)
      }
    }
    const shown = examples[example % examples.length]
    if ('image' in shown) {
      setExampleUrl(shown.image)
      return
    }
    let stale = false
    loadMessageFonts().then(() => {
      if (stale) return
      const canvas = drawMessage(shown.text, shown.style)
      setExampleUrl(canvas ? canvas.toDataURL('image/png') : null)
    })
    return () => {
      stale = true
    }
  }, [step, example, demoText, audience, examples, homeImage])

  // Exemples qui défilent sur l'écran de présentation.
  useEffect(() => {
    if (step !== 0 || demoActive) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setExample((i) => i + 1), 4500)
    return () => window.clearInterval(timer)
  }, [step, demoActive])

  // Bouton de l'accueil : reprend le message d'essai s'il y en a un.
  function startFromHome() {
    track('start_booking', { ...(demoText ? { entry: 'essai' } : {}), audience })
    if (audience === 'pro') {
      setKind('PRO')
      setMode(homeImage ? 'IMAGE' : 'TEMPLATE')
      if (demoText) setAd((fields) => ({ ...fields, shop: demoText.slice(0, AD_SHOP_MAX) }))
    } else if (demoText) {
      setKind('PERSO')
      setMode('TEXT')
      setText(demo)
      setStyleId('festif')
    }
    goTo(1)
  }

  // Un lien suguly.com/?pour=commerce ouvre directement le côté commerçant.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('pour') === 'commerce') setAudience('pro')
  }, [])

  function chooseAudience(next: Audience) {
    if (next === audience) return
    setAudience(next)
    setDemo('')
    setExample(0)
    track('audience_switch', { audience: next })
  }

  function acceptFile(picked: File | null) {
    if (!picked) return
    if (!ALLOWED_IMAGE_TYPES.includes(picked.type)) {
      setFile(null)
      setError('Format non accepté. Envoyez une image JPG ou PNG.')
      return
    }
    if (picked.size > MAX_IMAGE_BYTES) {
      setFile(null)
      setError('Image trop lourde (5 Mo maximum).')
      return
    }
    setError(null)
    setFile(picked)
  }

  function onAdPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    if (!picked) return
    if (!ALLOWED_IMAGE_TYPES.includes(picked.type)) return setError('Format non accepté. Choisissez une photo JPG ou PNG.')
    setError(null)
    setAdPhoto(picked)
  }

  function setAdField(key: keyof AdFields, value: string) {
    setAd((fields) => ({ ...fields, [key]: value }))
    setError(null)
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    acceptFile(e.target.files?.[0] ?? null)
  }

  function onDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setDragging(false)
    acceptFile(e.dataTransfer.files?.[0] ?? null)
  }

  function contentError(): string | null {
    if (!kind) return 'Choisissez d’abord le type de message.'
    if (mode === 'TEXT' && !text.trim()) return 'Écrivez votre message.'
    if (mode === 'IMAGE' && !file) return 'Ajoutez votre image, ou choisissez « Écrire un texte ».'
    if (mode === 'TEMPLATE') return adFieldsError(templateId, ad)
    return null
  }

  function next() {
    if (step === 1) {
      const problem = contentError()
      if (problem) return setError(problem)
      return goTo(2)
    }
    if (step === 2) {
      if (!dayOffset) return setError('Touchez une date dans le calendrier.')
      return goTo(3)
    }
    if (step === 3) {
      if (!normalizeMaliPhone(whatsapp)) return setError('Entrez votre numéro WhatsApp à 8 chiffres.')
      if (askInvoice && wantInvoice && !invoiceCompany.trim()) {
        return setError('Écrivez le nom de l’entreprise à facturer, ou décochez la facture.')
      }
      return goTo(4)
    }
  }

  async function pay() {
    if (submitting) return
    const problem = contentError()
    if (problem) {
      goTo(1)
      return setError(problem)
    }
    if (!startDate) {
      goTo(2)
      return setError('Touchez une date dans le calendrier.')
    }

    const body = new FormData()
    body.set('formula', formula)
    body.set('date', toIsoDate(startDate))
    body.set('whatsapp', whatsapp)
    if (formula === 'PERSO') body.set('slot', slot)
    if (askInvoice && wantInvoice && invoiceCompany.trim()) {
      body.set('invoiceCompany', invoiceCompany)
      body.set('invoiceNif', invoiceNif)
    }
    if (mode === 'IMAGE' && file) body.set('image', file)
    if (mode === 'TEXT') {
      body.set('text', text.trim())
      // On joint l'image du message telle que le client l'a vue : c'est le fichier à diffuser.
      await loadMessageFonts()
      const canvas = drawMessage(text, styleId)
      const rendered = canvas ? await canvasToFile(canvas, `message-${styleId}.png`) : null
      if (rendered) body.set('image', rendered)
    }
    if (mode === 'TEMPLATE') {
      body.set('text', adSummary(templateId, ad, MAX_TEXT_LENGTH))
      await loadAdFonts()
      const canvas = drawAd(templateId, ad, adPhotoImage)
      const rendered = canvas ? await canvasToFile(canvas, `publicite-${templateId}.png`) : null
      if (!rendered) return setError('Impossible de préparer votre publicité. Réessayez, ou envoyez une image.')
      body.set('image', rendered)
    }
    body.set('website', website)
    if (payWithLoga) body.set('provider', 'LOGA')

    setSubmitting(true)
    setError(null)
    track('begin_checkout', { formula, value: price, currency: 'XOF', content: mode })
    recordStep(5)
    try {
      const res = await fetch('/api/reservations', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.paymentUrl) {
        track('checkout_error', { formula, status: res.status })
        setError(data.error || 'Une erreur est survenue. Veuillez réessayer.')
        setSubmitting(false)
        return
      }
      track('payment_redirect', { formula, value: price, currency: 'XOF', provider: payWithLoga ? 'loga' : 'orange' })
      window.location.href = data.paymentUrl
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.')
      setSubmitting(false)
    }
  }

  // Tant que l'image du texte n'est pas prête, on affiche le texte brut.
  const previewText = mode === 'TEXT' && !renderedUrl ? text : ''
  const previewImage = mode === 'IMAGE' ? previewUrl : renderedUrl
  const ratio = imageSize ? imageSize.width / imageSize.height : null
  const offFormat = ratio !== null && Math.abs(ratio - SCREEN_RATIO) > 0.06

  return (
    <div ref={topRef} className="w-full max-w-[480px] lg:max-w-none mx-auto bg-[#F4F3EE] text-[#101014] flex flex-col font-medium min-h-screen">
      {/* ------------------------------------------------------------ Présentation */}
      {step === 0 ? (
        <>
          <header className="bg-[#101014] text-white">
           <div className="px-5 pt-4 pb-5 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-x-14 lg:gap-y-7 lg:max-w-[1120px] lg:mx-auto lg:px-8 lg:pt-8 lg:pb-14">
            <div className="flex flex-col gap-3 lg:gap-5 lg:col-start-1 lg:row-start-1 lg:self-end">
              <div className="flex items-center justify-between gap-3">
                <Logo size={26} />
                <div role="group" aria-label="Vous êtes" className="flex p-0.5 rounded-full bg-[#2B2B33]">
                  {(
                    [
                      ['perso', 'Particulier'],
                      ['pro', 'Commerçant'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={audience === id}
                      onClick={() => chooseAudience(id)}
                      className={`min-h-[36px] px-3 text-[14px] font-bold rounded-full ${
                        audience === id ? 'bg-[#FFD500] text-[#101014]' : 'text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <h1 className="m-0 text-[36px] lg:text-[68px] lg:mt-6 leading-[1.08] lg:leading-[1.02] uppercase" style={ANTON}>
                {audience === 'pro' ? 'Votre boutique.' : 'Votre message.'}
                <br />
                Sur écran géant.
              </h1>
              <p className="m-0 hidden lg:block text-xl leading-[1.4] text-[#D9D9DE]">
                {audience === 'pro'
                  ? 'Annoncez vos promotions et vos arrivages sur un vrai écran géant, sans graphiste.'
                  : 'Affichez-vous sur un vrai écran géant, en pleine rue à Bamako.'}
              </p>
            </div>

            {screen.photoUrl ? (
              <figure className="m-0 flex flex-col gap-1.5 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screen.photoUrl}
                  alt={`L’écran géant : ${screen.name}`}
                  className="w-full aspect-[9/5] object-cover rounded-xl"
                />
                <figcaption className="text-sm text-[#D9D9DE]">L’écran : {screen.name}</figcaption>
              </figure>
            ) : (
              <div ref={demoPanelRef} className="scroll-mt-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center">
                <PanelPhoto
                  messageUrl={exampleUrl}
                  instant={demoActive}
                  caption={
                    demoText || homeImage
                      ? audience === 'pro'
                        ? 'Illustration · Votre publicité sur l’écran'
                        : 'Illustration · Votre message sur l’écran'
                      : `Illustration · Écran : ${screen.name}`
                  }
                />
              </div>
            )}

            <div className="flex flex-col gap-3 lg:gap-5 lg:col-start-1 lg:row-start-2 lg:self-start">
            {screen.photoUrl ? null : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="essai" className="text-[15px] font-bold text-[#FFD500]">
                  {audience === 'pro' ? 'Essayez : votre nom ou votre affiche' : 'Essayez : écrivez votre message'}
                </label>
                <div className="flex gap-2">
                <input
                  id="essai"
                  type="text"
                  maxLength={audience === 'pro' ? AD_SHOP_MAX : MAX_TEXT_LENGTH}
                  value={demo}
                  onChange={(e) => {
                    if (!demo && e.target.value) {
                      track('demo_typed')
                      recordDemo()
                    }
                    setDemo(e.target.value)
                    // Taper un nom revient au modèle : l'affiche envoyée n'est plus affichée.
                    if (audience === 'pro' && file) setFile(null)
                  }}
                  onFocus={() => setDemoFocused(true)}
                  onBlur={() => setDemoFocused(false)}
                  placeholder={audience === 'pro' ? 'Ex. : Boutique Awa' : 'Ex. : Joyeux anniversaire Awa !'}
                  enterKeyHint="go"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') startFromHome()
                  }}
                  className="flex-1 min-w-0 min-h-[52px] px-3.5 text-lg bg-white text-[#101014] border-2 border-[#FFD500] rounded-[10px]"
                />
                {audience === 'pro' ? (
                  <label
                    className={`relative shrink-0 cursor-pointer min-h-[52px] px-3 flex items-center text-center text-[14px] leading-tight font-bold rounded-[10px] border-2 border-[#FFD500] ${
                      homeImage ? 'bg-[#FFD500] text-[#101014]' : 'text-[#FFD500]'
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      className="absolute opacity-0 w-px h-px"
                      onChange={(e) => {
                        const picked = e.target.files?.[0] ?? null
                        if (!picked) return
                        setDemo('')
                        acceptFile(picked)
                        track('demo_image')
                        recordDemo()
                      }}
                    />
                    {homeImage ? 'Changer d’affiche' : 'Mon affiche'}
                  </label>
                ) : null}
                </div>
                {audience === 'pro' && error && step === 0 ? (
                  <p role="alert" className="m-0 text-sm font-bold text-[#FFB4A8]">
                    {error}
                  </p>
                ) : null}
              </div>
            )}
            <div className="flex items-end justify-between lg:justify-start gap-3 lg:gap-8">
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#D9D9DE]">À partir de</span>
                <span className="text-[38px] leading-none text-[#FFD500]" style={ANTON}>
                  {formatFcfa(audience === 'pro' ? FORMULAS.PRO_JOUR.price : FORMULAS.PERSO.price)}
                </span>
              </div>
              <span className="text-sm text-[#D9D9DE] text-right">
                {audience === 'pro' ? 'la journée, sans graphiste' : 'Sans compte'}
                <br />
                Paiement Orange Money
              </span>
            </div>

            <button
              type="button"
              className="w-full lg:w-auto lg:self-start lg:px-12 min-h-[58px] rounded-xl bg-[#FFD500] text-[#101014] text-[22px] uppercase flex items-center justify-center"
              style={ANTON}
              onClick={startFromHome}
            >
              {audience === 'pro'
                ? homeImage
                  ? 'Continuer avec mon affiche'
                  : demoText
                    ? 'Continuer ma publicité'
                    : 'Créer ma publicité'
                : demoText
                  ? 'Continuer avec ce message'
                  : 'Créer mon message'}
            </button>
            <p className="m-0 text-sm text-[#D9D9DE] text-center lg:text-left">
              Essai libre : vous ne payez qu’à la dernière étape.
            </p>
            </div>
           </div>
          </header>

          <div className="px-4 pt-5 pb-6 flex flex-col gap-5 lg:w-full lg:max-w-[1120px] lg:mx-auto lg:px-8 lg:pt-12 lg:pb-12 lg:gap-10">
            <div className="flex flex-col gap-3">
              <h2 className="m-0 text-xl uppercase" style={ANTON}>
                Comment ça marche ?
              </h2>
              <ol className="m-0 p-0 list-none flex flex-col gap-2.5 lg:grid lg:grid-cols-3 lg:gap-4">
                {[
                  ['Créez votre message', 'Écrivez-le et choisissez un style, ou envoyez votre image.'],
                  ['Choisissez la date', 'Le jour où il passe sur l’écran.'],
                  ['Payez par Orange Money', 'Vous recevez la photo de votre message à l’écran.'],
                ].map(([title, detail], index) => (
                  <li key={title} className="bg-white rounded-2xl p-4 flex items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="shrink-0 w-[38px] h-[38px] rounded-full bg-[#101014] text-[#FFD500] text-[20px] flex items-center justify-center"
                      style={ANTON}
                    >
                      {index + 1}
                    </span>
                    <span className="flex flex-col text-base leading-[1.35]">
                      <strong className="font-bold">{title}</strong>
                      <span className="text-[15px] text-[#3A3A44]">{detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Commerçants : une publicité sans graphiste, à partir d'un modèle. */}
            <section className="bg-[#101014] text-white rounded-2xl p-[18px] flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:p-7">
              <div className="flex flex-col gap-2.5">
                <div className="text-sm font-bold text-[#FFD500]">Commerçants</div>
                <h2 className="m-0 text-[28px] leading-[1.1] uppercase" style={ANTON}>
                  Annoncez vos promotions et vos arrivages
                </h2>
                <p className="m-0 text-[15px] leading-[1.4] text-[#D9D9DE]">
                  Votre boutique sur écran géant, à deux pas de vos clients. Sans graphiste : choisissez un modèle et
                  remplissez-le.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 lg:shrink-0 lg:items-start">
                <div className="flex items-baseline gap-2">
                  <span className="text-[34px] leading-none text-[#FFD500]" style={ANTON}>
                    {formatFcfa(FORMULAS.PRO_JOUR.price)}
                  </span>
                  <span className="text-[15px] font-bold text-[#D9D9DE]">la journée</span>
                </div>
                <button
                  type="button"
                  className="w-full lg:w-auto lg:px-10 min-h-[54px] rounded-xl bg-[#FFD500] text-[#101014] text-[20px] uppercase flex items-center justify-center"
                  style={ANTON}
                  onClick={() => {
                    track('start_booking', { entry: 'commercant' })
                    setKind('PRO')
                    setMode('TEMPLATE')
                    goTo(1)
                  }}
                >
                  Créer ma publicité
                </button>
              </div>
            </section>

            <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-stretch">
            <section className="bg-white rounded-2xl overflow-hidden flex flex-col">
              <div className="px-[18px] pt-4 pb-[18px] flex flex-col gap-1.5">
                <div className="text-sm font-bold text-[#3A3A44]">Où se trouve l’écran ?</div>
                <div className="text-2xl uppercase" style={ANTON}>
                  {screen.name}
                </div>
                {screen.landmark ? <div className="text-[15px] text-[#3A3A44]">{screen.landmark}</div> : null}
                {screen.hours ? <div className="text-[15px] text-[#3A3A44]">Allumé : {screen.hours}</div> : null}
                {screen.mapUrl ? (
                  <a
                    href={screen.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start min-h-[44px] flex items-center text-[15px] font-bold underline"
                  >
                    Voir sur la carte
                  </a>
                ) : null}
              </div>
            </section>

            {/* Annonceurs et graphistes : tarifs et format du visuel, sur grand écran. */}
            <section className="hidden lg:flex bg-white rounded-2xl px-[18px] pt-4 pb-[18px] flex-col gap-3">
              <div className="text-sm font-bold text-[#3A3A44]">Annonceur ou graphiste ?</div>
              <div className="text-2xl uppercase" style={ANTON}>
                Diffusez votre visuel
              </div>
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-[15px] text-[#2B2B33]">
                <li>
                  <strong className="font-bold">{formatFcfa(FORMULAS.PRO_JOUR.price)}</strong> la journée ·{' '}
                  <strong className="font-bold">{formatFcfa(FORMULAS.PRO_SEMAINE.price)}</strong> les 7 jours
                </li>
                <li>
                  Visuel en paysage : {SCREEN_SIZE}, ou {SCREEN_SIZE_2X}.
                </li>
                <li>JPG ou PNG, 5 Mo maximum.</li>
              </ul>
              <button
                type="button"
                className="self-start mt-auto min-h-[48px] px-6 rounded-full border-2 border-[#101014] text-[15px] font-bold"
                onClick={() => {
                  track('start_booking', { entry: 'pro' })
                  setKind('PRO')
                  setMode('IMAGE')
                  goTo(1)
                }}
              >
                Réserver une publicité
              </button>
            </section>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* -------------------------------------------------------- En-tête d'étape */}
          <header className="bg-[#101014] text-white">
           <div className="px-5 pt-4 pb-4 flex flex-col gap-3 lg:w-full lg:max-w-[1120px] lg:mx-auto lg:px-8 lg:pt-5 lg:pb-5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goTo((step - 1) as Step)}
                className="min-h-[44px] -ml-1 px-1 flex items-center gap-1.5 text-[15px] font-bold text-white"
              >
                <svg aria-hidden="true" viewBox="0 0 16 16" className="w-4 h-4">
                  <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Retour
              </button>
              <Logo size={21} />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="text-sm font-bold text-[#D9D9DE]">
                Étape {step} sur 4 · {STEP_TITLES[step]}
              </div>
              <div
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={4}
                aria-valuenow={step}
                aria-label={`Étape ${step} sur 4`}
                className="grid grid-cols-4 gap-1.5"
              >
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className={`h-1.5 rounded-full ${n <= step ? 'bg-[#FFD500]' : 'bg-[#3A3A44]'}`} />
                ))}
              </div>
            </div>
           </div>
          </header>

          <div className="lg:w-full lg:max-w-[1120px] lg:mx-auto lg:px-8 lg:grid lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] lg:gap-14 lg:items-start">
          <div className="px-4 pt-5 pb-8 flex flex-col gap-5 lg:px-0 lg:pt-10 lg:pb-12">
            {/* ---------------------------------------------------------- Étape 1 */}
            {step === 1 ? (
              <>
                <h1 className="m-0 text-[30px] leading-[1.1] uppercase" style={ANTON}>
                  Que voulez-vous afficher ?
                </h1>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    aria-pressed={kind === 'PERSO'}
                    onClick={() => {
                      setKind('PERSO')
                      if (mode === 'TEMPLATE') setMode('TEXT')
                      setError(null)
                    }}
                    className={`${CHOICE} ${kind === 'PERSO' ? 'bg-[#FFD500]' : 'bg-white'}`}
                  >
                    <Radio on={kind === 'PERSO'} />
                    <span className="flex-1 flex flex-col gap-0.5">
                      <span className="text-[17px] font-bold">Un message personnel</span>
                      <span className="text-sm text-[#2B2B33]">Anniversaire, mariage, félicitations.</span>
                    </span>
                    <span className="flex flex-col items-end whitespace-nowrap">
                      <span className="text-[22px] leading-none" style={ANTON}>
                        {formatFcfa(FORMULAS.PERSO.price)}
                      </span>
                      <span className="text-xs font-bold text-[#2B2B33]">le créneau</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={kind === 'PRO'}
                    onClick={() => {
                      setKind('PRO')
                      // Une publicité se fait avec un modèle ou une image, pas avec un simple texte.
                      if (mode === 'TEXT') setMode('TEMPLATE')
                      setError(null)
                    }}
                    className={`${CHOICE} ${kind === 'PRO' ? 'bg-[#FFD500]' : 'bg-white'}`}
                  >
                    <Radio on={kind === 'PRO'} />
                    <span className="flex-1 flex flex-col gap-0.5">
                      <span className="text-[17px] font-bold">Une publicité</span>
                      <span className="text-sm text-[#2B2B33]">Commerce, entreprise, événement.</span>
                    </span>
                    <span className="flex flex-col items-end whitespace-nowrap">
                      <span className="text-xs font-bold text-[#2B2B33]">dès</span>
                      <span className="text-[22px] leading-none" style={ANTON}>
                        {formatFcfa(FORMULAS.PRO_JOUR.price)}
                      </span>
                    </span>
                  </button>
                </div>

                {kind ? (
                  <>
                    <div className={`grid gap-2 grid-cols-2`}>
                      {kind === 'PRO' ? (
                        <button
                          type="button"
                          aria-pressed={mode === 'TEMPLATE'}
                          onClick={() => {
                            setMode('TEMPLATE')
                            setError(null)
                          }}
                          className={`min-h-[50px] px-1 text-[14px] leading-tight font-bold border-2 border-[#101014] rounded-[10px] ${
                            mode === 'TEMPLATE' ? 'bg-[#FFD500]' : 'bg-white'
                          }`}
                        >
                          Utiliser un modèle
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-pressed={mode === 'TEXT'}
                          onClick={() => {
                            setMode('TEXT')
                            setError(null)
                          }}
                          className={`min-h-[50px] px-1 text-[14px] leading-tight font-bold border-2 border-[#101014] rounded-[10px] ${
                            mode === 'TEXT' ? 'bg-[#FFD500]' : 'bg-white'
                          }`}
                        >
                          Écrire un texte
                        </button>
                      )}
                      <button
                        type="button"
                        aria-pressed={mode === 'IMAGE'}
                        onClick={() => {
                          setMode('IMAGE')
                          setError(null)
                        }}
                        className={`min-h-[50px] px-1 text-[14px] leading-tight font-bold border-2 border-[#101014] rounded-[10px] ${
                          mode === 'IMAGE' ? 'bg-[#FFD500]' : 'bg-white'
                        }`}
                      >
                        Envoyer une image
                      </button>
                    </div>

                    {mode === 'TEMPLATE' ? (
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-col gap-2">
                          <div className="text-base font-bold">Choisissez un modèle</div>
                          <div className="grid grid-cols-3 gap-2.5">
                            {AD_TEMPLATES.map((option) => (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={templateId === option.id}
                                onClick={() => {
                                  setTemplateId(option.id)
                                  setError(null)
                                  track('select_template', { template: option.id })
                                }}
                                className="flex flex-col items-center gap-1"
                              >
                                <span
                                  className={`w-full h-[56px] rounded-[10px] flex items-center justify-center text-[17px] uppercase border-2 ${
                                    templateId === option.id
                                      ? 'border-[#101014] ring-2 ring-[#101014] ring-offset-2 ring-offset-[#F4F3EE]'
                                      : 'border-transparent'
                                  }`}
                                  style={{ ...ANTON, background: option.background, color: option.accent }}
                                >
                                  {option.swatch}
                                </span>
                                <span className={`text-[13px] ${templateId === option.id ? 'font-bold' : ''}`}>{option.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="ad-shop" className="text-base font-bold">
                            Nom de votre boutique
                          </label>
                          <input
                            id="ad-shop"
                            type="text"
                            maxLength={AD_SHOP_MAX}
                            value={ad.shop}
                            onChange={(e) => setAdField('shop', e.target.value)}
                            placeholder="Ex. : Boutique Awa"
                            className={INPUT}
                          />
                        </div>

                        {template.hasBadge ? (
                          <div className="flex flex-col gap-1.5">
                            <label htmlFor="ad-badge" className="text-base font-bold">
                              Votre remise ou votre prix
                            </label>
                            <input
                              id="ad-badge"
                              type="text"
                              maxLength={AD_BADGE_MAX}
                              value={ad.badge}
                              onChange={(e) => setAdField('badge', e.target.value)}
                              placeholder="Ex. : -20 % ou 5 000 F"
                              className={INPUT}
                            />
                          </div>
                        ) : null}

                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="ad-offer" className="text-base font-bold">
                            {template.offerLabel}
                          </label>
                          <input
                            id="ad-offer"
                            type="text"
                            maxLength={AD_OFFER_MAX}
                            value={ad.offer}
                            onChange={(e) => setAdField('offer', e.target.value)}
                            placeholder={template.offerPlaceholder}
                            className={INPUT}
                          />
                          <div className="text-sm text-[#3A3A44]">{AD_OFFER_MAX} caractères maximum, pour rester lisible de loin.</div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="ad-place" className="text-base font-bold">
                            Où vous trouver
                          </label>
                          <input
                            id="ad-place"
                            type="text"
                            maxLength={AD_PLACE_MAX}
                            value={ad.place}
                            onChange={(e) => setAdField('place', e.target.value)}
                            placeholder="Ex. : Grand Marché, allée 3"
                            className={INPUT}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="ad-phone" className="text-base font-bold">
                            Téléphone à afficher (facultatif)
                          </label>
                          <input
                            id="ad-phone"
                            type="tel"
                            inputMode="tel"
                            maxLength={AD_PHONE_MAX}
                            value={ad.phone}
                            onChange={(e) => setAdField('phone', e.target.value)}
                            placeholder="Ex. : 70 00 00 00"
                            className={INPUT}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <div className="text-base font-bold">Photo du produit (facultatif)</div>
                          <label className="relative cursor-pointer bg-white border-2 border-dashed border-[#101014] rounded-xl px-4 py-4 flex flex-col items-center gap-1 text-center">
                            <input
                              type="file"
                              accept="image/jpeg,image/png"
                              onChange={onAdPhotoChange}
                              className="absolute opacity-0 w-px h-px"
                            />
                            <span className="text-base font-bold break-all">
                              {adPhoto ? adPhoto.name : 'Prendre ou choisir une photo'}
                            </span>
                            <span className="text-sm text-[#3A3A44]">
                              {adPhoto ? 'Touchez pour la remplacer' : 'Sans photo, le texte prend toute la largeur.'}
                            </span>
                          </label>
                          {adPhoto ? (
                            <button
                              type="button"
                              onClick={() => setAdPhoto(null)}
                              className="self-start min-h-[44px] text-[15px] font-bold underline"
                            >
                              Retirer la photo
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : mode === 'TEXT' ? (
                      <div className="flex flex-col gap-2">
                        <label htmlFor="texte" className="text-base font-bold">
                          Écrivez votre message ici
                        </label>
                        <textarea
                          id="texte"
                          rows={3}
                          maxLength={MAX_TEXT_LENGTH}
                          value={text}
                          onChange={(e) => {
                            setText(e.target.value)
                            setError(null)
                          }}
                          placeholder={
                            kind === 'PERSO' ? 'Ex. : Joyeux anniversaire Awa !' : 'Ex. : Restaurant Le Baobab, ouvert tous les soirs'
                          }
                          className={INPUT}
                        />
                        <div className="text-sm text-[#3A3A44]">
                          {text.length} / {MAX_TEXT_LENGTH} caractères
                        </div>

                        <div className="text-base font-bold mt-1">Choisissez un style</div>
                        <div className="grid grid-cols-4 gap-2">
                          {MESSAGE_STYLES.map((style) => (
                            <button
                              key={style.id}
                              type="button"
                              aria-pressed={styleId === style.id}
                              onClick={() => {
                                setStyleId(style.id)
                                track('select_style', { style: style.id })
                              }}
                              className="flex flex-col items-center gap-1"
                            >
                              <span
                                className={`w-full h-[52px] rounded-[10px] flex items-center justify-center text-lg border-2 ${
                                  styleId === style.id ? 'border-[#101014] ring-2 ring-[#101014] ring-offset-2 ring-offset-[#F4F3EE]' : 'border-[#C9C8C2]'
                                }`}
                                style={{
                                  background: style.background,
                                  color: style.color,
                                  fontFamily: style.font === 'anton' ? "'Anton', Impact, sans-serif" : "'Playfair Display', Georgia, serif",
                                  fontStyle: style.font === 'playfair' ? 'italic' : 'normal',
                                  fontWeight: style.font === 'playfair' ? 700 : 400,
                                }}
                              >
                                Aa
                              </span>
                              <span className={`text-[13px] ${styleId === style.id ? 'font-bold' : ''}`}>{style.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                      <label
                        onDragOver={(e) => {
                          e.preventDefault()
                          setDragging(true)
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={onDrop}
                        className={`relative cursor-pointer border-2 border-dashed border-[#101014] rounded-xl px-4 py-5 lg:py-9 flex flex-col items-center gap-1.5 text-center ${
                          dragging ? 'bg-[#FFD500]' : 'bg-white'
                        }`}
                      >
                        <input
                          type="file"
                          accept="image/jpeg,image/png"
                          onChange={onFileChange}
                          className="absolute opacity-0 w-px h-px"
                        />
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="w-7 h-7">
                          <path d="M12 16V5M7 10l5-5 5 5M5 19h14" fill="none" stroke="#101014" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="text-base font-bold break-all">
                          {file ? (
                            file.name
                          ) : (
                            <>
                              <span className="lg:hidden">Touchez pour choisir votre image</span>
                              <span className="hidden lg:inline">Glissez votre image ici, ou cliquez pour la choisir</span>
                            </>
                          )}
                        </span>
                        <span className="text-sm text-[#3A3A44]">
                          {file ? (
                            <>
                              {imageSize ? `${imageSize.width} × ${imageSize.height} px · ` : ''}
                              <span className="lg:hidden">Touchez pour la remplacer</span>
                              <span className="hidden lg:inline">Cliquez ou glissez une autre image pour la remplacer</span>
                            </>
                          ) : (
                            'JPG ou PNG, de préférence en largeur · 5 Mo maximum'
                          )}
                        </span>
                      </label>
                      <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
                        Format de l’écran : paysage, {SCREEN_SIZE}. Préparez votre visuel à cette taille ou au double (
                        {SCREEN_SIZE_2X}). Texte gros et court : l’écran a peu de points, les petits détails
                        disparaissent.
                      </p>
                      {offFormat ? (
                        <p className="m-0 text-sm leading-[1.45] font-bold text-[#8A4B00]">
                          Votre image n’est pas aux proportions de l’écran : elle passera avec des bandes noires{' '}
                          {ratio !== null && ratio < SCREEN_RATIO ? 'sur les côtés' : 'en haut et en bas'}. Vérifiez l’aperçu.
                        </p>
                      ) : null}
                      </div>
                    )}

                    <div className="flex flex-col gap-2 lg:hidden">
                      <div className="text-base font-bold">Voici ce qui passera sur l’écran</div>
                      <ScreenPreview
                        text={previewText}
                        imageUrl={previewImage}
                        placeholder={mode === 'TEXT' ? 'Votre message apparaîtra ici' : 'Votre image apparaîtra ici'}
                        caption={
                          mode === 'IMAGE'
                            ? 'Aperçu de votre image sur l’écran.'
                            : 'C’est exactement cette image qui passera sur l’écran.'
                        }
                      />
                    </div>
                  </>
                ) : null}
              </>
            ) : null}

            {/* ---------------------------------------------------------- Étape 2 */}
            {step === 2 ? (
              <>
                <h1 className="m-0 text-[30px] leading-[1.1] uppercase" style={ANTON}>
                  {kind === 'PERSO' ? 'Quel jour, à quel moment ?' : 'Quand, et combien de temps ?'}
                </h1>

                {kind === 'PERSO' ? (
                  <div className="flex flex-col gap-2.5">
                    <p className="m-0 text-base leading-[1.45] text-[#2B2B33]">
                      Votre message passe plusieurs fois par heure, pendant tout le créneau choisi.
                    </p>
                    <div role="group" aria-label="Moment de la journée" className="grid grid-cols-3 gap-2">
                      {SLOT_IDS.filter((id) => id !== 'JOURNEE').map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={slot === id}
                          onClick={() => {
                            setSlot(id)
                            track('select_slot', { slot: id })
                          }}
                          className={`min-h-[72px] px-1 rounded-[10px] border-2 border-[#101014] flex flex-col items-center justify-center gap-0.5 ${
                            slot === id ? 'bg-[#FFD500]' : 'bg-white'
                          }`}
                        >
                          <span className="text-[15px] font-bold leading-tight">{SLOTS[id].label}</span>
                          <span className="text-[13px] leading-tight">{SLOTS[id].hours}</span>
                          <span className="text-[13px] font-bold leading-tight">{formatFcfa(SLOTS[id].price)}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-pressed={slot === 'JOURNEE'}
                      onClick={() => {
                        setSlot('JOURNEE')
                        track('select_slot', { slot: 'JOURNEE' })
                      }}
                      className={`min-h-[56px] px-3 rounded-[10px] border-2 border-[#101014] flex items-center justify-between gap-3 ${
                        slot === 'JOURNEE' ? 'bg-[#FFD500]' : 'bg-white'
                      }`}
                    >
                      <span className="flex flex-col items-start">
                        <span className="text-[15px] font-bold leading-tight">{SLOTS.JOURNEE.label}</span>
                        <span className="text-[13px] leading-tight">{SLOTS.JOURNEE.hours}</span>
                      </span>
                      <span className="text-[15px] font-bold">{formatFcfa(SLOTS.JOURNEE.price)}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {[
                      { value: false, title: '1 jour', price: FORMULAS.PRO_JOUR.price, detail: 'Une journée complète.' },
                      {
                        value: true,
                        title: '7 jours',
                        price: FORMULAS.PRO_SEMAINE.price,
                        detail: 'Sept jours de suite. 15 000 F d’économie.',
                      },
                    ].map((option) => (
                      <button
                        key={option.title}
                        type="button"
                        aria-pressed={week === option.value}
                        onClick={() => setWeek(option.value)}
                        className={`${CHOICE} ${week === option.value ? 'bg-[#FFD500]' : 'bg-white'}`}
                      >
                        <Radio on={week === option.value} />
                        <span className="flex-1 flex flex-col gap-0.5">
                          <span className="text-[17px] font-bold">{option.title}</span>
                          <span className="text-sm text-[#2B2B33]">{option.detail}</span>
                        </span>
                        <span className="text-[22px] whitespace-nowrap" style={ANTON}>
                          {formatFcfa(option.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { offset: 1, label: 'Demain' },
                    ...(saturdayOffset > 1 && saturdayOffset <= CALENDAR_START_DAYS
                      ? [{ offset: saturdayOffset, label: saturdayOffset < 7 ? 'Ce samedi' : 'Samedi prochain' }]
                      : []),
                  ].map((shortcut) => (
                    <button
                      key={shortcut.label}
                      type="button"
                      aria-pressed={dayOffset === shortcut.offset}
                      onClick={() => {
                        setDayOffset(shortcut.offset)
                        setError(null)
                      }}
                      className={`min-h-[48px] text-[15px] font-bold border-2 border-[#101014] rounded-full ${
                        dayOffset === shortcut.offset ? 'bg-[#FFD500]' : 'bg-white'
                      }`}
                    >
                      {shortcut.label}
                    </button>
                  ))}
                </div>

                <div className="bg-white rounded-2xl p-4 flex flex-col gap-2.5">
                  <div className="text-base font-bold">
                    {kind === 'PRO' && week ? 'Ou touchez le premier jour' : 'Ou touchez le jour souhaité'}
                  </div>
                  {calendarMonths(todayDate, range).map((month) => (
                    <div key={month.title} className="flex flex-col gap-1.5">
                      <div className="text-center text-[16px] font-bold bg-[#F4F3EE] rounded-lg py-1.5">{month.title}</div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {WEEK_HEADER.map((day) => (
                          <div key={day} aria-hidden="true" className="text-center text-xs font-bold text-[#3A3A44]">
                            {day}
                          </div>
                        ))}
                        {Array.from({ length: month.lead }, (_, i) => (
                          <div key={`vide-${i}`} aria-hidden="true" />
                        ))}
                        {month.offsets.map((offset) => {
                          const d = addDays(todayDate, offset)
                          const on = offset === dayOffset
                          const inRange = dayOffset !== null && offset > dayOffset && offset < dayOffset + current.days
                          const selectable = offset >= 1 && offset <= selectableDays
                          return (
                            <button
                              key={offset}
                              type="button"
                              disabled={!selectable}
                              aria-pressed={on}
                              aria-label={`${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${monthLong(d)}`}
                              onClick={() => {
                                setDayOffset(offset)
                                setError(null)
                              }}
                              className={`min-h-[50px] rounded-[10px] flex items-center justify-center border-2 text-[17px] font-bold ${
                                on
                                  ? 'bg-[#101014] text-[#FFD500] border-[#101014]'
                                  : inRange
                                    ? 'bg-[#FFD500] border-[#101014]'
                                    : selectable
                                      ? 'bg-white border-[#101014]'
                                      : 'bg-[#F4F3EE] border-transparent text-[#9A9AA2]'
                              }`}
                            >
                              {d.getUTCDate()}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                  {startDate ? (
                    <p aria-live="polite" className="m-0 text-[15px] text-center">
                      Date choisie : <strong className="font-bold">{describePeriodLong(formula, startDate, slot)}</strong>
                    </p>
                  ) : null}
                  {selectableDays < MAX_DAYS_AHEAD ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShownDays(Math.min(MAX_DAYS_AHEAD, selectableDays + 21))
                        track('calendar_more')
                      }}
                      className="min-h-[48px] rounded-full border-2 border-[#101014] bg-white text-[15px] font-bold"
                    >
                      Voir les semaines suivantes
                    </button>
                  ) : (
                    <p className="m-0 text-sm text-[#3A3A44] text-center">
                      Réservation possible jusqu’à {MAX_DAYS_AHEAD} jours à l’avance.
                    </p>
                  )}
                </div>

                <div className="bg-white rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-[#3A3A44]">Prix</span>
                    <span className="text-[15px]">{period || 'Choisissez une date'}</span>
                  </div>
                  <span className="text-[30px] whitespace-nowrap" style={ANTON}>
                    {formatFcfa(price)}
                  </span>
                </div>
              </>
            ) : null}

            {/* ---------------------------------------------------------- Étape 3 */}
            {step === 3 ? (
              <>
                <h1 className="m-0 text-[30px] leading-[1.1] uppercase" style={ANTON}>
                  Votre numéro WhatsApp
                </h1>
                <p className="m-0 text-base leading-[1.45] text-[#2B2B33]">
                  Nous vous y envoyons la confirmation, puis la photo de votre message à l’écran.
                </p>

                <div className="flex flex-col gap-2">
                  <label htmlFor="wa" className="text-base font-bold">
                    Numéro WhatsApp
                  </label>
                  <div className="flex items-stretch gap-2">
                    <span className="shrink-0 px-3 flex items-center text-[18px] font-bold bg-[#E7E6E0] border-2 border-[#101014] rounded-[10px]">
                      +223
                    </span>
                    <input
                      id="wa"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={whatsapp}
                      onChange={(e) => {
                        setWhatsapp(e.target.value)
                        setError(null)
                      }}
                      placeholder="XX XX XX XX"
                      className={INPUT}
                    />
                  </div>
                  <div className="text-sm text-[#3A3A44]">Aucun compte à créer.</div>
                </div>

                {askInvoice ? (
                  <div className="bg-white rounded-2xl p-4 flex flex-col gap-3">
                    <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={wantInvoice}
                        onChange={(e) => {
                          setWantInvoice(e.target.checked)
                          setError(null)
                        }}
                        className="w-6 h-6 accent-[#101014]"
                      />
                      <span className="text-base font-bold">J’ai besoin d’une facture</span>
                    </label>
                    {wantInvoice ? (
                      <>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="facture-nom" className="text-base font-bold">
                            Nom de l’entreprise
                          </label>
                          <input
                            id="facture-nom"
                            type="text"
                            maxLength={INVOICE_COMPANY_MAX}
                            autoComplete="organization"
                            value={invoiceCompany}
                            onChange={(e) => {
                              setInvoiceCompany(e.target.value)
                              setError(null)
                            }}
                            className={INPUT}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="facture-nif" className="text-base font-bold">
                            NIF (facultatif)
                          </label>
                          <input
                            id="facture-nif"
                            type="text"
                            maxLength={INVOICE_NIF_MAX}
                            value={invoiceNif}
                            onChange={(e) => setInvoiceNif(e.target.value)}
                            className={INPUT}
                          />
                        </div>
                        <div className="text-sm text-[#3A3A44]">La facture sera disponible dès que le paiement est confirmé.</div>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}

            {/* ---------------------------------------------------------- Étape 4 */}
            {step === 4 ? (
              <>
                <h1 className="m-0 text-[30px] leading-[1.1] uppercase" style={ANTON}>
                  Vérifiez et payez
                </h1>

                <div className="lg:hidden">
                  <ScreenPreview
                    text={previewText}
                    imageUrl={previewImage}
                    placeholder="Ajoutez votre message à l’étape 1"
                    caption={`Sur l’écran : ${screen.name}`}
                  />
                </div>

                <div className="bg-white rounded-2xl p-4 flex flex-col gap-2 text-[15px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-[#3A3A44]">Formule</span>
                    <span className="font-bold text-right">{current.shortTitle}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#3A3A44]">Diffusion</span>
                    <span className="font-bold text-right">{period}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#3A3A44]">Photo envoyée au</span>
                    <span className="font-bold text-right">+223 {(normalizeMaliPhone(whatsapp) ?? whatsapp).replace(/(\d{2})(?=\d)/g, '$1 ')}</span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 border-t-2 border-[#101014] pt-2.5">
                    <span className="font-bold">À payer</span>
                    <span className="text-3xl" style={ANTON}>
                      {formatFcfa(price)}
                    </span>
                  </div>
                </div>

                {logaOffered ? (
                  <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
                    <legend className="p-0 mb-2 text-base font-bold">Comment voulez-vous payer ?</legend>
                    {(
                      [
                        ['ORANGE', 'Orange Money', 'Avec un code obtenu sur votre téléphone.'],
                        ['LOGA', 'Banque ou autre portefeuille', 'Paiement instantané avec votre alias de paiement (PI-SPI).'],
                      ] as const
                    ).map(([id, label, hint]) => (
                      <label
                        key={id}
                        className={`min-h-[56px] rounded-xl border-2 px-4 py-2.5 flex items-center gap-3 cursor-pointer ${
                          provider === id ? 'border-[#101014] bg-[#FFD500]' : 'border-[#C9C8C2] bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="provider"
                          className="w-5 h-5 accent-[#101014]"
                          checked={provider === id}
                          onChange={() => setProvider(id)}
                        />
                        <span className="flex flex-col">
                          <span className="font-bold">{label}</span>
                          <span className="text-sm leading-[1.35]">{hint}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}

                {payWithLoga ? (
                  <div className="bg-white border-2 border-[#101014] rounded-xl p-4 flex flex-col gap-2 text-[15px] leading-[1.45]">
                    <strong className="text-base font-bold">Comment ça se passe ?</strong>
                    <div>
                      <span className="lg:hidden">Touchez</span>
                      <span className="hidden lg:inline">Cliquez sur</span> le bouton ci-dessous. Vous payez ensuite sur
                      la page sécurisée de notre partenaire Loga, avec votre alias de paiement, puis vous validez dans
                      l’application de votre banque ou de votre portefeuille.
                    </div>
                    <div>Vous recevez aussi le lien de paiement par SMS. Il est valable quelques minutes.</div>
                  </div>
                ) : (
                <div className="bg-white border-2 border-[#101014] rounded-xl p-4 flex flex-col gap-4 text-[15px] leading-[1.45]">
                  <strong className="text-base font-bold">Comment payer avec Orange Money ?</strong>

                  <div className="flex flex-col gap-2">
                    <div className="font-bold">1. Obtenez votre code de paiement</div>
                    <div>
                      Composez <strong className="font-bold">#144#77#</strong> sur votre téléphone. Orange vous donne un
                      code à 6 chiffres, valable 2 minutes.
                    </div>
                    <a
                      href="tel:%23144%2377%23"
                      onClick={() => track('ussd_dial')}
                      className="lg:hidden min-h-[50px] rounded-full border-2 border-[#101014] text-[#101014] font-bold flex items-center justify-center text-center px-3"
                    >
                      Composer #144#77# maintenant
                    </a>
                  </div>

                  <div className="flex flex-col gap-1 border-t border-[#C9C8C2] pt-3.5">
                    <div className="font-bold">2. Revenez ici et payez</div>
                    <div>
                      <span className="lg:hidden">Touchez</span>
                      <span className="hidden lg:inline">Cliquez sur</span> le bouton ci-dessous, puis entrez votre numéro
                      et ce code sur la page Orange Money.
                    </div>
                  </div>
                </div>
                )}
              </>
            ) : null}

            {/* --------------------------------------------- Erreur et bouton d'action */}
            <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label htmlFor="website">Ne pas remplir</label>
              <input
                id="website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {error ? (
              <p role="alert" className="m-0 text-base font-bold text-[#B00020]">
                {error}
              </p>
            ) : null}

            {step < 4 ? (
              <button type="button" className={PRIMARY} style={ANTON} onClick={next}>
                Continuer
              </button>
            ) : (
              <>
                <button type="button" className={PRIMARY} style={ANTON} disabled={submitting} onClick={pay}>
                  {submitting ? (payWithLoga ? 'Préparation du paiement…' : 'Connexion à Orange Money…') : `Payer ${formatFcfa(price)}`}
                </button>
                <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
                  Votre contenu est vérifié avant diffusion. En payant, vous acceptez nos{' '}
                  <a href="/conditions" className="font-bold underline">
                    conditions de diffusion
                  </a>
                  .
                </p>
              </>
            )}
          </div>

          {/* Grand écran : l'aperçu et le récapitulatif restent visibles à droite. */}
          <aside className="hidden lg:flex flex-col gap-4 sticky top-6 pt-10 pb-12">
            <div className="text-base font-bold">Aperçu sur l’écran</div>
            <ScreenPreview
              text={previewText}
              imageUrl={previewImage}
              placeholder={mode === 'TEXT' ? 'Votre message apparaîtra ici' : 'Votre image apparaîtra ici'}
              caption={`Écran : ${screen.name}`}
            />
            {kind && step < 4 ? (
              <div className="bg-white rounded-2xl p-4 flex flex-col gap-2 text-[15px]">
                <div className="flex justify-between gap-3">
                  <span className="text-[#3A3A44]">Formule</span>
                  <span className="font-bold text-right">{current.shortTitle}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#3A3A44]">Diffusion</span>
                  <span className="font-bold text-right">{period || 'Date à choisir'}</span>
                </div>
                <div className="flex justify-between items-baseline gap-3 border-t-2 border-[#101014] pt-2.5">
                  <span className="font-bold">Prix</span>
                  <span className="text-3xl" style={ANTON}>
                    {formatFcfa(price)}
                  </span>
                </div>
              </div>
            ) : null}
          </aside>
          </div>
        </>
      )}

      <footer className="mt-auto px-5 pb-6 pt-2 flex flex-col gap-1.5 text-sm leading-[1.45] text-[#3A3A44] lg:w-full lg:max-w-[1120px] lg:mx-auto lg:px-8">
        <div>
          Besoin d’aide ?{' '}
          <a href={waLink} target="_blank" rel="noopener noreferrer" className="font-bold underline">
            WhatsApp {supportLabel}
          </a>
        </div>
        <div>
          Suguly, un service de Nivel SARL ·{' '}
          <a href="/conditions" className="underline">
            Conditions
          </a>
        </div>
      </footer>
    </div>
  )
}
