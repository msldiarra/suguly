'use client'

// Illustration de l'écran dans sa rue. Le message est plaqué sur la surface du panneau,
// en suivant sa perspective.

import { useEffect, useRef, useState } from 'react'
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '@/lib/ecran'

// Dimensions de l'image et transformation qui pose un rectangle au format de l'écran
// sur les quatre coins du panneau (calculée pour public/ecran-illustration.jpg).
const PHOTO_WIDTH = 1000
const PHOTO_HEIGHT = 557
const PANEL_TRANSFORM =
  'matrix3d(0.6501839, -0.09995297, 0, -0.0002573946, -0.007413223, 0.766371, 0, -1.054614e-05, 0, 0, 1, 0, 351.5764, 87.47756, 0, 1)'

interface Props {
  messageUrl: string | null
  caption: string
  /** Change d'image sans défilement : utilisé pendant que le visiteur tape son message. */
  instant?: boolean
}

export function PanelPhoto({ messageUrl, caption, instant = false }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number | null>(null)
  // L'image affichée et celle qu'elle remplace : la nouvelle monte du bas et pousse l'ancienne,
  // comme sur le vrai panneau.
  const [slides, setSlides] = useState<{ current: string | null; previous: string | null }>({
    current: messageUrl,
    previous: null,
  })

  useEffect(() => {
    setSlides((state) =>
      state.current === messageUrl ? state : { current: messageUrl, previous: instant ? null : state.current }
    )
  }, [messageUrl, instant])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => setScale(frame.clientWidth / PHOTO_WIDTH)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  return (
    <figure className="m-0 flex flex-col gap-1.5">
      <div
        ref={frameRef}
        className="relative w-full overflow-hidden rounded-xl bg-[#101014]"
        style={{ aspectRatio: `${PHOTO_WIDTH} / ${PHOTO_HEIGHT}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/ecran-illustration.jpg"
          alt="Illustration de l’écran géant au bord de la route"
          width={PHOTO_WIDTH}
          height={PHOTO_HEIGHT}
          className="absolute inset-0 w-full h-full"
        />
        {scale && slides.current ? (
          <div
            aria-hidden="true"
            className="absolute left-0 top-0"
            style={{ width: PHOTO_WIDTH, height: PHOTO_HEIGHT, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          >
            <div
              className="absolute left-0 top-0 overflow-hidden bg-[#0B0B0F]"
              style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, transform: PANEL_TRANSFORM, transformOrigin: '0 0' }}
            >
              {slides.previous ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`out-${slides.previous}`}
                  src={slides.previous}
                  alt=""
                  className="panel-slide-out absolute inset-0 w-full h-full max-w-none object-contain"
                />
              ) : null}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`in-${slides.current}`}
                src={slides.current}
                alt=""
                className={`absolute inset-0 w-full h-full max-w-none object-contain ${slides.previous ? 'panel-slide-in' : ''}`}
              />
            </div>
          </div>
        ) : null}
      </div>
      <figcaption className="text-sm text-[#D9D9DE]">{caption}</figcaption>
    </figure>
  )
}
