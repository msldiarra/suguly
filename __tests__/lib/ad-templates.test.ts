import { describe, expect, it } from 'vitest'
import { EMPTY_AD_FIELDS, adFieldsError, adFooter, adSummary, getAdTemplate, isAdTemplateId } from '@/lib/ad-templates'

const filled = { shop: 'Boutique Exemple', offer: 'Bazins et wax', badge: '', place: 'Allée 3', phone: '70 00 00 00' }

describe('modèles de publicité', () => {
  it('reconnaît les modèles et retombe sur le premier', () => {
    expect(isAdTemplateId('promo')).toBe(true)
    expect(isAdTemplateId('inconnu')).toBe(false)
    expect(getAdTemplate('inconnu').id).toBe('arrivage')
  })

  it('signale le premier champ manquant', () => {
    expect(adFieldsError('arrivage', EMPTY_AD_FIELDS)).toMatch(/boutique/)
    expect(adFieldsError('arrivage', { ...filled, place: ' ' })).toMatch(/trouver/)
    expect(adFieldsError('arrivage', filled)).toBeNull()
  })

  it('exige la remise pour une promotion seulement', () => {
    expect(adFieldsError('promo', filled)).toMatch(/remise/)
    expect(adFieldsError('promo', { ...filled, badge: '-20 %' })).toBeNull()
  })

  it('compose la ligne du bas et le résumé', () => {
    expect(adFooter(filled)).toBe('Allée 3 · 70 00 00 00')
    expect(adFooter({ ...filled, phone: '' })).toBe('Allée 3')
    expect(adSummary('promo', { ...filled, badge: '-20 %' }, 120)).toBe(
      'Promotion · Boutique Exemple · -20 % · Bazins et wax · Allée 3 · 70 00 00 00'
    )
    expect(adSummary('arrivage', filled, 20)).toHaveLength(20)
  })
})
