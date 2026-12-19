/** Passive, contained image preview for Markdown image links. */
import { useState } from 'react'
import { IconLoadingOutlineRegular } from './icons/index.tsx'

/**
 * Render an image without introducing a second activation target.
 * @param props - Source, accessible description, localized status.
 * @returns A contained preview with loading or failure status.
 */
export function ImagePreview({ src, alt, loadingLabel, failedLabel }: {
  src: string
  alt: string
  loadingLabel: string
  failedLabel: string
}) {
  return <Preview key={src} src={src} alt={alt} loadingLabel={loadingLabel} failedLabel={failedLabel} />
}

function Preview({ src, alt, loadingLabel, failedLabel }: {
  src: string
  alt: string
  loadingLabel: string
  failedLabel: string
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  return <span className="relative grid place-items-center w-full h-[180px] overflow-hidden rounded-sm bg-background">
    {state !== 'failed' && <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      className="size-full min-h-0 object-contain opacity-0 data-[ready]:opacity-100" data-ready={state === 'ready' || undefined}
      onLoad={() => { setState('ready') }} onError={() => { setState('failed') }} />}
    {state !== 'ready' && <span className="absolute inset-0 flex items-center justify-center gap-2 p-3 text-muted-foreground text-xs leading-4.5" role="status">
      {state === 'loading' && <IconLoadingOutlineRegular size={16} />}
      <span>{state === 'loading' ? loadingLabel : failedLabel}</span>
    </span>}
  </span>
}
