import type { ReactNode } from 'react'
import { cn } from '../../../../core/cn'
import type { DrawingLength } from './engine'
import { cssLength } from './engine'

/** A box of the drawing: its origin and its size. @internal */
export type DrawingBox = {
	x: DrawingLength
	y: DrawingLength
	width: DrawingLength
	height: DrawingLength
}

/** Props for {@link PlacedBox}. @internal */
type PlacedBoxProps = {
	box: DrawingBox
	/** The `viewBox` that scales the content to the box. Without it, the content draws in px. */
	viewBox?: string
	className?: string
	/** The `clip-path` of the box, or `undefined` for none. */
	clip?: string
	children: ReactNode
}

/**
 * An SVG of its own on a box of the drawing, over the full-box SVG of the
 * step. A transform places it, as `left` and `top` would snap its box to a
 * whole pixel, and the measured drawing does not snap.
 *
 * @internal
 */
export function PlacedBox({ box, viewBox, className, clip, children }: PlacedBoxProps) {
	return (
		<svg
			aria-hidden="true"
			viewBox={viewBox}
			preserveAspectRatio={viewBox ? 'none' : undefined}
			// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so the box starts at the left edge of the plot
			className={cn('absolute left-0 top-0 overflow-visible', className)}
			style={{
				width: cssLength(box.width),
				height: cssLength(box.height),
				transform: `translate(${cssLength(box.x)}, ${cssLength(box.y)})`,
				clipPath: clip,
			}}
		>
			{children}
		</svg>
	)
}
