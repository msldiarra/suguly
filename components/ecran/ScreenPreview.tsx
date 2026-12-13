// Représentation de l'écran LED, pour montrer au client ce qu'il achète.

interface Props {
  text?: string
  imageUrl?: string | null
  caption?: string
  placeholder?: string
}

function textSize(length: number): string {
  if (length <= 18) return 'text-[34px]'
  if (length <= 40) return 'text-[27px]'
  if (length <= 80) return 'text-[21px]'
  return 'text-[17px]'
}

export function ScreenPreview({ text, imageUrl, caption, placeholder }: Props) {
  const shown = text?.trim() ?? ''

  return (
    <figure className="m-0 flex flex-col items-center gap-2">
      <div className="w-full rounded-[14px] bg-[#101014] p-2.5 shadow-[0_10px_0_-4px_#C9C8C2]">
        <div
          className="relative w-full aspect-video overflow-hidden rounded-md bg-[#0B0B0F] flex items-center justify-center"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '6px 6px',
          }}
        >
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="Aperçu de votre image sur l’écran" className="w-full h-full object-contain" />
          ) : shown ? (
            <p
              className={`m-0 px-4 text-center uppercase leading-[1.15] text-[#FFD500] break-words ${textSize(shown.length)}`}
              style={{ fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400 }}
            >
              {shown}
            </p>
          ) : (
            <p className="m-0 px-4 text-center text-[15px] font-medium text-[#8A8A93]">
              {placeholder ?? 'Votre message apparaîtra ici'}
            </p>
          )}
        </div>
      </div>
      <div aria-hidden="true" className="w-3 h-5 bg-[#101014] -mt-2" />
      {caption ? <figcaption className="text-sm font-medium text-[#3A3A44] text-center">{caption}</figcaption> : null}
    </figure>
  )
}
