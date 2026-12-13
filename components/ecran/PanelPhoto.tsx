'use client'

// Illustration de l'écran dans sa rue. Le message est plaqué sur la surface du panneau,
// en suivant sa perspective.

import { useEffect, useRef, useState } from 'react'
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '@/lib/ecran'

// Dimensions de l'image et transformation qui pose un rectangle au format de l'écran
// sur les quatre coins du panneau (calculée pour public/ecran-illustration.jpg).
const PHOTO_WIDTH = 1000
const PHOTO_HEIGHT = 667
const PANEL_TRANSFORM =
  'matrix3d(1.34694, 0.09576873, 0, 0.0001614987, 0, 1.175, 0, 0, 0, 0, 1, 0, 127, 123, 0, 1)'

interface Props {
  messageUrl: string | null
  caption: string
}

export function PanelPhoto({ messageUrl, caption }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number | null>(null)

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
        {scale && messageUrl ? (
          <div
            aria-hidden="true"
            className="absolute left-0 top-0"
            style={{ width: PHOTO_WIDTH, height: PHOTO_HEIGHT, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={messageUrl}
              alt=""
              className="absolute left-0 top-0 max-w-none"
              style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, transform: PANEL_TRANSFORM, transformOrigin: '0 0' }}
            />
          </div>
        ) : null}
      </div>
      <figcaption className="text-sm text-[#D9D9DE]">{caption}</figcaption>
    </figure>
  )
}
