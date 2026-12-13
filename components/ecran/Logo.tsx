// Logo Suguly : une grille de neuf diodes, comme un écran LED, suivie du nom.
// Cinq diodes sont allumées et dessinent un « S » ; les quatre autres sont éteintes.

const LIT = [1, 2, 4, 6, 7]

interface Props {
  /** Hauteur du nom, en pixels. */
  size?: number
  /** « dark » : sur fond sombre (points jaunes, nom blanc). « light » : sur fond clair (tout en noir). */
  tone?: 'dark' | 'light'
}

export function Logo({ size = 24, tone = 'dark' }: Props) {
  const dot = Math.max(3, Math.round(size * 0.2))
  const gap = Math.max(2, Math.round(size * 0.1))
  const dotColor = tone === 'dark' ? '#FFD500' : '#101014'
  const offColor = tone === 'dark' ? '#4A4310' : '#C9C8C2'
  const textColor = tone === 'dark' ? '#FFFFFF' : '#101014'

  return (
    <span className="inline-flex items-center" style={{ gap: Math.round(size * 0.3) }} aria-label="Suguly" role="img">
      <span aria-hidden="true" className="grid grid-cols-3" style={{ gap }}>
        {Array.from({ length: 9 }, (_, index) => (
          <span
            key={index}
            className="rounded-full"
            style={{ width: dot, height: dot, background: LIT.includes(index) ? dotColor : offColor }}
          />
        ))}
      </span>
      <span
        aria-hidden="true"
        style={{ fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400, fontSize: size, lineHeight: 1, color: textColor }}
      >
        suguly
      </span>
    </span>
  )
}
