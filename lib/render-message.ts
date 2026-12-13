'use client'

// Dessine un message écrit dans le modèle choisi, au format de l'écran.
// Sert à la fois à l'aperçu et au fichier envoyé pour la diffusion.

import { SCREEN_HEIGHT, SCREEN_WIDTH } from './ecran'
import { getMessageStyle, wrapLines, type MessageStyle } from './message-styles'

// Deux fois la résolution de l'écran : mêmes proportions, réduction nette à la diffusion.
export const RENDER_WIDTH = SCREEN_WIDTH * 2
export const RENDER_HEIGHT = SCREEN_HEIGHT * 2

const FONT_FAMILIES: Record<MessageStyle['font'], string> = {
  anton: "400 SIZEpx 'Anton', Impact, sans-serif",
  playfair: "italic 700 SIZEpx 'Playfair Display', Georgia, serif",
}

function fontFor(style: MessageStyle, size: number): string {
  return FONT_FAMILIES[style.font].replace('SIZE', String(size))
}

// Générateur déterministe : les confettis sont toujours au même endroit.
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function drawDecoration(ctx: CanvasRenderingContext2D, style: MessageStyle) {
  const W = RENDER_WIDTH
  const H = RENDER_HEIGHT

  if (style.decoration === 'confetti') {
    const random = seeded(7)
    const colors = ['#FFD500', '#FF7AB6', '#5EE6FF', '#FFFFFF']
    for (let i = 0; i < 90; i++) {
      const x = random() * W
      const y = random() * H
      // On garde le centre dégagé pour le texte.
      const inCenter = x > W * 0.14 && x < W * 0.86 && y > H * 0.2 && y < H * 0.8
      const size = 8 + random() * 14
      const color = colors[Math.floor(random() * colors.length)]
      const angle = random() * Math.PI
      if (inCenter) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.fillStyle = color
      ctx.fillRect(-size / 2, -size / 4, size, size / 2)
      ctx.restore()
    }
  } else if (style.decoration === 'double-border') {
    ctx.strokeStyle = style.accent
    ctx.lineWidth = 6
    ctx.strokeRect(36, 36, W - 72, H - 72)
    ctx.lineWidth = 2
    ctx.strokeRect(52, 52, W - 104, H - 104)
  } else if (style.decoration === 'frame') {
    ctx.strokeStyle = style.accent
    ctx.lineWidth = 26
    ctx.strokeRect(13, 13, W - 26, H - 26)
  }
}

export async function loadMessageFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    await Promise.all([
      document.fonts.load("400 100px 'Anton'"),
      document.fonts.load("italic 700 100px 'Playfair Display'"),
    ])
  } catch {
    // Les polices de secours prendront le relais.
  }
}

/** Dessine le message et renvoie le canevas, ou null si le navigateur ne le permet pas. */
export function drawMessage(rawText: string, styleId: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = RENDER_WIDTH
  canvas.height = RENDER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const style = getMessageStyle(styleId)
  ctx.fillStyle = style.background
  ctx.fillRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT)
  drawDecoration(ctx, style)

  const text = (style.uppercase ? rawText.toUpperCase() : rawText).trim()
  if (!text) return canvas

  const maxWidth = RENDER_WIDTH - 2 * 130
  const maxHeight = RENDER_HEIGHT - 2 * 120
  const lineRatio = style.font === 'anton' ? 1.16 : 1.22

  let chosen: { size: number; lines: string[] } | null = null
  for (let size = 210; size >= 40; size -= 5) {
    ctx.font = fontFor(style, size)
    const lines = wrapLines(text, maxWidth, (value) => ctx.measureText(value).width)
    if (!lines || lines.length > 5) continue
    if (lines.length * size * lineRatio <= maxHeight) {
      chosen = { size, lines }
      break
    }
  }
  if (!chosen) {
    ctx.font = fontFor(style, 40)
    chosen = { size: 40, lines: wrapLines(text, maxWidth, (value) => ctx.measureText(value).width) ?? [text] }
  }

  ctx.font = fontFor(style, chosen.size)
  ctx.fillStyle = style.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lineHeight = chosen.size * lineRatio
  const firstY = RENDER_HEIGHT / 2 - ((chosen.lines.length - 1) * lineHeight) / 2
  chosen.lines.forEach((line, index) => {
    ctx.fillText(line, RENDER_WIDTH / 2, firstY + index * lineHeight)
  })

  return canvas
}

export function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ? new File([blob], name, { type: 'image/png' }) : null), 'image/png')
  })
}
