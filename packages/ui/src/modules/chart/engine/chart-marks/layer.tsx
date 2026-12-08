'use client'

import { AnimatePresence } from 'motion/react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { usePrefersReducedMotion } from '../../../../hooks/use-prefers-reduced-motion'
import { MotionRoot } from '../../../../primitives/motion'
import * as m from '../../../../primitives/motion/motion-elements'
import { STATIC_GENERATION } from '../chart-motion'
import { seriesGroupClass } from '../chart-series'
import { useChartEmphasis } from '../context'
import { ChartMarkEntryContext, useChartEntryWindow } from '../use-chart-entry'

/** Props for {@link ChartGeneration}. @internal */
export type ChartGenerationProps = {
	/** Whether the content animates; the reveal wraps in `MotionRoot` when so. */
	animate: boolean
	/**
	 * A signature of the resolved series values ({@link seriesDataKey}). The
	 * data-change transition swaps its generation on it. A change replays the
	 * reveal out-then-in, and a resize or a legend toggle holds it steady. When it
	 * is omitted, or the chart is static, the content never replays.
	 */
	dataKey?: string
	/** The `data-slot` of the group. */
	slot: string
	/** The class of the group. */
	className?: string
	/** The pointer posture of the group; `'none'` for content that never takes the pointer. */
	pointerEvents?: 'none'
	/**
	 * The element of the group: an SVG `g`, or an HTML `div` for content that
	 * draws in HTML over the SVG.
	 * @defaultValue 'g'
	 */
	element?: 'g' | 'div'
	children: ReactNode
}

/**
 * The group that holds one generation of animated chart content: the marks, or
 * the value labels that annotate them.
 *
 * The first generation holds the entry window of the content
 * ({@link useChartEntryWindow}). In the first drawing, a mark that reads the
 * entry ({@link ChartMarkEntryContext}) enters through CSS in a chart that the
 * client mounts, and rests in a chart that the server painted. Motion enters
 * the marks of a group that mounts later. The reveal plays when
 * the content first mounts. Later geometry changes animate in place on stable
 * keys and never replay it: that is the resize path. A genuine data change
 * replays it out-then-in. The group is a `m.g` (or a `m.div`) keyed by
 * {@link ChartGenerationProps.dataKey}, in an `AnimatePresence mode="wait"`. The
 * outgoing generation runs its reverse reveal fully before the incoming
 * generation reveals the new data. Each child's `exit` target is the `initial`
 * that it drew from.
 *
 * The generation is state that advances with the data. Under a reduced-motion
 * preference a data change holds it, so the new data snaps in place. A change of
 * the preference alone never swaps it. The server render reads no reduced
 * motion, and the hydration render reads only the stored setting. A key that
 * followed the preference would swap when a reader with reduced motion
 * hydrates, and replay the reveal of a server-rendered chart. The CSS entry
 * obeys the preference through `motion-safe:`, and a later reveal through the
 * surrounding {@link MotionRoot}. The group shows the current generation as
 * `data-generation`, for tests and debugging. Static content renders a plain
 * group.
 *
 * @internal
 */
export function ChartGeneration({
	animate,
	dataKey,
	slot,
	className,
	pointerEvents,
	element = 'g',
	children,
}: ChartGenerationProps) {
	const reducedMotion = usePrefersReducedMotion()

	const [held, setHeld] = useState(() => ({
		dataKey,
		generation: dataKey ?? STATIC_GENERATION,
		advanced: false,
	}))

	// The data changed since the last render: advance the generation, or hold it
	// under reduced motion. A set during render replaces this render at once.
	let generation = held.generation

	let advanced = held.advanced

	if (held.dataKey !== dataKey) {
		generation = reducedMotion ? held.generation : (dataKey ?? STATIC_GENERATION)

		advanced = held.advanced || generation !== held.generation

		setHeld({ dataKey, generation, advanced })
	}

	// Only the first generation opens an entry window. Motion enters each later
	// generation, after the outgoing one has left.
	const { entry, props: entryProps } = useChartEntryWindow(animate && !advanced)

	// An HTML group takes the pointer posture as a style, not as an attribute.
	const html = element === 'div' ? { style: { pointerEvents } } : null

	if (!animate) {
		return html ? (
			<div data-slot={slot} className={className} {...html}>
				{children}
			</div>
		) : (
			<g data-slot={slot} className={className} pointerEvents={pointerEvents}>
				{children}
			</g>
		)
	}

	const shared = { 'data-slot': slot, 'data-generation': generation, className, ...entryProps }

	// The entry rides inside the keyed group, so an outgoing generation keeps the
	// entry that it last drew with, and its marks do not render again as it exits.
	const content = <ChartMarkEntryContext value={entry}>{children}</ChartMarkEntryContext>

	return (
		<MotionRoot>
			{/* No mark animates its layout, so the presence keeps one context value
			    through a render. */}
			<AnimatePresence mode="wait" presenceAffectsLayout={false}>
				{html ? (
					<m.div key={generation} {...shared} {...html}>
						{content}
					</m.div>
				) : (
					<m.g key={generation} {...shared} pointerEvents={pointerEvents}>
						{content}
					</m.g>
				)}
			</AnimatePresence>
		</MotionRoot>
	)
}

/** Props for {@link ChartMarksLayer}. @internal */
export type ChartMarksLayerProps = Pick<ChartGenerationProps, 'animate' | 'dataKey' | 'children'>

/**
 * Wraps a chart's marks in the `chart-marks` group, one
 * {@link ChartGeneration}. An emphasis on rules alone recedes the whole group to
 * a quarter opacity ({@link ChartEmphasis.marksRecede}), the same focus the
 * legend applies to a series. A rule's hover therefore reads as a deliberate
 * emphasis, not a hit-target conflict with the marks under it.
 *
 * @internal
 */
export function ChartMarksLayer({ animate, dataKey, children }: ChartMarksLayerProps) {
	const { marksRecede } = useChartEmphasis()

	return (
		<ChartGeneration
			animate={animate}
			dataKey={dataKey}
			slot="chart-marks"
			className={seriesGroupClass(marksRecede)}
		>
			{children}
		</ChartGeneration>
	)
}
