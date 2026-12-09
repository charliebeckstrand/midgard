'use client'

import { AnimatePresence } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/tooltip'
import { cn } from '../../../core/cn'
import { dataAttr } from '../../../core/data-attr'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import type { PlotPaint } from '../../../plot/color/paint'
import { inkClass, rawColor, resolvePaint, strokeClass, textClass } from '../../../plot/color/paint'
import type { Vec } from '../../../plot/coords'
import { round } from '../../../plot/coords'
import { ReadoutRow, ReadoutSwatch } from '../../../plot/readout-card'
import { MotionRoot } from '../../../primitives/motion'
import * as m from '../../../primitives/motion/motion-elements'
import { k } from '../../../recipes/kata/chart'
import type { ChartValueAxisId } from './chart-axes/schema'
import { LABEL_GAP, MARKER_REACH, REFERENCE_STROKE_WIDTH } from './chart-constants'
import type { LabelBox, PlacedReferenceLabel } from './chart-geometry/label'
import { referenceLabels } from './chart-geometry/label'
import type { PlotOccupancy } from './chart-geometry/occupancy'
import { EMPTY_PLOT } from './chart-geometry/occupancy'
import type { RuleBreak } from './chart-geometry/rule'
import { ruleDashArray } from './chart-geometry/rule'
import { REFERENCE_FALL, REFERENCE_RISE, referenceRise } from './chart-motion'
import type { ChartOrientation } from './chart-orientation'
import { crossOrientation, valueRule } from './chart-orientation'
import type { ChartReferenceLine, ChartReferenceValue, ReferenceFormat } from './chart-reference'
import {
	DEFAULT_REFERENCE_COLOR,
	isCallout,
	isCategoryReference,
	referenceText,
	ruleKeys,
	ruleOrientation,
} from './chart-reference'
import { seriesGroupClass } from './chart-series'
import { useChartEmphasis, useChartTier } from './context'
import type { CartesianChart } from './use-chart-cartesian'
import {
	ChartMarkEntryContext,
	mountsAtRest,
	useChartEntryWindow,
	useChartMarkEntry,
} from './use-chart-entry'
import type { ReferenceLabelParts } from './use-chart-reference-label-width'
import {
	LABEL_PART_SPACE,
	bareValueParts,
	referenceLabelParts,
} from './use-chart-reference-label-width'

/**
 * The part of a cartesian chart that its reference rules read: the plot, the
 * value scales, the facing, the formatter, and the position and the legend state
 * of each rule.
 *
 * @internal
 */
export type ChartReferenceFrame = Pick<
	CartesianChart,
	| 'plot'
	| 'referenceLabelWidth'
	| 'referenceLabelCut'
	| 'valueScale'
	| 'value2Scale'
	| 'orientation'
	| 'formatAxisValue'
	| 'referencePositions'
	| 'categoryReferencePositions'
>

/** Props for {@link ChartReferenceLines}. @internal */
export type ChartReferenceLinesProps = {
	/** The chart that the rules annotate. */
	chart: ChartReferenceFrame
	/** The reference lines to draw, or none. */
	reference: ChartReferenceLine[] | undefined
	/**
	 * Reveal each rule on mount by sliding it in along the value axis, from the
	 * baseline to its value. It slides in the direction the value points, on the
	 * same beat as the marks. That is the way the matching bar grows: up or down
	 * (vertical), and right or left (horizontal). Honors `prefers-reduced-motion`
	 * through {@link MotionRoot}.
	 * @defaultValue false
	 */
	animate?: boolean
	/**
	 * The placed standing labels from {@link placeReferenceLabels}, aligned with
	 * `reference`: the `labels.references` mode, or the value alone of a rule
	 * on a value axis that draws no tick labels. Each rule draws its label on
	 * it. The label shows the parts that the placement chose
	 * ({@link StandingReferenceLabel}). A label without `hover` stands in for
	 * the hover tooltip: the rule floats no surface, and the caller drops its
	 * keyboard stop and its pointer ({@link referenceStops}), since the label
	 * reads the value where pointing once did. A label with `hover`, a rule
	 * with no label, or a rule with the whole prop omitted floats the hover
	 * tooltip.
	 */
	labels?: (StandingReferenceLabel | null)[]
	/**
	 * The point markers that the chart draws. A rule breaks around each marker
	 * that sits on it, so the dash does not cross the point
	 * ({@link pointsOnRule}).
	 */
	points?: readonly Vec[]
	/**
	 * The boxes of the texts other than the standing labels that the rules break
	 * for: the bar values (`RULE_BREAKS` of `chart-geometry/occupancy.ts`). A rule breaks for each box that
	 * it crosses, so the dash does not cross the text.
	 */
	texts?: readonly LabelBox[]
	/**
	 * Fires with the index of each rule when the exit of each hidden rule has
	 * played. A static chart plays no exit and never calls it.
	 */
	onExitComplete?: (rules: readonly number[]) => void
}

