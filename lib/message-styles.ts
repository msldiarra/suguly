// Modèles de mise en forme proposés pour un message écrit.
// Le même dessin sert à l'aperçu et au fichier diffusé : ce que le client voit est ce qui passe.

export type MessageStyleId = 'classique' | 'festif' | 'mariage' | 'vif'

export interface MessageStyle {
  id: MessageStyleId
  label: string
  background: string
  color: string
  font: 'anton' | 'playfair'
  uppercase: boolean
  decoration: 'none' | 'confetti' | 'double-border' | 'frame'
  accent: string
}

export const MESSAGE_STYLES: MessageStyle[] = [
  { id: 'classique', label: 'Classique', background: '#0B0B0F', color: '#FFD500', font: 'anton', uppercase: true, decoration: 'none', accent: '#FFD500' },
  { id: 'festif', label: 'Festif', background: '#5B2EC9', color: '#FFFFFF', font: 'anton', uppercase: true, decoration: 'confetti', accent: '#FFD500' },
  { id: 'mariage', label: 'Mariage', background: '#F3EBDD', color: '#3D3223', font: 'playfair', uppercase: false, decoration: 'double-border', accent: '#B8975A' },
  { id: 'vif', label: 'Vif', background: '#FFD500', color: '#101014', font: 'anton', uppercase: true, decoration: 'frame', accent: '#101014' },
]

export function getMessageStyle(id: string | null | undefined): MessageStyle {
  return MESSAGE_STYLES.find((style) => style.id === id) ?? MESSAGE_STYLES[0]
}

/** Coupe un texte en lignes qui tiennent dans la largeur donnée. Renvoie null si un mot est trop large. */
export function wrapLines(text: string, maxWidth: number, measure: (value: string) => number): string[] | null {
  const lines: string[] = []
  for (const paragraph of text.split(/\n+/)) {
    const words: string[] = []
    for (const word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      // En français, « ! », « ? », « : » et « ; » sont précédés d'une espace : on ne les laisse jamais seuls sur une ligne.
      if (/^[!?:;»]+$/.test(word) && words.length > 0) words[words.length - 1] += ` ${word}`
      else words.push(word)
    }
    let line = ''
    for (const word of words) {
      if (measure(word) > maxWidth) return null
      const candidate = line ? `${line} ${word}` : word
      if (measure(candidate) <= maxWidth) {
        line = candidate
      } else {
        lines.push(line)
        line = word
      }
    }
    if (line) lines.push(line)
  }
  return lines
}
