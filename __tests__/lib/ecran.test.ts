import { describe, expect, it } from 'vitest'
import {
  FORMULAS,
  CALENDAR_START_DAYS,
  addDays,
  bookingPeriod,
  calendarRange,
  mondayIndex,
  nextSaturdayOffset,
  describePeriod,
  formatFcfa,
  isFormulaId,
  normalizeMaliPhone,
  parseIsoDate,
  toIsoDate,
  todayUtc,
  validateStartDate,
} from '@/lib/ecran'

describe('formules', () => {
  it('garde les tarifs de lancement', () => {
    expect(FORMULAS.PERSO.price).toBe(5000)
    expect(FORMULAS.PRO_JOUR.price).toBe(15000)
    expect(FORMULAS.PRO_SEMAINE.price).toBe(90000)
  })

  it('reconnaît les identifiants de formule', () => {
    expect(isFormulaId('PRO_JOUR')).toBe(true)
    expect(isFormulaId('GRATUIT')).toBe(false)
    expect(isFormulaId(undefined)).toBe(false)
  })
})

describe('dates', () => {
  it('lit une date ISO et rejette les dates impossibles', () => {
    expect(toIsoDate(parseIsoDate('2026-12-20')!)).toBe('2026-12-20')
    expect(parseIsoDate('2026-02-30')).toBeNull()
    expect(parseIsoDate('20/12/2026')).toBeNull()
    expect(parseIsoDate(null)).toBeNull()
  })

  it('calcule la période : 1 jour ou 7 jours consécutifs', () => {
    const start = parseIsoDate('2026-12-28')!
    expect(toIsoDate(bookingPeriod('PRO_JOUR', start).end)).toBe('2026-12-28')
    expect(toIsoDate(bookingPeriod('PRO_SEMAINE', start).end)).toBe('2027-01-03')
  })

  it('refuse aujourd’hui, le passé et les dates trop lointaines', () => {
    const today = todayUtc(new Date('2026-12-12T19:00:00Z'))
    expect(validateStartDate(today, today)).not.toBeNull()
    expect(validateStartDate(addDays(today, -1), today)).not.toBeNull()
    expect(validateStartDate(addDays(today, 1), today)).toBeNull()
    expect(validateStartDate(addDays(today, 60), today)).toBeNull()
    expect(validateStartDate(addDays(today, 61), today)).not.toBeNull()
  })

  it('décrit la période en français', () => {
    const start = parseIsoDate('2026-12-28')!
    expect(describePeriod('PRO_JOUR', start)).toBe('Le 28/12/2026')
    expect(describePeriod('PERSO', start)).toBe('Le 28/12/2026, 18 h–22 h')
    expect(describePeriod('PRO_SEMAINE', start)).toBe('Du 28/12/2026 au 03/01/2027')
  })
})

describe('numéros maliens', () => {
  it('normalise les formats courants', () => {
    expect(normalizeMaliPhone('61 11 52 95')).toBe('61115295')
    expect(normalizeMaliPhone('+223 61 11 52 95')).toBe('61115295')
    expect(normalizeMaliPhone('0022361115295')).toBe('61115295')
    expect(normalizeMaliPhone('22361115295')).toBe('61115295')
  })

  it('rejette les numéros invalides', () => {
    expect(normalizeMaliPhone('6111529')).toBeNull()
    expect(normalizeMaliPhone('611152955')).toBeNull()
    expect(normalizeMaliPhone('01115295')).toBeNull()
    expect(normalizeMaliPhone('')).toBeNull()
    expect(normalizeMaliPhone(undefined)).toBeNull()
  })
})

describe('formatFcfa', () => {
  it('sépare les milliers', () => {
    expect(formatFcfa(5000)).toBe('5 000 F')
    expect(formatFcfa(90000)).toBe('90 000 F')
    expect(formatFcfa(100)).toBe('100 F')
  })
})

describe('calendrier', () => {
  // Samedi 12 décembre 2026 : demain est un dimanche.
  const saturday = parseIsoDate('2026-12-12')!
  // Dimanche 13 décembre 2026 : demain est un lundi.
  const sunday = parseIsoDate('2026-12-13')!

  it('commence un lundi et finit un dimanche', () => {
    const range = calendarRange(saturday, 'PRO_JOUR', null)
    expect(mondayIndex(addDays(saturday, range.start))).toBe(0)
    expect(mondayIndex(addDays(saturday, range.end))).toBe(6)
    // Demain (dimanche 13) est en fin de première semaine : la semaine démarre lundi 7.
    expect(toIsoDate(addDays(saturday, range.start))).toBe('2026-12-07')
  })

  it('démarre à demain quand demain est un lundi', () => {
    expect(calendarRange(sunday, 'PERSO', null).start).toBe(1)
  })

  it('couvre au moins les 21 jours réservables', () => {
    expect(calendarRange(saturday, 'PERSO', null).end).toBeGreaterThanOrEqual(CALENDAR_START_DAYS)
  })

  it('s’étend aux semaines suivantes quand le visiteur le demande', () => {
    const range = calendarRange(saturday, 'PERSO', null, 42)
    expect(range.end).toBeGreaterThanOrEqual(42)
    expect(mondayIndex(addDays(saturday, range.end))).toBe(6)
  })

  it('s’allonge pour montrer les 7 jours d’une semaine réservée', () => {
    const range = calendarRange(saturday, 'PRO_SEMAINE', 21)
    expect(range.end).toBeGreaterThanOrEqual(27)
    expect(mondayIndex(addDays(saturday, range.end))).toBe(6)
  })

  it('trouve le prochain samedi', () => {
    expect(nextSaturdayOffset(saturday)).toBe(7)
    expect(nextSaturdayOffset(sunday)).toBe(6)
    expect(nextSaturdayOffset(parseIsoDate('2026-12-18')!)).toBe(1)
  })
})