/**
 * The glyphs of a standing label: the lead, and then the tail in
 * {@link k.mark.value}, {@link LABEL_PART_SPACE} after it. Both take the ink of
 * the label, unless `valuePaint` inks the tail on its own. The tail sets the
 * central baseline of its label again. SVG 1.1 does not inherit
 * `dominant-baseline`, so an engine that follows it puts a tail on another
 * baseline than its lead.
 *
 * @internal
 */
export function ReferenceLabelGlyphs({
	parts,
	valuePaint,
}: {
	parts: ReferenceLabelParts
	valuePaint?: PlotPaint
}) {
	const color = valuePaint && rawColor(valuePaint)

	return (
		<>
			{parts.lead}

			{parts.tail && (
				<tspan
					dx={LABEL_PART_SPACE}
					dominantBaseline="central"
					className={cn(k.mark.value, valuePaint && inkClass(valuePaint))}
					style={color ? { fill: color } : undefined}
				>
					{parts.tail}
				</tspan>
			)}
		</>
	)
}

/** The position of a rule: along the band axis for a category rule, else along the value axis. @internal */
export function rulePosition(chart: ChartReferenceFrame, line: ChartReferenceLine, index: number) {
	const positions = isCategoryReference(line)
		? chart.categoryReferencePositions
		: chart.referencePositions

	return positions[index] ?? null
}

/** Which standing reference labels {@link placeReferenceLabels} places. @internal */
export type ReferenceLabelModes = {
	/** The labels of the value rules: the `labels.references` mode. */
	values: boolean
	/** The labels of the category rules, which stand whenever there is room. */
	categories: boolean
	/**
	 * Show the value after the own label of a value rule:
	 * `labels.references.value`.
	 */
	withValue: boolean
	/**
	 * The indexes of the rules that the legend names: each takes no label, in
	 * either mode.
	 */
	listed: ReadonlySet<number>
	/**
	 * The value axes that draw no tick labels. Outside the `values` mode, a
	 * value rule on such an axis shows its value alone, because no tick reads it.
	 */
	bare: Readonly<Record<ChartValueAxisId, boolean>>
}

/** Whether a rule shows its value because its axis draws no tick labels ({@link ReferenceLabelModes.bare}). @internal */
function showsBareValue(
	line: ChartReferenceLine,
	modes: ReferenceLabelModes,
): line is ChartReferenceValue {
	return !modes.values && !isCategoryReference(line) && modes.bare[line.axis ?? 'y']
}

/**
 * A placed standing label and the parts of its text, which the placement
 * measured. The rules draw the same parts, so the text and its spot agree.
 *
 * @internal
 */
export type StandingReferenceLabel = PlacedReferenceLabel & {
	parts: ReferenceLabelParts
	/**
	 * The rule reads its value on hover (`valueDisplay: 'hover'`), its label is
	 * cut, or the label shows the value alone on a value axis that draws no
	 * tick labels: it keeps its hover tooltip and its keyboard stop beside the
	 * label.
	 */
	hover: boolean
}

/**
 * Places the standing reference labels, aligned with `reference`, or none when
 * there is no rule. Each label sits on its rule, which breaks for it. A value
 * rule takes a label under the `labels.references` mode, or its value alone
 * where its axis draws no tick labels (`modes.bare`). A category rule
 * takes one whenever it has a label, because the plot label is its one visible
 * name. A rule that the legend names takes none
 * (`modes.listed`). The caller turns both off at the spark tier,
 * which draws no label. The chart places them once and passes them to
 * {@link ChartReferenceLines}, which draws them, and to the point value labels,
 * which drop where they meet one. Each label takes the most open free spot on
 * its rule ({@link referenceLabels}). The spot is always clear of the other
 * labels and of the texts of `space` that it keeps off: the callout pills and
 * the outside bar values. Where it can, it is also clear of the drawn point
 * markers and lines of `space`, and of the other rules. A value rule whose
 * label finds none keeps its hover tooltip. A category rule whose label finds
 * none reads in the readout of its category only.
 *
 * @internal
 */
