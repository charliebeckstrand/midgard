'use client'

import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { cn } from '../../../core/cn'
import { useResizeObserver } from '../../../hooks/use-resize-observer'
import type { Size } from '../../../utilities/size'

/**
 * The smallest scale that keeps the content of a hole legible. Content that
 * must scale below it to fit the hole does not show. @internal
 */
export const HOLE_MIN_SCALE = 0.6

/**
 * The shape of a clear hole, about its anchor point:
 *
 * - `disc`: a full disc, with the content centered on its center (a donut).
 * - `half-disc`: the top half of a disc, with the base of the content on its
 *   base (a hemicycle).
 *
 * @internal
 */
export type ChartHoleShape = 'disc' | 'half-disc'

/** Props for {@link ChartHole}. @internal */
type ChartHoleProps = {
	/** The anchor of the hole, as a percent of the frame from the left and the top. */
	left: string
	top: string
	/** The radius of the clear hole, in pixels. */
	radius: number
	shape: ChartHoleShape
	/**
	 * Whether the frame has its size. Before the first measure the hole has no
	 * place yet, so the content holds its place but does not show.
	 */
	measured: boolean
	children: ReactNode
}

/**
 * The scale that fits a box of `size` in a hole of `radius`. A box fits a disc
 * when its corners do: `(w / 2)² + (h / 2)² <= r²`. A box on the base of a
 * half disc fits when its top corners do: `(w / 2)² + h² <= r²`. Content that
 * fits keeps its size, so the scale is never above `1`. An empty box has
 * nothing to fit, and keeps its size.
 *
 * @internal
 */
export function holeScale(size: Size, radius: number, shape: ChartHoleShape): number {
	if (size.width === 0 || size.height === 0) return 1

	const height = shape === 'disc' ? size.height / 2 : size.height

	return Math.min(1, Math.max(0, radius) / Math.hypot(size.width / 2, height))
}

/**
 * The content in the clear hole of a chart: the center of a donut, or the
 * hemicycle of a seat chart. Content larger than the hole scales down to fit
 * it, so it never covers a mark. Content that fits keeps its size. Content
 * that would scale below {@link HOLE_MIN_SCALE} to fit does not show, because
 * its text would be too small to read. It stays in the accessibility tree,
 * because the plot takes it as its description.
 *
 * The content shows once the frame and the content have their sizes, so it
 * never moves after the first paint. Each size of the hole derives from the
 * frame. Only the content measures its own size, which the chart cannot know.
 *
 * @internal
 */
export function ChartHole({ left, top, radius, shape, measured, children }: ChartHoleProps) {
	const ref = useRef<HTMLDivElement>(null)

	const [size, setSize] = useState<Size | null>(null)

	// The layout size, not the painted size, so the scale below does not feed back.
	useResizeObserver(ref, () => {
		const el = ref.current

		if (el) setSize({ width: el.offsetWidth, height: el.offsetHeight })
	})

	const scale = size === null ? 1 : holeScale(size, radius, shape)

	const shown = measured && size !== null && scale >= HOLE_MIN_SCALE

	return (
		<div data-slot="chart-center" className="pointer-events-none absolute inset-0">
			<div
				ref={ref}
				className={cn(
					'absolute w-max -translate-x-1/2',
					shape === 'disc' ? 'origin-center -translate-y-1/2' : 'origin-bottom -translate-y-full',
					!shown && 'opacity-0',
				)}
				style={{ left, top, scale: scale < 1 ? String(scale) : undefined }}
			>
				{children}
			</div>
		</div>
	)
}
