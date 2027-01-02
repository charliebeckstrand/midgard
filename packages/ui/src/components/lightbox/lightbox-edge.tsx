'use client'

import type { ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/lightbox'
import { useLightboxEdgeLayer } from './context'

const { edge } = k().detail

/** Props for {@link LightboxEdge}. */
export type LightboxEdgeProps = ComponentProps<'div'>

/**
 * What comes out from behind the end edge of the photo, such as a record from its sleeve.
 * Put it in the `content` of the `details` of a `Lightbox`. It comes out while the photo flies
 * from the thumbnail, or after a photo with no thumbnail fades in. When the viewer closes, it
 * goes back behind the photo while the two fly to the thumbnail. A swipe to close puts it back as
 * far as the finger travels.
 *
 * @remarks Its box starts at the edge of the photo. It clips there, at the top, and at the
 * bottom, and not at its end. While no aside shows, a wide screen centers the photo with 25% of
 * its width beside it, and an aside makes room for 50%. A narrow screen always has room for
 * 47.5%, which ends at the margin of the page. The box is a size container with the height of
 * the photo, so `100cqh` is the side of the photo.
 * While no aside shows, `var(--edge-room)` is the space from the photo to the margin of the page,
 * for content that comes out further.
 * It takes no press, so give each control in it `pointer-events-auto`.
 */
export function LightboxEdge({ className, children, ...props }: LightboxEdgeProps) {
	const layer = useLightboxEdgeLayer()

	const box = (
		<div {...props} data-slot="lightbox-edge" className={cn(edge.base, className)}>
			<div className={edge.content}>{children}</div>
		</div>
	)

	// The server has no layer, so its markup has the edge in the content, at the same place.
	return layer ? createPortal(box, layer) : box
}