export function placeReferenceLabels(
	chart: ChartReferenceFrame,
	reference: ChartReferenceLine[] | undefined,
	modes: ReferenceLabelModes,
	space: PlotOccupancy = EMPTY_PLOT,
): (StandingReferenceLabel | null)[] | undefined {
	if (!reference || reference.length === 0) return undefined

	const categories = modes.categories && reference.some(isCategoryReference)

	const bare = reference.some((line) => showsBareValue(line, modes))

	if (!modes.values && !categories && !bare) return undefined

	const parts = reference.map((line) => {
		const format = (value: number) => chart.formatAxisValue(value, line.axis ?? 'y')

		return showsBareValue(line, modes)
			? bareValueParts(line, format)
			: referenceLabelParts(line, format, modes.withValue)
	})

	const placed = referenceLabels(
		reference.map((line, index) => {
			const text = parts[index] ?? { lead: '', tail: '' }

			const category = isCategoryReference(line)

			// A callout draws its label in its own pill, not on a rule.
			const shown =
				!modes.listed.has(index) &&
				!isCallout(line) &&
				(category
					? modes.categories && text.lead !== ''
					: modes.values || showsBareValue(line, modes))

			return {
				at: rulePosition(chart, line, index),
				width: chart.referenceLabelWidth(text),
				orientation: category ? crossOrientation(chart.orientation) : undefined,
				unlabeled: !shown,
				cut: (room: number) => {
					const short = chart.referenceLabelCut(text, room)

					return short && chart.referenceLabelWidth(short)
				},
			}
		}),
		chart.orientation,
		chart.plot,
		space,
	)

	return placed.map((label, index) => {
		if (!label) return null

		const text = parts[index] ?? { lead: '', tail: '' }

		const line = reference[index]

		// A cut label draws the cut that its width holds. A value rule then keeps
		// its tooltip and its keyboard stop, which read the whole label. A bare
		// value stands in for a tick, so its rule keeps them too: they read the
		// label and the description of the rule.
		const cut = Boolean(label.cut) && line !== undefined && !isCategoryReference(line)

		return {
			...label,
			parts: (label.cut && chart.referenceLabelCut(text, label.width)) || text,
			hover: hoversValue(line) || cut || (line !== undefined && showsBareValue(line, modes)),
		}
	})
}

/**
 * A labeled value rule that reads its value on hover, not on its standing
 * label (`valueDisplay: 'hover'`). @internal
 */
function hoversValue(line: ChartReferenceLine | undefined): boolean {
	return (
		line !== undefined &&
		!isCategoryReference(line) &&
		Boolean(line.label) &&
		line.valueDisplay === 'hover'
	)
}

/**
 * The keyboard stops of the reference rules: each rule's position, or `null`
 * for a rule that carries a standing label ({@link placeReferenceLabels}). A
 * labeled rule reads its value without the rove, so it leaves the value-axis
 * roving as it leaves the hover tooltip. A rule whose label found no free spot,
 * or whose label sets `hover` ({@link StandingReferenceLabel}), keeps both.
 *
 * @internal
 */
export function referenceStops(
	labels: (StandingReferenceLabel | null)[] | undefined,
	positions: (number | null)[],
): (number | null)[] {
	return labels
		? positions.map((at, index) => {
				const label = labels[index]

				return label && !label.hover ? null : at
			})
		: positions
}

/** Props for {@link ReferenceRule}. @internal */
type ReferenceRuleProps = {
	line: ChartReferenceLine
	/** The rule's position in the `reference` array: its identity to the keyboard emphasis. */
	index: number
	/** The rule's paint, resolved once for the stroke, the label, and the tooltip swatch. */
	paint: PlotPaint
	/** The two endpoints of the drawn rule. */
	points: RulePoints
	orientation: ChartOrientation
	format: (value: number) => string
	/** The mount slide-in transform from {@link referenceRise}, or `null` when the chart is static. */
	rise: ReturnType<typeof referenceRise> | null
	/**
	 * The placed standing label of the rule ({@link placeReferenceLabels}),
	 * which {@link ReferenceLabel} draws in place of the hover tooltip. The rule
	 * then floats no surface, and the caller drops its keyboard stop and its
	 * pointer, unless its value reads on hover (`label.hover`). `null`
	 * when the mode is off, or when the label found no free spot.
	 */
	label: StandingReferenceLabel | null
	/**
	 * The `stroke-dasharray` of the rule: its dashes between its breaks
	 * ({@link ruleBreaks}), or `undefined` for a solid rule with no break.
	 */
	dashes: number[] | undefined
}

/** The two endpoints of a rule's drawn line, in `viewBox` user units. @internal */
type RulePoints = { x1: number; y1: number; x2: number; y2: number }

/** The half length of the hole that a point marker cuts in a rule: its reach and the gap. @internal */
const POINT_BREAK = MARKER_REACH + LABEL_GAP

/**
 * The point markers that sit on a rule from `from` to `to`: each marker whose
 * hole ({@link POINT_BREAK}) meets the stroke. The rule breaks around each of
 * them, so its dash stops short of the point and does not cross it. A rule is
 * straight along one axis, so the distance to it is the distance across that
 * axis, measured only where the marker is along the rule.
 *
 * @internal
 */
export function pointsOnRule(points: readonly Vec[], from: Vec, to: Vec): Vec[] {
	const reach = POINT_BREAK + REFERENCE_STROKE_WIDTH / 2

	const [x0, x1] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]

	const [y0, y1] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]

	return points.filter((point) => {
		const dx = Math.max(x0 - point.x, 0, point.x - x1)

		const dy = Math.max(y0 - point.y, 0, point.y - y1)

		return Math.hypot(dx, dy) < reach
	})
}

