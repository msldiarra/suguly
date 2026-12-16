import { describe, expect, it } from 'vitest'
import {
  FORMULAS,
  CALENDAR_START_DAYS,
  addDays,
  bookingPeriod,
  calendarMonths,
  calendarRange,
  describePeriodLong,
  priceOf,
  formatDateLong,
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

  it('découpe le calendrier mois par mois, chaque mois aligné sur son jour de semaine', () => {
    const wednesday = new Date(Date.UTC(2026, 11, 16))
    const months = calendarMonths(wednesday, calendarRange(wednesday, 'PERSO', null, 42))
    expect(months.map((m) => m.title)).toEqual(['Décembre 2026', 'Janvier 2027'])
    // Le lundi 14 décembre ouvre la première grille ; le 1er janvier 2027 est un vendredi.
    expect(months[0].lead).toBe(0)
    expect(months[1].lead).toBe(4)
    expect(toIsoDate(addDays(wednesday, months[1].offsets[0]))).toBe('2027-01-01')
    expect(months[0].offsets.length + months[1].offsets.length).toBe(49)
  })

  it('décrit le créneau d’un message personnel, le soir par défaut', () => {
    const day = new Date(Date.UTC(2027, 0, 19))
    expect(describePeriod('PERSO', day)).toBe('Le 19/01/2027, 18 h–22 h')
    expect(describePeriod('PERSO', day, null)).toBe('Le 19/01/2027, 18 h–22 h')
    expect(describePeriod('PERSO', day, 'MATIN')).toBe('Le 19/01/2027, 7 h–12 h')
    expect(describePeriod('PERSO', day, 'inconnu')).toBe('Le 19/01/2027, 18 h–22 h')
    expect(describePeriod('PRO_JOUR', day, 'MATIN')).toBe('Le 19/01/2027')
    expect(describePeriodLong('PERSO', day, 'APRES_MIDI')).toBe('mardi 19 janvier 2027, l’après-midi (12 h–18 h)')
  })

  it('fixe le prix selon le créneau pour un message personnel', () => {
    expect(priceOf('PERSO')).toBe(5000)
    expect(priceOf('PERSO', 'MATIN')).toBe(5000)
    expect(priceOf('PERSO', 'JOURNEE')).toBe(10000)
    expect(priceOf('PRO_JOUR', 'JOURNEE')).toBe(15000)
    expect(priceOf('PRO_SEMAINE')).toBe(90000)
    expect(describePeriod('PERSO', new Date(Date.UTC(2027, 0, 19)), 'JOURNEE')).toBe('Le 19/01/2027, 7 h–22 h')
  })

  it('écrit la date choisie en toutes lettres', () => {
    expect(formatDateLong(new Date(Date.UTC(2027, 0, 19)))).toBe('mardi 19 janvier 2027')
    expect(formatDateLong(new Date(Date.UTC(2027, 0, 1)))).toBe('vendredi 1er janvier 2027')
    expect(describePeriodLong('PRO_SEMAINE', new Date(Date.UTC(2026, 11, 28)))).toBe(
      'du lundi 28 décembre 2026 au dimanche 3 janvier 2027'
    )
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
