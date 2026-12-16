// Règles métier de la réservation d'écran LED.
// Module pur (aucun accès base ni réseau) : utilisable côté client et côté serveur.

export type FormulaId = 'PERSO' | 'PRO_JOUR' | 'PRO_SEMAINE'

export interface Formula {
  id: FormulaId
  title: string
  shortTitle: string
  price: number
  days: number
  lines: [string, string]
}

export const FORMULAS: Record<FormulaId, Formula> = {
  PERSO: {
    id: 'PERSO',
    title: 'Message personnel',
    shortTitle: 'Message personnel',
    price: 5000,
    days: 1,
    lines: ['Anniversaire, mariage, félicitations.', 'Un matin, un après-midi ou une soirée, au choix. Sans contenu commercial.'],
  },
  PRO_JOUR: {
    id: 'PRO_JOUR',
    title: 'Publicité pro · 1 jour',
    shortTitle: 'Publicité pro, 1 jour',
    price: 15000,
    days: 1,
    lines: ['Pour les commerces, entreprises et événements.', 'Une journée complète.'],
  },
  PRO_SEMAINE: {
    id: 'PRO_SEMAINE',
    title: 'Publicité pro · 7 jours',
    shortTitle: 'Publicité pro, 7 jours',
    price: 90000,
    days: 7,
    lines: ['Sept jours consécutifs.', '15 000 F d’économie sur le tarif journalier.'],
  },
}

export const FORMULA_ORDER: FormulaId[] = ['PERSO', 'PRO_JOUR', 'PRO_SEMAINE']

// Résolution réelle de l'écran LED (pixels).
export const SCREEN_WIDTH = 576
export const SCREEN_HEIGHT = 320

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png']
export const MAX_TEXT_LENGTH = 120
export const MAX_DAYS_AHEAD = 60

export function isFormulaId(value: unknown): value is FormulaId {
  return typeof value === 'string' && value in FORMULAS
}

/** Lit une date AAAA-MM-JJ et la renvoie à minuit UTC (Bamako est en UTC+0). */
export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return date
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

/** Aujourd'hui à minuit UTC. */
export function todayUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

/** Période de diffusion (premier et dernier jour inclus). */
export function bookingPeriod(formula: FormulaId, start: Date): { start: Date; end: Date } {
  return { start, end: addDays(start, FORMULAS[formula].days - 1) }
}

/** Renvoie un message d'erreur si la date de début n'est pas réservable, sinon null. */
export function validateStartDate(start: Date, today: Date): string | null {
  if (start.getTime() <= today.getTime()) return 'Choisissez une date à partir de demain.'
  if (start.getTime() > addDays(today, MAX_DAYS_AHEAD).getTime()) {
    return `Les réservations sont ouvertes sur ${MAX_DAYS_AHEAD} jours.`
  }
  return null
}

/** Numéro mobile malien sur 8 chiffres ; accepte +223, 223, 00223, espaces et points. */
export function normalizeMaliPhone(input: unknown): string | null {
  if (typeof input !== 'string') return null
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('00223')) digits = digits.slice(5)
  else if (digits.length === 11 && digits.startsWith('223')) digits = digits.slice(3)
  return /^[2-9]\d{7}$/.test(digits) ? digits : null
}

export function formatFcfa(amount: number): string {
  return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F'
}