/** The span of a label's text along the x axis, from where it anchors. @internal */
function textSpan(label: PlacedReferenceLabel): { x0: number; x1: number } {
	if (label.anchor === 'end') return { x0: label.x - label.width, x1: label.x }

	if (label.anchor === 'start') return { x0: label.x, x1: label.x + label.width }

	return { x0: label.x - label.width / 2, x1: label.x + label.width / 2 }
}

/**
 * The breaks of a rule from `from` to `to`, as spans from its start. A rule
 * breaks for each standing label in `labels` that it crosses or comes nearer to
 * than {@link LABEL_GAP}, not only for its own. Thus no dash shows through,
 * or runs along, a label that another rule passes under. It
 * also breaks around each point marker in `points` that sits on it
 * ({@link pointsOnRule}), {@link POINT_BREAK} to each side of the marker
 * along the rule, and for each box of `texts` that it crosses or comes
 * nearer to than the gap: the bar values (`RULE_BREAKS` of
 * `chart-geometry/occupancy.ts`). Each break
 * clears its label, its text, or its marker by {@link LABEL_GAP} on each side.
 * A label text runs horizontally: a horizontal rule breaks for the measured
 * width of the text, and a vertical rule for the height of the label. A box of
 * `texts` breaks the rule for its own extent.
 *
 * @internal
 */
export function ruleBreaks(
	from: Vec,
	to: Vec,
	labels: readonly PlacedReferenceLabel[],
	points: readonly Vec[],
	texts: readonly LabelBox[] = [],
): RuleBreak[] {
	const across = from.x === to.x

	// The position along the rule, and across it, of a point of the plot.
	const along = (x: number, y: number) => (across ? y - from.y : x - from.x)

	const [x0, x1] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]

	const [y0, y1] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]

	// A label that comes nearer to the rule than the gap also breaks it, so that a
	// close rule does not run along the glyphs of its neighbor's label.
	const near = (box: LabelBox) =>
		box.x0 - LABEL_GAP <= x1 &&
		x0 <= box.x1 + LABEL_GAP &&
		box.y0 - LABEL_GAP <= y1 &&
		y0 <= box.y1 + LABEL_GAP

	const crossed = labels.filter(({ box }) => near(box))

	const labelBreaks = crossed.map((label): RuleBreak => {
		if (across) {
			return {
				from: along(0, label.box.y0) - LABEL_GAP,
				to: along(0, label.box.y1) + LABEL_GAP,
			}
		}

		const span = textSpan(label)

		return { from: along(span.x0, 0) - LABEL_GAP, to: along(span.x1, 0) + LABEL_GAP }
	})

	const textBreaks = texts
		.filter(near)
		.map(
			(box): RuleBreak =>
				across
					? { from: along(0, box.y0) - LABEL_GAP, to: along(0, box.y1) + LABEL_GAP }
					: { from: along(box.x0, 0) - LABEL_GAP, to: along(box.x1, 0) + LABEL_GAP },
		)

	// A hole of one length for each marker on the rule, wherever it sits across
	// the rule, so each end of the hole follows the size of the plot as the
	// marker does (the prepaint fits it).
	const pointBreaks = pointsOnRule(points, from, to).map((point): RuleBreak => {
		const at = along(point.x, point.y)

		return { from: at - POINT_BREAK, to: at + POINT_BREAK }
	})

	return [...labelBreaks, ...textBreaks, ...pointBreaks]
}

/**
 * A dash pattern as `stroke-dasharray` text, to three decimals. Each end rounds
 * from the start of the rule, not each length alone, so the rounding does not
 * add up along the rule, and each break keeps its place. @internal
 */
function roundDashes(dashes: readonly number[]): string {
	let at = 0

	return dashes
		.map((length) => {
			const from = round(at)

			at += length

			return round(round(at) - from)
		})
		.join(' ')
}

/**
 * The dashed value-axis rule itself, shared by the three renderings: a named
 * slot's stroke class, or a raw hex / `oklch()` color inline. Never takes the
 * pointer: the hover rendering lays its own transparent hit line over this.
 * The rule draws its dashes between its breaks from one computed
 * `stroke-dasharray` ({@link ruleDashArray}), so each piece starts on a full
 * dash, and no dash crosses a break.
 * @internal
 */
function ReferenceRuleStroke({
	paint,
	points,
	dashes,
}: Pick<ReferenceRuleProps, 'paint' | 'points' | 'dashes'>) {
	const color = rawColor(paint)

	return (
		<line
			{...points}
			strokeWidth={REFERENCE_STROKE_WIDTH}
			strokeDasharray={dashes && roundDashes(dashes)}
			className={strokeClass(paint)}
			style={color ? { stroke: color } : undefined}
			pointerEvents="none"
		/>
	)
}

