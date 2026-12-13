import { describe, expect, it } from 'vitest'
import { MESSAGE_STYLES, getMessageStyle, wrapLines } from '@/lib/message-styles'

// Mesure simplifiée : 10 unités par caractère.
const measure = (value: string) => value.length * 10

describe('modèles de message', () => {
  it('propose quatre modèles et retombe sur le premier si l’identifiant est inconnu', () => {
    expect(MESSAGE_STYLES).toHaveLength(4)
    expect(getMessageStyle('mariage').id).toBe('mariage')
    expect(getMessageStyle('inconnu').id).toBe(MESSAGE_STYLES[0].id)
    expect(getMessageStyle(null).id).toBe(MESSAGE_STYLES[0].id)
  })
})

describe('wrapLines', () => {
  it('garde une ligne quand tout tient', () => {
    expect(wrapLines('Joyeux anniversaire', 300, measure)).toEqual(['Joyeux anniversaire'])
  })

  it('passe à la ligne entre les mots', () => {
    expect(wrapLines('Joyeux anniversaire Awa', 150, measure)).toEqual(['Joyeux', 'anniversaire', 'Awa'])
  })

  it('respecte les retours à la ligne saisis', () => {
    expect(wrapLines('Bravo\nMoussa et Fatou', 300, measure)).toEqual(['Bravo', 'Moussa et Fatou'])
  })

  it('signale un mot trop large pour que la taille soit réduite', () => {
    expect(wrapLines('Félicitations', 100, measure)).toBeNull()
  })

  it('ne laisse jamais un point d’exclamation seul sur une ligne', () => {
    // « Awa ! » ne tient pas à la suite de « anniversaire » : les deux passent ensemble à la ligne.
    expect(wrapLines('Joyeux anniversaire Awa !', 160, measure)).toEqual(['Joyeux', 'anniversaire', 'Awa !'])
    expect(wrapLines('Prêts ?', 60, measure)).toBeNull()
  })

  it('renvoie une liste vide pour un texte vide', () => {
    expect(wrapLines('   ', 100, measure)).toEqual([])
  })
})
