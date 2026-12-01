import type { CSSProperties, ReactNode } from 'react'
import { AspectRatio } from '../../../components/aspect-ratio'
import type { FrameReserve } from '../../../hooks/use-plot-frame'

/** Props for {@link ChartPlotBox}. @internal */
type ChartPlotBoxProps = {
	/** How the box reserves its height from its own width, or `null` for a pixel height. */
	reserve: FrameReserve | null
	/** The drawing height in px, used when nothing is reserved from the width. */
	height: number
	/**
	 * Fill the region's own height rather than reserving one. The plot is a
	 * `flex-1` child whose height the figure's `aspect-ratio` (or the container)
	 * already set. The box takes all of it. This covers the
	 * legend-inside-the-aspect-box and free-form `fill` cases. The drawing height
	 * there is measured, not reserved from the width.
	 * @defaultValue false
	 */
	fill?: boolean
	/** The SVG that fills the box; can be `false` before the width is measured. */
	children: ReactNode
}

/** A `content` reserve. @internal */
type ContentReserve = Extract<FrameReserve, { mode: 'content' }>

/**
 * A `content` fit as a height: `max(min, width ± offset)`. The width is the
 * inline size of the box (`100cqw`), shifted by the pixel offset and floored at
 * the minimum. A box narrower than the offset therefore holds `min`, instead of
 * clamping to nothing.
 *
 * @internal
 */
function contentHeight({ offset, min }: { offset: number; min: number }): string {
	const shift = offset < 0 ? ` - ${-offset}px` : ` + ${offset}px`

	return `max(${min}px, calc(100cqw${shift}))`
}

/**
 * The rule that gives a box its `wide` height from `from` px wide and up. The
 * measured width is rounded to whole px, so the query starts half a pixel
 * early: the box and the drawing then take the same step. The rule renders in
 * place with its box, so it leaves nothing in the head when the box unmounts.
 *
 * @internal
 */
function wideRule(from: number): string {
	return `@container plot (width >= ${from - 0.5}px){[data-plot-step="${from}"]{--plot-fit:var(--plot-fit-wide)}}`
}

/**
 * The box of a `content` reserve. A wrapper is the inline-size container that
 * the height of the box reads, so the server paints the same box as the browser
 * before any measurement. A `wide` step takes over from its width and up through
 * a container query. The height is a preference: in a column that a parent caps,
 * the wrapper shrinks (`min-h-0`) and clips the box, and the drawing takes the
 * measured height.
 *
 * @internal
 */
function ContentBox({ reserve, children }: { reserve: ContentReserve; children: ReactNode }) {
	const { wide } = reserve

	const style = (
		wide
			? {
					'--plot-fit-wide': contentHeight(wide),
					height: `var(--plot-fit, ${contentHeight(reserve)})`,
				}
			: { height: contentHeight(reserve) }
	) as CSSProperties

	return (
		<div className="@container/plot relative min-h-0 overflow-hidden">
			{wide && <style>{wideRule(wide.from)}</style>}

			<div data-plot-step={wide?.from} className="relative" style={style}>
				{children}
			</div>
		</div>
	)
}

/**
 * The plot region's drawing box, shared by the chart and map frames. It
 * reserves its height from its own width, so the frame holds steady before the
 * width is measured and across animation replays. An `aspect` reserve holds a
 * `width / height` ratio through CSS `aspect-ratio`. A `content` reserve holds
 * the `max(min, width + offset)` as a height in container units of the width of
 * the box. That is the affine height a ratio cannot express. Its `wide` step
 * swaps the height at a container width. With nothing reserved (`fixed`) the
 * box takes the pixel `height` directly; under `fill` it takes the whole height
 * its `flex-1` region already holds.
 *
 * A reserved height is a preference. In a region that a parent caps, the box
 * shrinks (`min-h-0`), and the drawing takes the measured height.
 *
 * Every mode is a `relative overflow-hidden` box the SVG anchors to at its
 * committed pixel size (see {@link ChartFrame}), never one it stretches to fill.
 * A resize moves the box's CSS size at once, while the SVG holds its last
 * commit. The box therefore clips a shrinking edge, or reveals a growing sliver.
 * It does not scale the whole drawing (axis labels included) against a stale
 * `viewBox` until the next commit lands. The SVG is out of flow, so it never feeds its own
 * size back into the box the reserve is meant to own.
 *
 * @internal
 */
export function ChartPlotBox({ reserve, height, fill = false, children }: ChartPlotBoxProps) {
	if (fill) return <div className="relative size-full overflow-hidden">{children}</div>

	if (reserve === null)
		return (
			<div className="relative overflow-hidden" style={{ height }}>
				{children}
			</div>
		)

	if (reserve.mode === 'aspect')
		return (
			<AspectRatio className="relative min-h-0" ratio={reserve.ratio}>
				{children}
			</AspectRatio>
		)

	// `aspect-ratio` can't add a pixel offset, so reserve `width + offset` as a
	// height in container units, and the anchored SVG fills the height it opens.
	return <ContentBox reserve={reserve}>{children}</ContentBox>
}