/**
 * The mount slide-in of a rule: its content in a `m.g` that rises from the
 * baseline, or the content as is on a static chart. The rule, its hit line, and
 * its label ride it as one. A rule toggled off through its legend chip runs the
 * rise in reverse and fades as it falls ({@link REFERENCE_FALL}). @internal
 */
function RuleRise({ rise, children }: { rise: ReferenceRuleProps['rise']; children: ReactNode }) {
	// The server cannot read the preference, so it renders the rule at its value.
	const still = usePrefersReducedMotion()

	const entry = useChartMarkEntry()

	return rise ? (
		<m.g
			{...rise}
			{...(entry === 'css' ? ruleEntry(rise) : null)}
			// A first rule mounts at its value, and the CSS of its entry window plays its rise.
			initial={mountsAtRest(entry, still) ? false : rise.initial}
			// `MotionConfig reducedMotion` does not skip opacity, so a reduced-motion
			// preference drops the exit, and the rule leaves at once.
			exit={still ? undefined : { ...rise.initial, opacity: 0, transition: REFERENCE_FALL }}
			transition={REFERENCE_RISE}
		>
			{children}
		</m.g>
	) : (
		children
	)
}

/**
 * The CSS entry of a first rule: the rise from its offset to its value, which
 * the rule gives as `--chart-rise`. @internal
 */
function ruleEntry(rise: NonNullable<ReferenceRuleProps['rise']>) {
	const { transition, from } = k.entry.reference.rise

	const vertical = 'y' in rise.initial

	const offset = vertical ? rise.initial.y : rise.initial.x

	return {
		className: cn(transition, vertical ? from.vertical : from.horizontal),
		style: { '--chart-rise': `${offset}px` } as CSSProperties,
	}
}

/**
 * The labeled rendering: the rule alone, with no tooltip. Its standing label
 * draws in the label layer over every rule ({@link ReferenceLabel}). The label
 * reads what pointing would, so the rule drops the hover path (and the caller
 * drops its keyboard stop). A category rule still takes the pointer through the
 * hit area, and the readout of its category reads it. The spark tier draws a
 * rule this way too, with no label: spark removes the interaction, not the
 * drawing, and the frame keeps the emphasis empty there.
 *
 * @internal
 */
function LabeledReferenceRule(props: ReferenceRuleProps) {
	const { index, rise } = props

	const { emphasizedReferences } = useChartEmphasis()

	// A rule outside the emphasis recedes, and its label recedes with it.
	const receded = ruleRecedes(emphasizedReferences, index)

	return (
		<g data-slot="chart-reference-line" pointerEvents="none" className={seriesGroupClass(receded)}>
			<RuleRise rise={rise}>
				<ReferenceRuleStroke {...props} />
			</RuleRise>
		</g>
	)
}

/**
 * The standing label of a rule, on the rule, which breaks for it. The name is
 * inked to match the rule: a slot through its fill class, or a raw color
 * inline. The value of a value rule follows the name, one weight lighter, in
 * the same ink or in its `valueColor` ({@link ReferenceLabelGlyphs}). It
 * recedes with its rule and rides the same mount rise, so rule and label
 * reveal as one. It draws in a layer over every rule, so its halo clears a
 * neighboring rule that crosses it. A cut label floats the whole readout of
 * its rule in a {@link Tooltip} on hover ({@link ReferenceReadout}).
 *
 * @internal
 */
function ReferenceLabel({
	index,
	paint,
	rise,
	label,
	line,
	format,
	orientation,
}: Pick<ReferenceRuleProps, 'index' | 'paint' | 'rise' | 'line' | 'format' | 'orientation'> & {
	label: StandingReferenceLabel
}) {
	const { emphasizedReferences } = useChartEmphasis()

	const color = rawColor(paint)

	const receded = ruleRecedes(emphasizedReferences, index)

	const text = (
		<text
			data-slot="chart-reference-label"
			data-cut={dataAttr(Boolean(label.cut))}
			x={label.x}
			y={label.y}
			textAnchor={label.anchor}
			dominantBaseline="central"
			className={cn(k.mark.label, inkClass(paint))}
			style={color ? { fill: color } : undefined}
		>
			<ReferenceLabelGlyphs
				parts={label.parts}
				valuePaint={line.valueColor === undefined ? undefined : resolvePaint(line.valueColor)}
			/>
		</text>
	)

	return (
		<g pointerEvents="none" className={seriesGroupClass(receded)}>
			<RuleRise rise={rise}>
				{label.cut ? (
					// A cut label floats its whole readout on hover. Its box takes the
					// pointer, so the gaps between the glyphs do too.
					<Tooltip placement="top" delay={0}>
						<TooltipTrigger>
							<g data-slot="chart-reference-label-target">
								<rect
									x={label.box.x0}
									y={label.box.y0}
									width={label.box.x1 - label.box.x0}
									height={label.box.y1 - label.box.y0}
									fill="transparent"
									pointerEvents="all"
								/>

								{text}
							</g>
						</TooltipTrigger>

						<TooltipContent size="sm">
							<ReferenceReadout
								line={line}
								paint={paint}
								format={format}
								orientation={orientation}
							/>
						</TooltipContent>
					</Tooltip>
				) : (
					text
				)}
			</RuleRise>
		</g>
	)
}

