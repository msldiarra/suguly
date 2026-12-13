// Modèles de publicité prêts à remplir, pour les commerçants sans graphiste.
// Module pur : les textes et les limites servent au formulaire comme au dessin.

export type AdTemplateId = 'arrivage' | 'promo' | 'ouverture'

export interface AdTemplate {
  id: AdTemplateId
  label: string
  /** Texte de la vignette dans le sélecteur. */
  swatch: string
  background: string
  accent: string
  /** Les deux lignes du titre. Pour la promotion, la seconde est la remise saisie. */
  headline: [string, string]
  offerLabel: string
  offerPlaceholder: string
  /** Vrai quand le modèle demande une remise ou un prix, affiché dans une étiquette. */
  hasBadge: boolean
}

export const AD_TEMPLATES: AdTemplate[] = [
  {
    id: 'arrivage',
    label: 'Arrivage',
    swatch: 'Arrivage',
    background: '#0C1A3E',
    accent: '#FFD60A',
    headline: ['Nouvel', 'arrivage !'],
    offerLabel: 'Ce qui vient d’arriver',
    offerPlaceholder: 'Ex. : Bazins et wax',
    hasBadge: false,
  },
  {
    id: 'promo',
    label: 'Promotion',
    swatch: '-20 %',
    background: '#B3111F',
    accent: '#FFE14A',
    headline: ['Promotion', ''],
    offerLabel: 'Sur quels articles ?',
    offerPlaceholder: 'Ex. : Sur tous les téléphones',
    hasBadge: true,
  },
  {
    id: 'ouverture',
    label: 'Ouverture',
    swatch: 'Ouvert',
    background: '#0B5D3B',
    accent: '#FFE14A',
    headline: ['Nouvelle', 'boutique !'],
    offerLabel: 'Ce que vous vendez',
    offerPlaceholder: 'Ex. : Téléphones et accessoires',
    hasBadge: false,
  },
]

export const AD_SHOP_MAX = 24
export const AD_OFFER_MAX = 30
export const AD_BADGE_MAX = 10
export const AD_PLACE_MAX = 30
export const AD_PHONE_MAX = 14

export interface AdFields {
  shop: string
  offer: string
  badge: string
  place: string
  phone: string
}

export const EMPTY_AD_FIELDS: AdFields = { shop: '', offer: '', badge: '', place: '', phone: '' }

export function getAdTemplate(id: string | null | undefined): AdTemplate {
  return AD_TEMPLATES.find((template) => template.id === id) ?? AD_TEMPLATES[0]
}

export function isAdTemplateId(value: unknown): value is AdTemplateId {
  return typeof value === 'string' && AD_TEMPLATES.some((template) => template.id === value)
}

/** Premier champ obligatoire manquant, en clair, ou null si le modèle est complet. */
export function adFieldsError(templateId: string, fields: AdFields): string | null {
  const template = getAdTemplate(templateId)
  if (!fields.shop.trim()) return 'Écrivez le nom de votre boutique.'
  if (template.hasBadge && !fields.badge.trim()) return 'Écrivez votre remise ou votre prix.'
  if (!fields.offer.trim()) return `Remplissez « ${template.offerLabel} ».`
  if (!fields.place.trim()) return 'Indiquez où vous trouver.'
  return null
}

/** Ligne du bas : l'emplacement, suivi du téléphone s'il est donné. */
export function adFooter(fields: AdFields): string {
  return [fields.place.trim(), fields.phone.trim()].filter(Boolean).join(' · ')
}

/** Résumé en une ligne, enregistré avec la réservation pour la vérification du contenu. */
export function adSummary(templateId: string, fields: AdFields, maxLength: number): string {
  const template = getAdTemplate(templateId)
  const parts = [template.label, fields.shop.trim(), template.hasBadge ? fields.badge.trim() : '', fields.offer.trim(), adFooter(fields)]
  return parts.filter(Boolean).join(' · ').slice(0, maxLength)
}
