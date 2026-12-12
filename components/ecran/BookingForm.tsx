'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ALLOWED_IMAGE_TYPES,
  FORMULAS,
  FORMULA_ORDER,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
  CALENDAR_START_DAYS,
  addDays,
  calendarLength,
  describePeriod,
  formatFcfa,
  monthShort,
  normalizeMaliPhone,
  parseIsoDate,
  toIsoDate,
  type FormulaId,
} from '@/lib/ecran'
import { track } from '@/lib/track'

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
}

const ANTON = { fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400 } as const
const WEEKDAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const INPUT =
  'w-full min-h-[52px] px-3.5 py-3 text-[17px] text-[#101014] bg-white border-2 border-[#101014] rounded-[10px]'
const CARD = 'bg-white rounded-2xl p-[18px] flex flex-col gap-3'

function StepTitle({ step, children }: { step?: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      {step ? (
        <div
          aria-hidden="true"
          className="shrink-0 w-[34px] h-[34px] rounded-full bg-[#101014] text-[#FFD500] text-[19px] flex items-center justify-center"
          style={ANTON}
        >
          {step}
        </div>
      ) : null}
      <h2 className="m-0 text-2xl uppercase" style={ANTON}>
        {children}
      </h2>
    </div>
  )
}

export function BookingForm({ today, screen, cancelled, supportWhatsapp }: Props) {
  const [formula, setFormula] = useState<FormulaId>('PRO_JOUR')
  const [dayOffset, setDayOffset] = useState(1)
  const [mode, setMode] = useState<'IMAGE' | 'TEXT'>('IMAGE')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [sameNumber, setSameNumber] = useState(true)
  const [omPhone, setOmPhone] = useState('')
  const [website, setWebsite] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(
    cancelled ? 'Paiement annulé. Vous pouvez reprendre votre réservation.' : null
  )

  const todayDate = useMemo(() => parseIsoDate(today) ?? new Date(), [today])
  const startDate = addDays(todayDate, dayOffset)
  const current = FORMULAS[formula]
  const period = describePeriod(formula, startDate)
  const total = formatFcfa(current.price)
  const waLink = `https://wa.me/${supportWhatsapp}`

  useEffect(() => {
    if (cancelled) track('payment_cancelled')
  }, [cancelled])

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return

    if (mode === 'IMAGE' && !file) return setError('Ajoutez votre image, ou choisissez « Je n’ai pas de visuel ».')
    if (mode === 'TEXT' && !text.trim()) return setError('Écrivez votre message.')
    if (!normalizeMaliPhone(whatsapp)) return setError('Entrez un numéro WhatsApp valide (8 chiffres).')
    if (!sameNumber && !normalizeMaliPhone(omPhone)) {
      return setError('Entrez un numéro Orange Money valide (8 chiffres).')
    }

    const body = new FormData()
    body.set('formula', formula)
    body.set('date', toIsoDate(startDate))
    body.set('whatsapp', whatsapp)
    if (!sameNumber) body.set('omPhone', omPhone)
    if (mode === 'IMAGE' && file) body.set('image', file)
    if (mode === 'TEXT') body.set('text', text.trim())
    body.set('website', website)

    setSubmitting(true)
    setError(null)
    track('begin_checkout', { formula, value: current.price, currency: 'XOF', content: mode })
    try {
      const res = await fetch('/api/reservations', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.paymentUrl) {
        track('checkout_error', { formula, status: res.status })
        setError(data.error || 'Une erreur est survenue. Veuillez réessayer.')
        setSubmitting(false)
        return
      }
      track('payment_redirect', { formula, value: current.price, currency: 'XOF' })
      window.location.href = data.paymentUrl
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.')
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-[480px] mx-auto bg-[#F4F3EE] text-[#101014] flex flex-col font-medium">
      <header className="bg-[#101014] text-white px-5 pt-5 pb-6 flex flex-col gap-2.5">
        <div className="text-2xl text-[#FFD500]" style={ANTON}>
          suguly
        </div>
        <h1 className="m-0 text-[42px] leading-[1.08] uppercase" style={ANTON}>
          Votre message.
          <br />
          Sur écran géant.
        </h1>
        <p className="m-0 text-base leading-[1.45] text-[#D9D9DE]">
          À Bamako, dès 5 000 F. Réservez en 2 minutes, sans créer de compte.
        </p>
      </header>

      <form onSubmit={onSubmit} className="px-4 pt-4 pb-6 flex flex-col gap-4" noValidate>
        <section className="bg-white rounded-2xl overflow-hidden flex flex-col">
          {screen.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={screen.photoUrl} alt={`Écran : ${screen.name}`} className="w-full h-[190px] object-cover" />
          ) : null}
          <div className="px-[18px] pt-4 pb-[18px] flex flex-col gap-1.5">
            <div className="text-2xl uppercase" style={ANTON}>
              {screen.name}
            </div>
            {screen.landmark ? <div className="text-[15px] text-[#3A3A44]">{screen.landmark}</div> : null}
            {screen.hours ? <div className="text-[15px] text-[#3A3A44]">Diffusion : {screen.hours}</div> : null}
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

        <section className={CARD}>
          <StepTitle step={1}>Choisissez votre formule</StepTitle>
          {FORMULA_ORDER.map((id) => {
            const f = FORMULAS[id]
            const on = id === formula
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setFormula(id)
                  track('select_formula', { formula: id, value: f.price })
                }}
                className={`w-full text-left border-2 border-[#101014] rounded-xl p-3.5 flex items-start gap-3 ${
                  on ? 'bg-[#FFD500]' : 'bg-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`shrink-0 w-6 h-6 rounded-full border-2 border-[#101014] flex items-center justify-center ${
                    on ? 'bg-[#101014]' : 'bg-white'
                  }`}
                >
                  {on ? (
                    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                      <path
                        d="M3 8.5l3 3 7-7"
                        fill="none"
                        stroke="#FFD500"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : null}
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="flex justify-between items-baseline gap-2.5">
                    <span className="text-base font-bold">{f.title}</span>
                    <span className="text-[22px] whitespace-nowrap" style={ANTON}>
                      {formatFcfa(f.price)}
                    </span>
                  </span>
                  <span className="text-sm leading-[1.4] text-[#2B2B33]">{f.lines[0]}</span>
                  <span className="text-sm leading-[1.4] text-[#2B2B33]">{f.lines[1]}</span>
                </span>
              </button>
            )
          })}
          <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
            Votre message de 10 secondes repasse régulièrement pendant toute la période réservée.
          </p>
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] flex items-center text-sm font-bold underline"
          >
            Campagne plus longue ? Écrivez-nous sur WhatsApp
          </a>
        </section>

        <section className={CARD}>
          <StepTitle>Choisissez votre date</StepTitle>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: calendarLength(formula, dayOffset) }, (_, i) => i + 1).map((offset) => {
              const d = addDays(todayDate, offset)
              const on = offset === dayOffset
              const inRange = offset > dayOffset && offset < dayOffset + current.days
              // Au-delà des jours proposés, les cases ne servent qu'à montrer la fin de la période.
              const selectable = offset <= CALENDAR_START_DAYS
              const showMonth = offset === 1 || d.getUTCDate() === 1
              return (
                <button
                  key={offset}
                  type="button"
                  disabled={!selectable}
                  aria-pressed={on}
                  aria-label={`${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${monthShort(d)}`}
                  onClick={() => setDayOffset(offset)}
                  className={`min-h-[58px] py-1 border-2 rounded-[10px] flex flex-col items-center justify-center ${
                    on
                      ? 'bg-[#101014] text-[#FFD500] border-[#101014]'
                      : inRange
                        ? 'bg-[#FFD500] border-[#101014]'
                        : selectable
                          ? 'bg-white border-[#101014]'
                          : 'bg-[#F4F3EE] border-[#C9C8C2] text-[#6B6B73]'
                  }`}
                >
                  <span className="text-[11px] font-bold leading-tight">{WEEKDAYS[d.getUTCDay()]}</span>
                  <span className="text-[17px] font-bold leading-tight">{d.getUTCDate()}</span>
                  <span className="text-[10px] font-bold leading-tight min-h-[12px]">{showMonth ? monthShort(d) : ''}</span>
                </button>
              )
            })}
          </div>
          <div className="text-[15px] font-bold">Diffusion : {period.charAt(0).toLowerCase() + period.slice(1)}</div>
        </section>

        <section className={CARD}>
          <StepTitle step={2}>Votre message</StepTitle>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={mode === 'IMAGE'}
              onClick={() => setMode('IMAGE')}
              className={`min-h-[48px] text-[15px] font-bold border-2 border-[#101014] rounded-[10px] ${
                mode === 'IMAGE' ? 'bg-[#FFD500]' : 'bg-white'
              }`}
            >
              J’ai un visuel
            </button>
            <button
              type="button"
              aria-pressed={mode === 'TEXT'}
              onClick={() => setMode('TEXT')}
              className={`min-h-[48px] text-[15px] font-bold border-2 border-[#101014] rounded-[10px] ${
                mode === 'TEXT' ? 'bg-[#FFD500]' : 'bg-white'
              }`}
            >
              Je n’ai pas de visuel
            </button>
          </div>

          {mode === 'IMAGE' ? (
            <label className="relative cursor-pointer border-2 border-dashed border-[#101014] rounded-xl px-4 py-5 flex flex-col items-center gap-1.5 text-center">
              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={onFileChange}
                className="absolute opacity-0 w-px h-px"
              />
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="Aperçu de votre image" className="max-h-[180px] rounded-lg" />
              ) : (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-7 h-7">
                  <path
                    d="M12 16V5M7 10l5-5 5 5M5 19h14"
                    fill="none"
                    stroke="#101014"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <span className="text-base font-bold break-all">{file ? file.name : 'Ajoutez votre image'}</span>
              <span className="text-sm text-[#3A3A44]">
                {file ? 'Touchez pour remplacer l’image' : 'JPG ou PNG · 5 Mo maximum'}
              </span>
            </label>
          ) : (
            <div className="flex flex-col gap-2">
              <label htmlFor="texte" className="text-[15px] font-bold">
                Écrivez votre message, nous le mettons en forme
              </label>
              <textarea
                id="texte"
                rows={3}
                maxLength={MAX_TEXT_LENGTH}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  formula === 'PERSO'
                    ? 'Ex. : Joyeux anniversaire Awa !'
                    : 'Ex. : Découvrez notre nouveau restaurant à Bamako.'
                }
                className={INPUT}
              />
              <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
                Mise en forme simple incluse. Vous validez l’aperçu sur WhatsApp avant diffusion.
              </p>
            </div>
          )}
        </section>

        <section id="payer" className={`${CARD} gap-3.5`}>
          <StepTitle step={3}>Réservez et payez</StepTitle>

          <div className="flex flex-col gap-2">
            <label htmlFor="wa" className="text-[15px] font-bold">
              Votre numéro WhatsApp
            </label>
            <input
              id="wa"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="70 00 00 00"
              className={INPUT}
            />
            <p className="m-0 text-sm text-[#3A3A44]">Pour la confirmation et la photo de votre message à l’écran.</p>
          </div>

          <label className="flex items-center gap-3 min-h-[44px] text-[15px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={sameNumber}
              onChange={(e) => setSameNumber(e.target.checked)}
              className="w-[22px] h-[22px] accent-[#101014]"
            />
            Je paie avec ce même numéro Orange Money
          </label>

          {!sameNumber ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="om" className="text-[15px] font-bold">
                Numéro Orange Money
              </label>
              <input
                id="om"
                type="tel"
                inputMode="tel"
                value={omPhone}
                onChange={(e) => setOmPhone(e.target.value)}
                placeholder="70 00 00 00"
                className={INPUT}
              />
            </div>
          ) : null}

          <div className="bg-[#F4F3EE] rounded-xl p-3.5 flex flex-col gap-2 text-[15px]">
            <div className="flex justify-between gap-3">
              <span className="text-[#3A3A44]">Écran</span>
              <span className="font-bold text-right">{screen.name}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#3A3A44]">Formule</span>
              <span className="font-bold text-right">{current.shortTitle}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#3A3A44]">Diffusion</span>
              <span className="font-bold text-right">{period}</span>
            </div>
            <div className="flex justify-between items-baseline gap-3 border-t-2 border-[#101014] pt-2.5">
              <span className="font-bold">Total</span>
              <span className="text-3xl" style={ANTON}>
                {total}
              </span>
            </div>
          </div>

          <p className="m-0 text-sm leading-[1.45] text-[#2B2B33] border-2 border-[#101014] rounded-xl p-3">
            <strong>Avant de payer :</strong> composez <strong>#144#77#</strong> sur votre téléphone pour obtenir votre
            code de paiement Orange Money. Il est valable 2 minutes.
          </p>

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
            <p role="alert" className="m-0 text-[15px] font-bold text-[#B00020]">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[58px] rounded-xl bg-[#101014] text-[#FFD500] text-[22px] uppercase disabled:opacity-60"
            style={ANTON}
          >
            {submitting ? 'Connexion à Orange Money…' : 'Payer avec Orange Money'}
          </button>

          <ul className="m-0 pl-5 list-disc flex flex-col gap-1.5 text-sm leading-[1.45] text-[#2B2B33]">
            <li>Votre réservation est confirmée après paiement.</li>
            <li>Votre contenu est vérifié avant diffusion.</li>
            <li>Vous recevez une photo de votre message à l’écran le jour J.</li>
          </ul>
          <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
            En payant, vous acceptez nos{' '}
            <a href="/conditions" className="font-bold underline">
              conditions de diffusion
            </a>
            . Annulation, remboursement ou autre demande : écrivez à notre service client sur{' '}
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="font-bold underline">
              WhatsApp
            </a>
            .
          </p>
        </section>

        <footer className="px-1 flex flex-col gap-1.5 text-sm leading-[1.45] text-[#3A3A44]">
          <div className="text-xl text-[#101014]" style={ANTON}>
            suguly
          </div>
          <div>Un service de Nivel SARL</div>
          <div>
            <a href="/conditions" className="underline">
              Conditions de diffusion et de remboursement
            </a>
          </div>
          <div>
            Service client WhatsApp :{' '}
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="font-bold underline">
              +{supportWhatsapp.slice(0, 3)} {supportWhatsapp.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ')}
            </a>
          </div>
        </footer>
      </form>

      <div className="sticky bottom-0 bg-[#101014] text-white px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-[#D9D9DE]">Total</span>
          <span className="text-2xl" style={ANTON}>
            {total}
          </span>
        </div>
        <a
          href="#payer"
          className="min-h-[48px] px-[22px] rounded-[10px] bg-[#FFD500] text-[#101014] text-[19px] uppercase flex items-center"
          style={ANTON}
        >
          Réserver
        </a>
      </div>
    </div>
  )
}