export function formatDateFr(date: Date): string {
  const d = String(date.getUTCDate()).padStart(2, '0')
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${d}/${m}/${date.getUTCFullYear()}`
}

/**
 * Créneaux d'un message personnel : trois moments de la journée au même prix,
 * ou la journée entière, plus chère mais sous le tarif d'une publicité.
 */
export const SLOTS = {
  MATIN: { id: 'MATIN', label: 'Le matin', hours: '7 h–12 h', from: '7 h', to: '12 h', price: 5000 },
  APRES_MIDI: { id: 'APRES_MIDI', label: 'L’après-midi', hours: '12 h–18 h', from: '12 h', to: '18 h', price: 5000 },
  SOIR: { id: 'SOIR', label: 'Le soir', hours: '18 h–22 h', from: '18 h', to: '22 h', price: 5000 },
  JOURNEE: { id: 'JOURNEE', label: 'Toute la journée', hours: '7 h–22 h', from: '7 h', to: '22 h', price: 10000 },
} as const

/** Heures d'allumage de l'écran, pour les publicités qui passent toute la journée. */
export const SCREEN_HOURS = { from: '7 h', to: '22 h' }

export type SlotId = keyof typeof SLOTS
export const SLOT_IDS = Object.keys(SLOTS) as SlotId[]
/** Créneau des réservations faites avant le choix du moment, et choix proposé par défaut. */
export const DEFAULT_SLOT: SlotId = 'SOIR'

export function isSlotId(value: unknown): value is SlotId {
  return typeof value === 'string' && value in SLOTS
}

function slotOf(slot: string | null | undefined) {
  return SLOTS[isSlotId(slot) ? slot : DEFAULT_SLOT]
}

/** Prix d'une réservation : celui du créneau pour un message personnel, celui de la formule sinon. */
export function priceOf(formula: FormulaId, slot?: string | null): number {
  return formula === 'PERSO' ? slotOf(slot).price : FORMULAS[formula].price
}

/** Heures de diffusion de chaque jour réservé. */
export function broadcastHours(formula: FormulaId, slot?: string | null): { from: string; to: string } {
  return formula === 'PERSO' ? { from: slotOf(slot).from, to: slotOf(slot).to } : SCREEN_HOURS
}

export function describePeriod(formula: FormulaId, start: Date, slot?: string | null): string {
  const { end } = bookingPeriod(formula, start)
  if (formula === 'PRO_SEMAINE') return `Du ${formatDateFr(start)} au ${formatDateFr(end)}`
  if (formula === 'PERSO') return `Le ${formatDateFr(start)}, ${slotOf(slot).hours}`
  return `Le ${formatDateFr(start)}`
}

/** Nombre de jours proposés comme date de début dans le calendrier. */
export const CALENDAR_START_DAYS = 21

/** Rang du jour dans une semaine qui commence le lundi (lundi = 0, dimanche = 6). */
export function mondayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7
}

/**
 * Bornes du calendrier, en nombre de jours depuis aujourd'hui (0 = aujourd'hui).
 * Il commence un lundi et finit un dimanche, comme un calendrier mural, et s'allonge
 * pour montrer toute la période réservée. Les jours d'indice inférieur à 1 sont
 * affichés mais non réservables.
 */
export function calendarRange(
  today: Date,
  formula: FormulaId,
  dayOffset: number | null,
  /** Nombre de jours réservables affichés ; le visiteur peut en demander plus, jusqu'à MAX_DAYS_AHEAD. */
  selectableDays: number = CALENDAR_START_DAYS
): { start: number; end: number } {
  const start = 1 - mondayIndex(addDays(today, 1))
  const lastDay = Math.max(selectableDays, (dayOffset ?? 1) + FORMULAS[formula].days - 1)
  const end = lastDay + (6 - mondayIndex(addDays(today, lastDay)))
  return { start, end }
}

/** Nombre de jours d'ici le prochain samedi (7 si aujourd'hui est samedi). */
export function nextSaturdayOffset(today: Date): number {
  return (6 - today.getUTCDay() + 7) % 7 || 7
}

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

export function monthLong(date: Date): string {
  return MONTHS_LONG[date.getUTCMonth()]
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

export function monthShort(date: Date): string {
  return MONTHS_SHORT[date.getUTCMonth()]
}

const WEEKDAYS_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

/** Date en toutes lettres, par exemple « mardi 19 janvier 2027 ». */
export function formatDateLong(date: Date): string {
  const day = date.getUTCDate()
  return `${WEEKDAYS_LONG[date.getUTCDay()]} ${day === 1 ? '1er' : day} ${monthLong(date)} ${date.getUTCFullYear()}`
}

/** Période réservée en toutes lettres, pour que le mois choisi ne fasse aucun doute. */
export function describePeriodLong(formula: FormulaId, start: Date, slot?: string | null): string {
  const { end } = bookingPeriod(formula, start)
  if (formula === 'PRO_SEMAINE') return `du ${formatDateLong(start)} au ${formatDateLong(end)}`
  if (formula === 'PERSO') {
    const chosen = slotOf(slot)
    return `${formatDateLong(start)}, ${chosen.label.toLowerCase()} (${chosen.hours})`
  }
  return formatDateLong(start)
}

export interface CalendarMonth {
  /** Par exemple « Janvier 2027 ». */
  title: string
  /** Cases vides avant le premier jour affiché, pour l'aligner sous son jour de semaine. */
  lead: number
  /** Jours affichés, en nombre de jours depuis aujourd'hui. */
  offsets: number[]
}

/** Découpe la plage du calendrier mois par mois : chaque mois a son titre et sa propre grille. */
export function calendarMonths(today: Date, range: { start: number; end: number }): CalendarMonth[] {
  const months: CalendarMonth[] = []
  for (let offset = range.start; offset <= range.end; offset += 1) {
    const date = addDays(today, offset)
    const name = monthLong(date)
    const title = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${date.getUTCFullYear()}`
    const last = months[months.length - 1]
    if (last && last.title === title) last.offsets.push(offset)
    else months.push({ title, lead: mondayIndex(date), offsets: [offset] })
  }
  return months
}
