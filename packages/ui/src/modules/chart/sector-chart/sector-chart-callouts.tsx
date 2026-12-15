'use client'

import { useRef } from 'react'
import { cn } from '../../../core/cn'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import { isSparkBox } from '../../../plot/tier'
import type { FrameStep } from '../../../plot/use-plot-frame'
import * as m from '../../../primitives/motion/motion-elements'
import { k } from '../../../recipes/kata/chart'
import { sameElements } from '../../../utilities/same-elements'
import { MARK_GAP } from '../engine/chart-constants'
import type { PieCallout, PieCalloutFit, PieSlice } from '../engine/chart-geometry/pie'
import {
	CALLOUT_COLUMN,
	CALLOUT_LEADER,
	CALLOUT_LINE,
	CALLOUT_MIN_WIDTH,
	CALLOUT_NUB,
	CALLOUT_TEXT_GAP,
	pieCalloutFit,
	pieCallouts,
	pieSlices,
} from '../engine/chart-geometry/pie'
import type { ChartTextStyle, TextWidth } from '../engine/chart-text-width'
import { useChartSeriesEmphasis } from '../engine/context'
import { handOffExit, useChartMarkEntry } from '../engine/use-chart-entry'
import type { ChartTextWidth } from '../engine/use-chart-text-width'
import { sliceShares } from './sector-chart-frame'
import { LABEL_EXIT, labelFade, sliceGroupClass } from './sector-chart-marks'
import { useSliceReflowed } from './use-sector-chart-slice-reflowed'

/** A placed callout with its resolved label text. @internal */
export type CalloutLabel = PieCallout & { text: string }

/**
 * The classes of a callout label. The measurement of its width sets the same
 * classes. `whitespace-pre` keeps the space before a share, so that the share
 * measures with it.
 *
 * @internal
 */
export const CALLOUT_TEXT_CLASS = cn('font-medium whitespace-pre', k.tick)

/** The look of a callout label, which the measure of its width reads. @internal */
export const CALLOUT_TEXT_STYLE: ChartTextStyle = {
	className: CALLOUT_TEXT_CLASS,
	face: 'sm-medium',
	keepsSpaces: true,
}

/** What a callout's text reads: the slice name plus its percent share. @internal */
export type CalloutText = {
	labels: string[]
	/** Formats a `0..1` share, in the ambient locale. */
	percent: (share: number) => string
}

/**
 * One callout's text in two parts: the slice name, which a narrow column cuts,
 * and the share after it, which stays whole. `null` for a row with no slice.
 *
 * @internal
 */
export type CalloutPart = { name: string; share: string } | null

/**
 * The callout text parts of one render, indexed like the values. Each set
 * formats once. Both sets are empty when the callouts are off.
 *
 * @internal
 */
export type CalloutParts = {
	/** The parts over the whole dataset. */
	full: CalloutPart[]
	/** The parts over the visible slices, which the pie draws. It is `full` when no slice is hidden. */
	shown: CalloutPart[]
}

/** A callout pie fitted to a frame width, at a radius of at most `maxRadius`. @internal */
type CalloutFitAt = (frameWidth: number, maxRadius: number) => PieCalloutFit

/**
 * The callouts of the visible slices in one render: the texts as they draw,
 * their width, and the fit. The fit runs on each call, and the chart calls it
 * once in a render.
 *
 * @internal
 */
export type CalloutSpec = {
	/** The texts as they draw, indexed like the values. A row with no slice reads `''`. */
	shown: string[]
	/** The rendered width of a callout text. */
	textWidth: TextWidth
	/** The fit of the visible slices. */
	fit: CalloutFitAt
}

/** One callout's parts: the slice name, and its percent share after a space. @internal */
function calloutPart({ labels, percent }: CalloutText, index: number, share: number): CalloutPart {
	const name = labels[index] ?? ''

	return { name, share: name === '' ? percent(share) : ` ${percent(share)}` }
}

/** Every row's callout parts, indexed like `values`. @internal */
function formatParts(spec: CalloutText, values: (number | null)[]): CalloutPart[] {
	return sliceShares(values).map((share, index) =>
		share == null ? null : calloutPart(spec, index, share),
	)
}

/**
 * The callout text parts of one render: the whole dataset, and the visible
 * slices. The visible set reuses the whole set when no slice is hidden, so each
 * text formats once.
 *
 * @internal
 */
