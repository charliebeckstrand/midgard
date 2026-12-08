'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useRef } from 'react'
import { Badge } from '../../../components/badge'
import { Icon } from '../../../components/icon'
import { cn } from '../../../core/cn'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import * as m from '../../../primitives/motion/motion-elements'
import { k } from '../../../recipes/kata/chart'
import type { PlacedCallout } from './chart-geometry/callout'
import { ChartGeneration } from './chart-marks/layer'
import { LABEL_FADE, LABEL_FADE_STILL } from './chart-motion'
import type { ChartReferenceCallout, ChartReferenceLine } from './chart-reference'
import { isCallout } from './chart-reference'
import { seriesGroupClass } from './chart-series'
import { handOffExit, mountsAtRest, useChartMarkEntry } from './use-chart-entry'

/** Props for {@link ChartCallouts}. @internal */
export type ChartCalloutsProps = {
	callouts: readonly PlacedCallout[]
	/** The `reference` prop, which each callout reads its badge from by its index. */
	reference: readonly ChartReferenceLine[] | undefined
	/** The rows of the held selection, or `null` with none. A callout off it recedes. */
	selected: ReadonlySet<number> | null
	animate: boolean
	/** The generation signature of the marks: a data change fades the callouts out and in again. */
	dataKey?: string
}

/** The badge of one callout. @internal */
export function CalloutBadge({ line, text }: { line: ChartReferenceCallout; text: string }) {
	return (
		<Badge
			size="xs"
			radius="full"
			variant={line.variant}
			color={line.color}
			prefix={line.icon && <Icon icon={line.icon} />}
			className={cn(k.callout.badge)}
		>
			{text}
		</Badge>
	)
}

/**
 * The callouts of the {@link ChartReferenceCallout} references: each one a
 * `Badge` past the outermost mark of its category, with its label and its
 * icon. They draw in the HTML layer of the frame, over the SVG, and take no
 * pointer: the readout of the category and the visually-hidden reference list
 * carry the text.
 *
 * Each badge takes the `xs` step, so its size does not follow the density of
 * the page, as the geometry of the chart does not. Under a held selection, a
 * callout at a category off the selection recedes with the marks of that
 * category. Under `animate`, each callout fades in on the beat of the point
 * markers, after its mark grows, and it shares the {@link ChartGeneration} of
 * the marks, so a data change fades it out with them. A reduced-motion
 * preference draws it at rest.
 *
 * @internal
 */
export function ChartCallouts({
	callouts,
	reference,
	selected,
	animate,
	dataKey,
}: ChartCalloutsProps) {
	// The server cannot read the preference, so it renders the callouts at rest.
	const still = usePrefersReducedMotion()

	if (callouts.length === 0) return null

	return (
		<ChartGeneration
			animate={animate}
			dataKey={dataKey}
			slot="chart-callouts"
			element="div"
			pointerEvents="none"
		>
			{callouts.map((callout) => {
				const line = reference?.[callout.index]

				if (!line || !isCallout(line)) return null

				const [alignX, alignY] = callout.align

				const shared = {
					'data-slot': 'chart-callout',
					className: cn(
						k.callout.anchor,
						seriesGroupClass(selected !== null && !selected.has(callout.row)),
					),
					// The anchor sits on a whole pixel, as the prepaint places it, so the
					// text of the badge snaps to the same pixels before and after the measure.
					style: {
						left: Math.round(callout.x),
						top: Math.round(callout.y),
						translate: `${-100 * alignX}% ${-100 * alignY}%`,
					},
				}

				return animate ? (
					<CalloutFade key={callout.index} {...shared} still={still}>
						<CalloutBadge line={line} text={callout.text} />
					</CalloutFade>
				) : (
					<div key={callout.index} {...shared}>
						<CalloutBadge line={line} text={callout.text} />
					</div>
				)
			})}
		</ChartGeneration>
	)
}

/** Props for {@link CalloutFade}. @internal */
type CalloutFadeProps = {
	'data-slot': string
	className: string
	style: CSSProperties
	/** Whether a reduced-motion preference draws the callout at rest. */
	still: boolean
	children: ReactNode
}

/**
 * The anchor of an animated callout, which fades on the beat of the point
 * markers. It reads the entry of its generation, so a first callout mounts at
 * rest, and the CSS of its entry window fades it in.
 *
 * @internal
 */
function CalloutFade({ 'data-slot': slot, className, style, still, children }: CalloutFadeProps) {
	const entry = useChartMarkEntry()

	const anchor = useRef<HTMLDivElement>(null)

	return (
		<m.div
			ref={anchor}
			data-slot={slot}
			style={style}
			className={cn(className, entry === 'css' && k.entry.label.fade)}
			{...(mountsAtRest(entry, still) ? LABEL_FADE_STILL : LABEL_FADE)}
			variants={{ exit: () => handOffExit(anchor.current, LABEL_FADE.exit) }}
			exit="exit"
		>
			{children}
		</m.div>
	)
}
