'use client'

import type { ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { k } from '../../recipes/kata/lightbox'
import { useLightboxEdgeLayer } from './context'

const { edge } = k().detail

/** Props for {@link LightboxEdge}. */
export type LightboxEdgeProps = ComponentProps<'div'>

/**
 * What comes out from behind the end edge of the photo, such as a record from its sleeve.
 * Put it in the `content` of the `details` of a `Lightbox`. It comes out when the photo is at
 * rest. When the viewer closes, it goes back behind the photo while the two fly to the
 * thumbnail.
 *
 * @remarks Its box starts at the edge of the photo and clips there. While no aside shows, the
 * viewer centers the photo with 25% of its width beside it. An aside makes room for 50%, or for
 * the rest of the width on a narrow screen. The box is a size container
 * with the height of the photo, so `100cqh` is the side of the photo and `100cqw` is the
 * room. It takes no press, so give each control in it `pointer-events-auto`.
 */
export function LightboxEdge({ children, ...props }: LightboxEdgeProps) {
	const layer = useLightboxEdgeLayer()

	const box = (
		<div {...props} data-slot="lightbox-edge" className={edge.base}>
			<div className={edge.content}>{children}</div>
		</div>
	)

	// The server has no layer, so its markup has the edge in the content, at the same place.
	return layer ? createPortal(box, layer) : box
}