export function calloutParts(
	show: boolean,
	spec: CalloutText,
	values: (number | null)[],
	sliceValues: (number | null)[],
): CalloutParts {
	if (!show) return { full: [], shown: [] }

	const full = formatParts(spec, values)

	return { full, shown: sameElements(values, sliceValues) ? full : formatParts(spec, sliceValues) }
}

/** Every share text of `parts`, each once. @internal */
export function calloutShares(parts: CalloutParts): string[] {
	return [...new Set([...parts.full, ...parts.shown].flatMap((part) => (part ? [part.share] : [])))]
}

/**
 * The room of a callout name: the {@link CALLOUT_COLUMN column}, less the
 * widest share. Every share then stays whole beside its name.
 *
 * @internal
 */
export function calloutNameRoom(shares: readonly string[], shareWidth: TextWidth): number {
	const widest = shares.reduce((max, share) => Math.max(max, shareWidth(share)), 0)

	return Math.max(0, CALLOUT_COLUMN - widest)
}

/**
 * The callout spec of one render. Each visible callout draws its name as
 * `names` cuts it to its room, then its share. The width of a text is the sum
 * of the two measured parts.
 *
 * @internal
 */
export function resolveCallouts(
	parts: CalloutParts,
	sliceValues: (number | null)[],
	names: Pick<ChartTextWidth, 'fit' | 'width'>,
	shareWidth: TextWidth,
): CalloutSpec {
	const widths = new Map<string, number>()

	const shown = parts.shown.map((part) => {
		if (!part) return ''

		const text = `${names.fit(part.name)}${part.share}`

		widths.set(text, names.width(part.name) + shareWidth(part.share))

		return text
	})

	const textWidth: TextWidth = (text) => widths.get(text) ?? 0

	return {
		shown,
		textWidth,
		fit: (frameWidth, maxRadius) =>
			pieCalloutFit({ values: sliceValues, texts: shown, textWidth, frameWidth, maxRadius }),
	}
}

/**
 * The margins of a callout pie from {@link CALLOUT_MIN_WIDTH} px wide and up:
 * the leader, the nub, the gap before a label, and the
 * {@link CALLOUT_COLUMN column} on each side, and the leader band above and
 * below. No text width enters them, so the box is the same on the server and in
 * the browser. A narrower pie keeps the plain gap.
 *
 * @internal
 */
export const CALLOUT_FRAME: FrameStep = {
	from: CALLOUT_MIN_WIDTH,
	hMargin: CALLOUT_LEADER + CALLOUT_NUB + CALLOUT_TEXT_GAP + CALLOUT_COLUMN,
	vMargin: CALLOUT_LEADER + CALLOUT_LINE,
}

/**
 * Whether the callouts draw in a box. They are off below
 * {@link CALLOUT_MIN_WIDTH}, where the columns would cut most names, and where
 * the box reads spark. The chart then draws a bare pie that fills the box with
 * the plain gap, and the legend names the slices. The box does not depend on
 * the slices, so a toggled slice never flips the labels on or off.
 *
 * @internal
 */
function calloutsShown(show: boolean, frameWidth: number, frameHeight: number): boolean {
	return show && frameWidth >= CALLOUT_MIN_WIDTH && !isSparkBox(frameWidth, frameHeight)
}

/**
 * The pie's resolved radius and center: the tight, asymmetric callout fit, at
 * most `maxRadius`. The frame height sets that cap. Under the cap, the radius
 * still fits the frame width, and the pie centers between the room that its
 * callouts leave on each side. Without callouts, it is centered at the plain
 * gap, the way every chart frame defaults to.
 *
 * @internal
 */
function resolveFit(
	show: boolean,
	spec: CalloutSpec,
	frameWidth: number,
	maxRadius: number,
): PieCalloutFit {
	if (!show) {
		return { radius: Math.min(frameWidth / 2 - MARK_GAP * 2, maxRadius), cx: frameWidth / 2 }
	}

	return spec.fit(frameWidth, maxRadius)
}

/** Places the callouts around the pie, each with the text of its visible slice. @internal */
function buildCallouts(
	spec: CalloutSpec,
	slices: PieSlice[],
	center: { x: number; y: number },
	radius: number,
	frameHeight: number,
): CalloutLabel[] {
	return pieCallouts(slices, {
		cx: center.x,
		cy: center.y,
		radius,
		top: CALLOUT_LINE,
		bottom: frameHeight - CALLOUT_LINE,
	}).map((placed) => ({ ...placed, text: spec.shown[placed.index] ?? '' }))
}