/**
 * Whether a rule recedes: a rule emphasis holds ({@link ChartEmphasis}), and
 * the rule is outside it.
 *
 * @internal
 */
function ruleRecedes(emphasized: readonly number[] | null, index: number): boolean {
	return emphasized !== null && !emphasized.includes(index)
}

/** What {@link ReferenceReadout} reads of a rule. @internal */
type RuleReadout = Pick<ReferenceRuleProps, 'line' | 'paint' | 'format' | 'orientation'>

/** The readout of each drawn rule, by its index in the `reference` prop. @internal */
type RuleReadouts = ReadonlyMap<number, RuleReadout>

/**
 * The readout of a rule in its tooltip, in the {@link ReadoutRow} that the
 * category readout gives a rule too: the key of the rule, then the value of a
 * value rule and its label, or the label of a category rule. The description
 * follows. The text wraps inside the width cap of the tooltip. The key runs in
 * the direction of the rule ({@link ruleOrientation}). It is `aria-hidden`,
 * since {@link ChartReferenceList} carries the parity.
 *
 * @internal
 */
function ReferenceReadout({
	line,
	paint,
	format,
	orientation,
}: Pick<ReferenceRuleProps, 'line' | 'paint' | 'format' | 'orientation'>) {
	const color = rawColor(paint)

	const category = isCategoryReference(line)

	// The value rule leads with its value, as a series row does. A category rule
	// leads with its label, as its note in the category readout does.
	const lead = category ? line.label : format(line.value)

	const rest = [category ? undefined : line.label, line.description].filter(Boolean).join(' ')

	return (
		<ReadoutRow
			aria-hidden="true"
			swatch={
				// The same key as the legend chip of the rule, which keeps the hue of the
				// rule under forced colors.
				<ReadoutSwatch
					data-slot="chart-reference-swatch"
					shape="line"
					dashed={line.dashed !== false}
					orientation={ruleOrientation(line, orientation)}
					className={textClass(paint)}
					color={color}
				/>
			}
			value={lead}
			label={rest || undefined}
		/>
	)
}

/**
 * The hover rendering: the dashed rule, wrapped in the design-system
 * {@link Tooltip} so pointing it floats a label-and-value readout. The rule
 * takes no pointer of its own. The hit area of the chart resolves it with the
 * lines in one hit test ({@link thinMarksAt}), so the pointer never jumps
 * between two layers that each hold their own state. In reach with the data,
 * the rule reads as a row of the category readout. In reach with value rules
 * alone, the tooltip of the first of them opens and reads each of them. The
 * trigger sits inside the `aria-hidden` plot, so the readout is a pointer
 * enhancement; {@link ChartReferenceList} carries the parity.
 *
 * The keyboard reaches the rule the same way. Parking the roving cursor here
 * opens the same tooltip, so focusing a rule reads exactly like hovering it.
 * The marks recede, and the readout floats.
 *
 * A touch reads nothing from the rule, as it reads nothing from the marks
 * ({@link useChartPointer}). A tap or a hold recedes no mark and floats no
 * readout.
 *
 * @internal
 */
function HoverReferenceRule(
	props: ReferenceRuleProps & { line: ChartReferenceValue; readouts: RuleReadouts },
) {
	const { line, index, paint, orientation, format, rise, readouts } = props

	const { activeReference, pointed, emphasizedReferences } = useChartEmphasis()

	const focused = activeReference === index

	// A pointer on value rules alone opens the tooltip of its first rule, which
	// reads each of its rules. A pointer on the data reads them in the readout of
	// the category.
	const leads = pointed !== null && !pointed.data && pointed.rules[0] === index

	// An emphasis elsewhere recedes this rule, the way the data marks recede, so
	// the rules that the emphasis holds read clear of the rest.
	const receded = ruleRecedes(emphasizedReferences, index)

	return (
		<Tooltip
			placement={orientation === 'vertical' ? 'top' : 'right'}
			delay={0}
			open={focused || leads}
		>
			<TooltipTrigger>
				<g
					data-slot="chart-reference-line"
					data-focused={dataAttr(focused)}
					className={seriesGroupClass(receded)}
					pointerEvents="none"
				>
					<RuleRise rise={rise}>
						<ReferenceRuleStroke {...props} />
					</RuleRise>
				</g>
			</TooltipTrigger>

			<TooltipContent size="sm">
				{leads ? (
					<div className="space-y-0.5">
						{pointed.rules.map((rule) => {
							const readout = readouts.get(rule)

							return readout ? <ReferenceReadout key={rule} {...readout} /> : null
						})}
					</div>
				) : (
					<ReferenceReadout line={line} paint={paint} format={format} orientation={orientation} />
				)}
			</TooltipContent>
		</Tooltip>
	)
}

