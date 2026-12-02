import { useState } from 'react'
import type { Banner } from '../../../api/types'
import { GroupCover } from '../../../components/blask/GroupCover'

/**
 * A course's banner at any size (ported from the lab): the photo cropped around its focal point
 * under a light Blask-toned veil, or the group's generated cover when there is no banner or the
 * image fails to load. The caller sizes the box (`className`, with its rounding); the banner
 * fills it. Decorative: the course name is always next to it.
 */
export function CourseBanner({
  banner,
  seed,
  className,
  aspect,
}: {
  banner: Banner | null
  /** The group id: the fallback cover's shape and colour. */
  seed: string
  className: string
  /** The box's width / height, for the fallback cover's light. */
  aspect: number
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)

  if (banner === null || failed === banner.url)
    return <GroupCover seed={seed} className={className} aspect={aspect} />

  return (
    <div className={`blask-banner ${className}`}>
      <img
        // A new image starts hidden again until it has loaded.
        key={banner.url}
        src={banner.url}
        alt=""
        decoding="async"
        draggable={false}
        data-loaded={loaded === banner.url || undefined}
        className="blask-banner__img"
        style={{ objectPosition: `${banner.focusX * 100}% ${banner.focusY * 100}%` }}
        ref={(img) => {
          if (img?.complete && img.naturalWidth > 0) setLoaded(banner.url)
        }}
        onLoad={() => setLoaded(banner.url)}
        onError={() => setFailed(banner.url)}
      />
      <span aria-hidden="true" className="blask-banner__veil" />
    </div>
  )
}