/** What {@link pieLayout} lays out: the slices and the callouts of the visible rows. @internal */
export type PieLayoutInput = {
	/** Whether the chart has callouts. */
	show: boolean
	spec: CalloutSpec
	/** The value of each row, or `null` for a row that takes no slice. */
	values: (number | null)[]
	/** Hole radius as a fraction of the outer radius. */
	innerRatio: number
}

/** The drawing of a pie in one box. @internal */
export type PieLayout = {
	radius: number
	innerRadius: number
	center: { x: number; y: number }
	slices: PieSlice[]
	/** The callouts that draw in the box, or none. */
	callouts: CalloutLabel[]
}

/**
 * The drawing of a pie in a box of `frameWidth` by `frameHeight`: its fit,
 * its slices, and its callouts. The measured chart and the prepaint each read
 * it, so the two draw one layout.
 *
 * @internal
 */
export function pieLayout(
	{ show, spec, values, innerRatio }: PieLayoutInput,
	frameWidth: number,
	frameHeight: number,
): PieLayout {
	const drawCallouts = calloutsShown(show, frameWidth, frameHeight)

	// A dropped callout returns the pie to the plain gap all round, so it fills the
	// box rather than holding the taller callout band's margin.
	const vMargin = drawCallouts ? CALLOUT_FRAME.vMargin : MARK_GAP * 2

	const fit = resolveFit(drawCallouts, spec, frameWidth, frameHeight / 2 - vMargin)

	const radius = Math.max(0, fit.radius)

	const innerRadius = radius * innerRatio

	const center = { x: fit.cx, y: frameHeight / 2 }

	const slices =
		radius > 0
			? pieSlices(values, { cx: center.x, cy: center.y, radius, innerRadius, pad: MARK_GAP })
			: []

	const callouts =
		drawCallouts && radius > 0 ? buildCallouts(spec, slices, center, radius, frameHeight) : []

	return { radius, innerRadius, center, slices, callouts }
}

/** Props for {@link SectorChartCallouts}. @internal */
type SectorChartCalloutsProps = {
	items: CalloutLabel[]
	animate: boolean
	/** The held selection, or `null`; unselected callouts dim with their slices. */
	selected?: ReadonlySet<number> | null
	/** The `sliceLayout` of the drawn slices: a change fades the callouts in again. */
	layout?: string
}

/**
 * The callout labels: a muted leader from each slice out to its name and share,
 * set beside the slice. Plain SVG text on the surface (not on a fill), so it
 * takes the chrome ink and dims with its slice under legend emphasis. Under
 * `animate` each callout fades in as the sweep uncovers its slice. After a
 * legend toggle the callouts leave, and they fade in at their new places when
 * the slices stop.
 *
 * @internal
 */
export function SectorChartCallouts({
	items,
	animate,
	selected = null,
	layout = '',
}: SectorChartCalloutsProps) {
	const emphasis = useChartSeriesEmphasis()

	const still = usePrefersReducedMotion()

	const entry = useChartMarkEntry()

	const reflowed = useSliceReflowed(layout)

	// The element of each callout, which its exit reads (`handOffExit`).
	const nodes = useRef(new Map<number, SVGGElement>())

	const register = (index: number) => (element: SVGGElement | null) => {
		if (element) nodes.current.set(index, element)
		else nodes.current.delete(index)
	}

	return (
		<g data-slot="chart-callouts" pointerEvents="none">
			{items.map((item) => {
				const callout = (
					<>
						<polyline
							data-slot="chart-callout-leader"
							points={item.leader}
							fill="none"
							strokeWidth={1}
							className={cn(k.axis.line)}
						/>

						<text
							data-slot="chart-callout-label"
							x={item.x}
							y={item.y}
							textAnchor={item.anchor}
							dominantBaseline="central"
							className={CALLOUT_TEXT_CLASS}
						>
							{item.text}
						</text>
					</>
				)

				return (
					<g key={item.index} className={sliceGroupClass(emphasis, item.index, selected)}>
						{animate ? (
							<m.g
								// A new layout mounts the callout again, so it fades in at its new place.
								key={layout}
								ref={register(item.index)}
								data-slot="chart-callout"
								{...labelFade(entry, still, reflowed, item.mid)}
								variants={{ exit: () => handOffExit(nodes.current.get(item.index), LABEL_EXIT) }}
								exit="exit"
							>
								{callout}
							</m.g>
						) : (
							callout
						)}
					</g>
				)
			})}
		</g>
	)
}