/**
 * One reference rule, in one of two renderings:
 *
 * - The standing {@link LabeledReferenceRule} at the spark tier, read through
 *   {@link ChartTierContext} so the frame decides and no chart gates it. Also
 *   under `labels`, and for each category rule.
 * - The interactive {@link HoverReferenceRule} otherwise.
 *
 * Both draw the same dashed rule; they differ only in whether the value reads
 * from nothing, a fixed label, or a hover-and-keyboard tooltip.
 *
 * @internal
 */
function ReferenceRule({ readouts, ...props }: ReferenceRuleProps & { readouts: RuleReadouts }) {
	const spark = useChartTier() === 'spark'

	const { line } = props

	// A spark rule and a category rule float no tooltip: the readout of its
	// category reads a category rule. A labeled rule whose label sets `hover`
	// keeps its tooltip.
	return spark || (props.label && !props.label.hover) || isCategoryReference(line) ? (
		<LabeledReferenceRule {...props} />
	) : (
		<HoverReferenceRule {...props} line={line} readouts={readouts} />
	)
}

/**
 * The presence of the rules on an animated chart, so a rule toggled off plays
 * its exit. A static chart removes the rule at once. No rule animates its
 * layout, so the presence keeps one context value through a render. @internal
 */
function RulePresence({
	animate,
	onExitComplete,
	children,
}: {
	animate: boolean
	onExitComplete?: () => void
	children: ReactNode
}) {
	return animate ? (
		<AnimatePresence presenceAffectsLayout={false} onExitComplete={onExitComplete}>
			{children}
		</AnimatePresence>
	) : (
		children
	)
}

/**
 * The span of one drawn reference rule: its index in the `reference` prop, its
 * position on its axis, and its two ends.
 *
 * @internal
 */
export type ReferenceSpan = {
	index: number
	line: ChartReferenceLine
	at: number
	from: Vec
	to: Vec
}

/**
 * The span of each reference rule that draws. A category rule spans the value
 * axis at its band, which is the value rule of the other facing. A rule that
 * the chart holds `null` for, or whose scale never resolved, draws nothing,
 * but keeps its index, so a shown rule's emphasis still keys off its own
 * `reference` index. The measured rules and the prepaint read the same spans.
 *
 * @internal
 */
export function referenceSpans(
	chart: ChartReferenceFrame,
	reference: readonly ChartReferenceLine[],
): ReferenceSpan[] {
	const { plot, orientation } = chart

	return reference.flatMap((line, index): ReferenceSpan[] => {
		const category = isCategoryReference(line)

		const scale = line.axis === 'y2' ? chart.value2Scale : chart.valueScale

		const at = rulePosition(chart, line, index)

		if ((!category && !scale) || at === null) return []

		const { from, to } = valueRule(category ? crossOrientation(orientation) : orientation, plot, at)

		return [{ index, line, at, from, to }]
	})
}

/** The paint of a rule: its color, or the default reference color. @internal */
export function referencePaint(line: ChartReferenceLine): PlotPaint {
	return resolvePaint(line.color ?? DEFAULT_REFERENCE_COLOR)
}

/**
 * Reference lines at fixed values, drawn across the band axis. Each rule sits at
 * the value-axis position that the chart projected for it, as a grid line of
 * {@link ChartGridLines} does, but over the marks instead of under them. A
 * target or threshold therefore reads against the data, rather than hiding
 * behind it. Each rule
 * floats its value and label from a {@link Tooltip} on hover, or (under
 * `labels`) carries them in a standing label on it. A rule breaks for its
 * standing label and around each point marker in `points` that sits on it.
 *
 * @remarks Self-gating. A chart mounts it unconditionally, and it draws nothing
 * until both a scale and reference lines exist. The gate therefore lives here
 * instead of at every call site. The rules take no pointer of their own: the
 * hit area of the chart resolves them with the lines ({@link thinMarksAt}). Under `animate` each rule rises along the
 * value axis from the baseline to its value ({@link referenceRise}). A
 * {@link MotionRoot} around it settles it at rest for a reduced-motion
 * preference. Under `labels` each rule carries a standing label on it
 * and drops the hover tooltip: the `labels.references` mode, or the value
 * alone of a rule on a value axis that draws no tick labels. The chart
 * places the labels ({@link placeReferenceLabels}), so no two overlap. A rule
 * whose label finds no free spot, or whose label sets `hover`, keeps the hover
 * tooltip. At the spark
 * tier each rule sheds its tooltip and label to the bare dashed
 * stroke. That tier is read through {@link ChartTierContext}, over either mode.
 * A sparkline is read-only, so the rules keep their ink and give up the pointer.
 * @internal
 */
