'use client'

import { cn } from '../../../core/cn'
import { k } from '../../../recipes/kata/chart'
import { clamp } from '../../../utilities/clamp'
import { resolveOption } from '../../../utilities/resolve-option'
import type { ChartOrientation, PlotRect } from './chart-orientation'
import {
	bandCoord,
	bandExtent,
	project,
	valueCoord,
	valueExtent,
	valueRule,
} from './chart-orientation'
import { nearestValue } from './chart-snap'
import { useChartHover, useChartTier } from './context'

/**
 * The object form of a cartesian chart's hover crosshair: two rules, both on
 * unless overridden. `x` is the value rule, which marks a value, and `y` is the
 * category rule, which marks a category. A vertical chart draws the value rule
 * horizontally and the category rule vertically. `orientation="horizontal"`
 * swaps the two directions. Each defaults on, so set one `false` to draw only
 * the other (both `false` draws none). Without `snap` each rule tracks the
 * pointer exactly. With it the pair meets the nearest data point: the value
 * rule at that point's value, the category rule at its category. The tooltip
 * rides that same intersection.
 *
 * @remarks The `crosshair` prop also takes `true` as shorthand for both rules.
 */
export type ChartCrosshairOptions = {
	/**
	 * Draw the value rule: horizontal in a vertical chart, vertical in a
	 * horizontal one.
	 * @defaultValue true
	 */
	x?: boolean
	/**
	 * Draw the category rule: vertical in a vertical chart, horizontal in a
	 * horizontal one.
	 * @defaultValue true
	 */
	y?: boolean
	/**
	 * Snap the rules to the nearest data point instead of tracking the pointer.
	 * The tooltip snaps with them: it reads the nearest point anywhere in the
	 * plot, rather than only over a mark. In a multi-series chart, that point is
	 * on the line the pointer sits closest to.
	 * @defaultValue false
	 */
	snap?: boolean
}

/**
 * A crosshair with every rule resolved to a concrete boolean: what a chart
 * actually draws once the `true` shorthand and the both-on base are applied.
 * `null` stands in for a crosshair that draws nothing, letting a chart gate the
 * overlay on one truthy check.
 *
 * @internal
 */
export type ResolvedCrosshair = Required<ChartCrosshairOptions>

/** The rules of a crosshair that sets none: both rules, with no snap. */
const CROSSHAIR_DEFAULTS: ResolvedCrosshair = { x: true, y: true, snap: false }

/** The presentation of both crosshair rules, built once for every render. @internal */
const CROSSHAIR_RULE = {
	strokeWidth: 1,
	strokeDasharray: '4 4',
	shapeRendering: 'crispEdges',
	className: cn(k.axis.line),
} as const

/** Props for {@link ChartCrosshair}. @internal */
export type ChartCrosshairProps = {
	plot: PlotRect
	/** The resolved rules to draw and whether they snap. */
	crosshair: ResolvedCrosshair
	/** Band-axis center per category: the band rule's snap target. */
	bandPositions: number[]
	/** Per category, the visible series' value-axis positions: the value rule's snap targets. */
	valuePoints: number[][]
	/**
	 * Which way the value axis runs: it swaps each rule's screen direction.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
}

/**
 * Resolve the `crosshair` prop to the concrete rules a chart draws. `true` and
 * an object both start from both rules on. `x` and `y` subtract from that base,
 * so an object drops a rule only where it sets one `false`. Returns `null` when
 * nothing would draw: the prop is absent or `false`, or both rules are off. A
 * chart therefore gates the overlay on one truthy check.
 *
 * @internal
 */
export function resolveCrosshair(
	crosshair: boolean | ChartCrosshairOptions | undefined,
): ResolvedCrosshair | null {
	const rules = resolveOption(crosshair, CROSSHAIR_DEFAULTS)

	return rules && (rules.x || rules.y) ? rules : null
}

/**
 * The hover crosshair: an `x` rule across the value axis and a `y` rule down the
 * category axis. It draws whichever rules the resolved crosshair leaves on.
 * Each rule is projected through the orientation, so a horizontal chart
 * transposes both: the value rule runs vertically, the category rule
 * horizontally. Without `snap` a rule tracks the pointer exactly. With it the
 * pair meets the nearest data point: the value rule at that point's value, the
 * category rule at its band center. Both clamp to the plot rect and dash alike.
 * Reads only the hover context, so it re-renders alone, never the marks.
 *
 * Self-gating at spark through {@link ChartTierContext}: a sparkline is
 * read-only. No rule draws, even off a hover held from before a resize crossed
 * the spark boundary. A chart mounts it wherever its `crosshair` resolves, and
 * leaves the tier to the frame.
 *
 * @internal
 */
export function ChartCrosshair({
	plot,
	crosshair,
	bandPositions,
	valuePoints,
	orientation = 'vertical',
}: ChartCrosshairProps) {
	const spark = useChartTier() === 'spark'

	const { index, point } = useChartHover()

	// A pinned index can outlive the data that held it. The tooltip closes there,
	// so the crosshair draws nothing either.
	if (spark || index === null || point === null || index >= bandPositions.length) return null

	const rawValue = crosshair.snap
		? nearestValue(valuePoints[index], valueCoord(orientation, point))
		: valueCoord(orientation, point)

	const rawBand = crosshair.snap ? bandPositions[index] : bandCoord(orientation, point)

	const [valueNear, valueFar] = valueExtent(orientation, plot)

	const [bandStart, bandEnd] = bandExtent(orientation, plot)

	const value =
		rawValue === null
			? null
			: clamp(rawValue, Math.min(valueNear, valueFar), Math.max(valueNear, valueFar))

	const band =
		rawBand === undefined
			? null
			: clamp(rawBand, Math.min(bandStart, bandEnd), Math.max(bandStart, bandEnd))

	// The value rule holds its value and spans the band axis; the band rule holds
	// its band and spans the value axis. `valueRule` and `project` put each pair of
	// ends on screen.
	const valueLine = value === null ? null : valueRule(orientation, plot, value)

	const bandRule =
		band === null
			? null
			: { from: project(orientation, valueNear, band), to: project(orientation, valueFar, band) }

	return (
		<g data-slot="chart-crosshair">
			{crosshair.x && valueLine && (
				<line
					data-slot="chart-crosshair-x"
					x1={valueLine.from.x}
					y1={valueLine.from.y}
					x2={valueLine.to.x}
					y2={valueLine.to.y}
					{...CROSSHAIR_RULE}
				/>
			)}

			{crosshair.y && bandRule && (
				<line
					data-slot="chart-crosshair-y"
					x1={bandRule.from.x}
					y1={bandRule.from.y}
					x2={bandRule.to.x}
					y2={bandRule.to.y}
					{...CROSSHAIR_RULE}
				/>
			)}
		</g>
	)
}
