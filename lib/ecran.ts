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
    shortTitle: 'Message personnel, une soirée',
    price: 5000,
    days: 1,
    lines: ['Anniversaire, mariage, félicitations.', 'Une soirée, de 18 h à 22 h. Sans contenu commercial.'],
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

export function describePeriod(formula: FormulaId, start: Date): string {
  const { end } = bookingPeriod(formula, start)
  if (formula === 'PRO_SEMAINE') return `Du ${formatDateFr(start)} au ${formatDateFr(end)}`
  if (formula === 'PERSO') return `Le ${formatDateFr(start)}, 18 h–22 h`
  return `Le ${formatDateFr(start)}`
}

/** Nombre de jours proposés comme date de début dans le calendrier. */
export const CALENDAR_START_DAYS = 21

/**
 * Nombre de cases à afficher dans le calendrier (multiple de 7) pour que toute la
 * période réservée soit visible, y compris quand elle dépasse les jours proposés.
 */
export function calendarLength(formula: FormulaId, dayOffset: number): number {
  const lastDay = dayOffset + FORMULAS[formula].days - 1
  return Math.ceil(Math.max(CALENDAR_START_DAYS, lastDay) / 7) * 7
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

export function monthShort(date: Date): string {
  return MONTHS_SHORT[date.getUTCMonth()]
}