export function ChartReferenceLines({
	chart,
	reference,
	animate = false,
	labels,
	points = [],
	texts,
	onExitComplete,
}: ChartReferenceLinesProps) {
	// The rules enter apart from the marks, so the group holds its own window.
	const { entry, props: entryProps } = useChartEntryWindow(animate)

	if (!reference || reference.length === 0) return null

	const { orientation } = chart

	const keys = ruleKeys(reference)

	const rules = referenceSpans(chart, reference).map(
		({
			index,
			line,
			at,
			from,
			to,
		}): Omit<ReferenceRuleProps, 'dashes'> & {
			key: string
			from: Vec
			to: Vec
		} => {
			const axis = line.axis ?? 'y'

			const scale = axis === 'y2' ? chart.value2Scale : chart.valueScale

			// The zero line each value rule reveals from: the baseline the bars grow
			// from, on the rule's own axis. `map` clamps into the scale's range, so zero
			// lands on the plot even off-domain. Revealing from here points every
			// rule the way its value does, as the bar that would reach it grows. A
			// category rule has no value to grow to, so it stands at once.
			const rise =
				animate && scale && !isCategoryReference(line)
					? referenceRise(orientation, scale.map(0) - at)
					: null

			const format = (value: number) => chart.formatAxisValue(value, axis)

			return {
				key: keys[index] ?? String(index),
				from,
				to,
				line,
				index,
				paint: referencePaint(line),
				points: { x1: from.x, y1: from.y, x2: to.x, y2: to.y },
				orientation,
				format,
				rise,
				label: labels?.[index] ?? null,
			}
		},
	)

	// Every standing label, so each rule breaks for each label that it crosses.
	const placed = rules.flatMap(({ label }) => (label ? [label] : []))

	// The readout of each drawn rule, so the tooltip of a rule reads each rule that
	// the pointer emphasizes with it.
	const readouts: RuleReadouts = new Map(
		rules.map(({ index, line, paint, format, orientation: facing }) => [
			index,
			{ line, paint, format, orientation: facing },
		]),
	)

	// The labels draw after every rule, so no rule paints over a label's halo. A
	// rule toggled off leaves its presence as it last drew, and plays its exit there.
	// A label falls with its rule, so the exit of the rules lands both.
	const group = (
		<g data-slot="chart-reference-lines" {...entryProps}>
			<RulePresence
				animate={animate}
				onExitComplete={
					onExitComplete && (() => onExitComplete(reference.map((_, index) => index)))
				}
			>
				{rules.map(({ key, from, to, ...rule }) => (
					<ReferenceRule
						key={key}
						{...rule}
						readouts={readouts}
						dashes={ruleDashArray(
							Math.hypot(to.x - from.x, to.y - from.y),
							ruleBreaks(from, to, placed, points, texts),
							rule.line.dashed !== false,
						)}
					/>
				))}
			</RulePresence>

			<RulePresence animate={animate}>
				{rules.map(({ key, ...rule }) =>
					rule.label ? <ReferenceLabel key={key} {...rule} label={rule.label} /> : null,
				)}
			</RulePresence>
		</g>
	)

	return animate ? (
		<ChartMarkEntryContext value={entry}>
			<MotionRoot>{group}</MotionRoot>
		</ChartMarkEntryContext>
	) : (
		group
	)
}

/** Props for {@link ChartReferenceList}. @internal */
export type ChartReferenceListProps = {
	reference: ChartReferenceLine[] | undefined
	/** Formats each rule's value with its axis's formatter. */
	format: ReferenceFormat
	/** Writes a category as the band axis does. */
	formatCategory?: (category: string) => string
	/**
	 * Reference indexes toggled off through their legend chips. They are dropped
	 * from the parity, so it reads the rules the plot still draws. That is the way
	 * the data table follows the visible series. Empty by default.
	 */
	hidden?: ReadonlySet<number>
}

/**
 * The reference lines' visually-hidden parity: each rule's label and value in
 * plain markup outside the `role="img"` region. Assistive tech therefore reads
 * them without the pointer. The hover tooltip stays an enhancement, the same
 * contract as the data table. A rule toggled off through its chip drops out, so
 * the parity tracks what the plot draws.
 *
 * @internal
 */
export function ChartReferenceList({
	reference,
	format,
	formatCategory,
	hidden,
}: ChartReferenceListProps) {
	const lines =
		reference?.filter(
			(line, index) =>
				(isCategoryReference(line) || Number.isFinite(line.value)) && !hidden?.has(index),
		) ?? []

	if (lines.length === 0) return null

	const keys = ruleKeys(lines)

	return (
		<ul data-slot="chart-reference-list" className="sr-only">
			{lines.map((line, index) => (
				<li key={keys[index]}>{referenceText(line, format, formatCategory)}</li>
			))}
		</ul>
	)
}
