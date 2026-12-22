import type { CSSProperties, ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/sparkline'
import { k } from '../../recipes/kata/sparkline'
import type { AccessibleName } from '../../types/accessible-name'
import { clamp } from '../../utilities/clamp'
import { getOrCompute } from '../../utilities/get-or-compute'
import { AREA_FILL_OPACITY, SPARKLINE_METRICS } from './sparkline-constants'
import { SparklineEntry } from './sparkline-entry'
import type { SparklineGeometry, SparklineGeometryOptions } from './sparkline-geometry'
import { sparklineGeometry } from './sparkline-geometry'

/**
 * The range of `strokeWidth`. The `@minimum` and `@maximum` tags of the prop
 * give the same numbers to the docs.
 * @internal
 */
const STROKE_WIDTH = { min: 1, max: 4 } as const

type SparklineColor = keyof typeof k.color

/**
 * Props for {@link Sparkline}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`), enforced at the type level by `AccessibleName`. A
 * sparkline is `role="img"`, so assistive tech needs a name for it. The root
 * `<span>` takes the rest. The sparkline gives `color` a meaning of its own,
 * and draws its own SVG in place of `children`.
 */
export type SparklineProps = AccessibleName &
	Omit<ComponentProps<'span'>, 'color' | 'children' | 'aria-label' | 'aria-labelledby'> & {
		/**
		 * The series to plot, oldest to newest. An empty array renders an empty box.
		 *
		 * @remarks The projection is memoized on the identity of this array. To
		 * change the series, pass a new array. A series changed in place keeps its
		 * identity, so the sparkline goes on drawing the old values.
		 */
		data: number[]
		/**
		 * Draw the series as a connected line or as discrete bars. The bars and
		 * the area fill sit on zero, clamped into the domain. When the domain
		 * crosses zero, a negative value hangs below the zero line, so a mixed
		 * series reads as wins and losses.
		 * @defaultValue 'line'
		 */
		shape?: 'line' | 'bar'
		/**
		 * The palette color of the series: the line and its area, or the bars.
		 *
		 * @defaultValue 'zinc'
		 */
		color?: SparklineColor
		/**
		 * The density step of the box. Omit it to take the step of the nearest
		 * density scope. A step makes the sparkline a density scope. Each step
		 * is 3:1 (48×16, 72×24, 96×32, 120×40, 144×48), so each step is the same
		 * drawing at a different size.
		 */
		size?: ScaleStep<typeof scale>
		/**
		 * Box width in px. With `width` or `height`, the box has a fixed size and
		 * does not follow the density. The other side is then 96 or 32.
		 */
		width?: number
		/** Box height in px. See `width`. */
		height?: number
		/**
		 * Fills the region under the line with a translucent wash. Ignored for the
		 * `bar` shape.
		 * @defaultValue false
		 */
		fill?: boolean
		/**
		 * Marks the last point, the end-of-series value, with a filled dot. Ignored
		 * for the `bar` shape.
		 * @defaultValue false
		 */
		endPoint?: boolean
		/**
		 * Animates the marks in on mount with CSS. The line draws itself, the area
		 * wash fades in behind it, the end point pops, and the bars grow from the
		 * zero line in sequence. A reader who asks for reduced motion sees the
		 * marks at rest. A later change of `data` moves the marks to the new
		 * values at once.
		 *
		 * @remarks The entry plays on a client mount. A sparkline that the server
		 * renders arrives at rest, so the marks are visible before the script
		 * loads, and they do not enter again after hydration.
		 * @defaultValue false
		 */
		animate?: boolean
		/**
		 * Line stroke width, held between 1 and 4. It is in px at the `md` step and
		 * in a box with a fixed size. Each other step scales it with the drawing, so
		 * a width of 2 draws at 1 px at `xs`. A thinner line breaks up at the
		 * smallest step. A thicker line fills the dips of a busy series.
		 * @minimum 1
		 * @maximum 4
		 * @defaultValue 1.5
		 */
		strokeWidth?: number
		/**
		 * Domain floor; defaults to the series minimum. Pin it to compare sparklines
		 * on one scale. A value below it clamps to the bottom edge, also when the
		 * whole series is below it.
		 */
		min?: number
		/**
		 * Domain ceiling; defaults to the series maximum. A value above it clamps to
		 * the top edge, also when the whole series is above it.
		 */
		max?: number
	}

/** The projections of each series, by the key of the box that each took. @internal */
const projections = new WeakMap<number[], Map<string, SparklineGeometry>>()

/**
 * The geometry of `data`, projected again only when the series or the box
 * changes. A Grid cell holds one sparkline per row, so a grid render would
 * otherwise pay the projection once per visible row. A static leaf calls no
 * hook, so the memo is a cache on the identity of the array, not `useMemo`.
 * The cache holds one projection for each box, so two sparklines that draw one
 * series in two boxes keep both.
 * @internal
 */
function projectSparkline(data: number[], options: SparklineGeometryOptions): SparklineGeometry {
	const box = `${options.width} ${options.height} ${options.padding} ${options.min} ${options.max}`

	const boxes = getOrCompute(projections, data, () => new Map<string, SparklineGeometry>())

	return getOrCompute(boxes, box, () => sparklineGeometry(data, options))
}

/** Props for {@link SparklineMarks}. @internal */
type SparklineMarksProps = {
	shape: 'line' | 'bar'
	geometry: SparklineGeometry
	strokeWidth: number
	fill: boolean
	endPoint: boolean
	color: SparklineColor
	/** Whether each mark takes its CSS entry, which acts in the window of {@link SparklineEntry}. */
	entry: boolean
}

/**
 * The marks: plain SVG, so a sparkline renders on the server, and a grid of
 * many sparklines carries no motion runtime. @internal
 */
function SparklineMarks({
	shape,
	geometry,
	strokeWidth,
	fill,
	endPoint,
	color,
	entry,
}: SparklineMarksProps) {
	const { stroke: strokeClass, fill: fillClass } = k.color[color]

	if (shape === 'bar') {
		// `bar.index` paces the stagger too, so a bar rises on its own slot's beat.
		// The run ends at the slot of the last bar.
		const slots = (geometry.bars.at(-1)?.index ?? 0) + 1

		const { transition, from } = k.entry.bar.grow

		return geometry.bars.map((bar) => (
			<rect
				key={bar.index}
				x={bar.x}
				y={bar.y}
				width={bar.width}
				height={bar.height}
				rx={SPARKLINE_METRICS.barRadius}
				className={cn(
					fillClass,
					entry && [transition, from.vertical, bar.y < geometry.baseline ? k.grow.up : k.grow.down],
				)}
				style={
					entry
						? ({ '--mark-delay': `${k.motion.stagger.delay(bar.index, slots)}s` } as CSSProperties)
						: undefined
				}
			/>
		))
	}

	if (!geometry.line) return null

	return (
		<>
			{fill && (
				<path
					d={geometry.area}
					stroke="none"
					fillOpacity={AREA_FILL_OPACITY}
					className={cn(fillClass, entry && k.entry.area.fade)}
				/>
			)}

			<path
				d={geometry.line}
				fill="none"
				// The draw moves the dash along a length of 1, from none to the whole line.
				pathLength={entry ? 1 : undefined}
				strokeDasharray={entry ? '1 1' : undefined}
				strokeWidth={strokeWidth}
				strokeLinecap="round"
				strokeLinejoin="round"
				className={cn(strokeClass, entry && k.entry.line.draw)}
			/>

			{endPoint && geometry.last && (
				<circle
					cx={geometry.last.x}
					cy={geometry.last.y}
					r={SPARKLINE_METRICS.pointRadius}
					className={cn(fillClass, entry && k.entry.point.pop)}
				/>
			)}
		</>
	)
}

/**
 * A small chart of a trend, as a line or as bars. It renders as a
 * self-contained, decoration-free SVG (`role="img"`). Sized at the step of the
 * nearest density scope unless `width` / `height` fix it, it maps `data` onto
 * its drawing box through {@link sparklineGeometry}. A flat or single-point
 * series still draws visibly, and a stray non-finite value doesn't collapse the
 * scale.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Built for a {@link Grid} cell (drop it into a column's `cell`
 * renderer), but usable anywhere. In a Grid cell it takes the step of the
 * cells, unless it has an explicit `size`. The accessible name is required by
 * {@link SparklineProps}; summarize the trend (e.g. `aria-label="Revenue, up
 * over 7 days"`) rather than naming the component. It is a static leaf, so it
 * renders in React Server Components. Pass `animate` to enter the marks on
 * mount through CSS; only the group that holds their entry window is a client
 * part.
 */
export function Sparkline({
	data,
	shape = 'line',
	color = 'zinc',
	size,
	width,
	height,
	fill = false,
	endPoint = false,
	animate = false,
	strokeWidth: rawStrokeWidth = 1.5,
	min,
	max,
	className,
	...props
}: SparklineProps) {
	// An explicit `width` or `height` fixes the box. Otherwise the box is the
	// 3:1 drawing, and the stepped classes of `k().svg` scale it to the step.
	const fixed = width !== undefined || height !== undefined

	const strokeWidth = clamp(rawStrokeWidth, STROKE_WIDTH.min, STROKE_WIDTH.max)

	const boxWidth = width ?? SPARKLINE_METRICS.width

	const boxHeight = height ?? SPARKLINE_METRICS.height

	// Inset enough to keep the stroke and the (optional) end-point marker inside
	// the viewBox; the marker only applies to the line shape.
	const marker = endPoint && shape === 'line'

	const padding = Math.max(strokeWidth / 2, marker ? SPARKLINE_METRICS.pointRadius : 0) + 1

	const geometry = projectSparkline(data, {
		width: boxWidth,
		height: boxHeight,
		padding,
		barGap: SPARKLINE_METRICS.barGap,
		min,
		max,
	})

	const marks = (
		<SparklineMarks
			shape={shape}
			geometry={geometry}
			strokeWidth={strokeWidth}
			fill={fill}
			endPoint={endPoint}
			color={color}
			entry={animate}
		/>
	)

	return (
		// The name rides the wrapper (role="img" + the label in props) and the decorative
		// SVG is aria-hidden, so assistive tech reads one summarized image rather
		// than the raw shapes: the same split ProgressGauge uses.
		<span
			data-slot="sparkline"
			data-density={size}
			{...props}
			role="img"
			className={cn(k().base, className)}
		>
			<svg
				aria-hidden="true"
				className={fixed ? 'block' : cn(k().svg)}
				width={fixed ? boxWidth : undefined}
				height={fixed ? boxHeight : undefined}
				viewBox={`0 0 ${boxWidth} ${boxHeight}`}
			>
				{animate ? <SparklineEntry>{marks}</SparklineEntry> : marks}
			</svg>
		</span>
	)
}
