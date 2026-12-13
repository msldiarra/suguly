'use client'

// Dessine une publicité à partir d'un modèle, au format de l'écran.
// Comme pour les messages écrits, l'image sert d'aperçu et de fichier à diffuser.

import { adFooter, getAdTemplate, type AdFields } from './ad-templates'
import { RENDER_HEIGHT, RENDER_WIDTH } from './render-message'

const ANTON = "400 SIZEpx 'Anton', Impact, sans-serif"
const INTER = "700 SIZEpx 'Inter', system-ui, sans-serif"
const PAD_X = 48
const PAD_Y = 40
const PHOTO_W = 380
const PHOTO_H = 400
const WHITE = '#FFFFFF'
const DARK = '#101014'

/** Règle la police à la plus grande taille qui tient dans la largeur, et renvoie cette taille. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: string, maxWidth: number, start: number, min: number): number {
  let size = start
  for (; size > min; size -= 2) {
    ctx.font = font.replace('SIZE', String(size))
    if (ctx.measureText(text).width <= maxWidth) return size
  }
  ctx.font = font.replace('SIZE', String(min))
  return min
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function loadAdFonts(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve()
  return Promise.all([document.fonts.load("400 100px 'Anton'"), document.fonts.load("700 34px 'Inter'")]).catch(() => undefined)
}

/** Charge la photo du produit choisie par le commerçant. */
export function loadPhoto(file: File): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new window.Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    image.src = url
  })
}

export function drawAd(templateId: string, fields: AdFields, photo: HTMLImageElement | null): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = RENDER_WIDTH
  canvas.height = RENDER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const template = getAdTemplate(templateId)
  ctx.fillStyle = template.background
  ctx.fillRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT)

  // Photo du produit, recadrée pour remplir son cadre.
  const photoX = RENDER_WIDTH - PAD_X - PHOTO_W
  if (photo && photo.naturalWidth > 0) {
    const scale = Math.max(PHOTO_W / photo.naturalWidth, PHOTO_H / photo.naturalHeight)
    const sw = PHOTO_W / scale
    const sh = PHOTO_H / scale
    ctx.save()
    roundedRect(ctx, photoX, PAD_Y, PHOTO_W, PHOTO_H, 28)
    ctx.clip()
    ctx.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, photoX, PAD_Y, PHOTO_W, PHOTO_H)
    ctx.restore()
    ctx.strokeStyle = template.accent
    ctx.lineWidth = 8
    roundedRect(ctx, photoX + 4, PAD_Y + 4, PHOTO_W - 8, PHOTO_H - 8, 24)
    ctx.stroke()
  }

  // Sans photo, le texte occupe la largeur : on le grossit pour remplir l'écran.
  const k = photo ? 1 : 1.25
  const textWidth = photo ? photoX - PAD_X - 40 : RENDER_WIDTH - 2 * PAD_X
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  let y = PAD_Y + 10

  // Nom de la boutique.
  const shop = fields.shop.trim() || 'Votre boutique'
  const shopSize = fit(ctx, shop, ANTON, textWidth, Math.round(50 * k), 28)
  ctx.fillStyle = template.hasBadge ? WHITE : template.accent
  y += shopSize
  ctx.fillText(shop, PAD_X, y)
  y += 18

  // Titre du modèle.
  const first = template.headline[0].toUpperCase()
  const firstSize = fit(ctx, first, ANTON, textWidth, Math.round(112 * k), 60)
  ctx.fillStyle = template.hasBadge ? template.accent : WHITE
  y += firstSize * 0.92
  ctx.fillText(first, PAD_X, y)
  y += 16

  if (template.hasBadge) {
    // Remise ou prix, dans une étiquette.
    const badge = fields.badge.trim() || '-20 %'
    const badgeSize = fit(ctx, badge, ANTON, textWidth - 56, Math.round(104 * k), 56)
    const badgeWidth = ctx.measureText(badge).width + 56
    const badgeHeight = badgeSize * 1.18
    ctx.fillStyle = template.accent
    roundedRect(ctx, PAD_X, y, badgeWidth, badgeHeight, 20)
    ctx.fill()
    ctx.fillStyle = DARK
    ctx.fillText(badge, PAD_X + 28, y + badgeHeight / 2 + badgeSize * 0.37)
    y += badgeHeight + 14
  } else {
    const second = template.headline[1].toUpperCase()
    const secondSize = fit(ctx, second, ANTON, textWidth, Math.round(112 * k), 60)
    ctx.fillStyle = template.accent
    y += secondSize * 0.92
    ctx.fillText(second, PAD_X, y)
    y += 20
  }

  // Ce qui est annoncé.
  const offer = fields.offer.trim() || template.offerPlaceholder.replace(/^Ex\. : /, '')
  const offerSize = fit(ctx, offer, ANTON, textWidth, Math.round(52 * k), 30)
  ctx.fillStyle = WHITE
  y += offerSize
  ctx.fillText(offer, PAD_X, y)

  // Emplacement et téléphone, en bas, précédés d'un repère.
  const footer = adFooter(fields) || 'Où vous trouver'
  const footerY = RENDER_HEIGHT - PAD_Y - 6
  ctx.fillStyle = template.accent
  ctx.beginPath()
  ctx.arc(PAD_X + 16, footerY - 20, 16, Math.PI, 0)
  ctx.lineTo(PAD_X + 16, footerY + 8)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = template.background
  ctx.beginPath()
  ctx.arc(PAD_X + 16, footerY - 20, 6, 0, Math.PI * 2)
  ctx.fill()
  fit(ctx, footer, INTER, RENDER_WIDTH - 2 * PAD_X - 52, 34, 22)
  ctx.fillStyle = WHITE
  ctx.fillText(footer, PAD_X + 52, footerY)

  return canvas
}
