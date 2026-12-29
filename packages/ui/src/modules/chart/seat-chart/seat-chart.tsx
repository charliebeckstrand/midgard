'use client'

import type { ReactNode } from 'react'
import { useCallback, useMemo } from 'react'
import { useStableValue } from '../../../hooks/use-stable-value'
import { resolvePaint } from '../../../plot/color/paint'
import type { ChartSeriesColor } from '../../../plot/color/palette'
import { legendVisible, resolveLegend } from '../../../plot/legend/schema'
import { useIntl } from '../../../primitives/intl/context'
import { defineMessages } from '../../../primitives/intl/intl-messages'
import { useLocale } from '../../../providers/locale/context'
import type { AccessibleName } from '../../../types/accessible-name'
import { percentFormat, readoutFormat } from '../../../utilities/format-number'
import { once } from '../../../utilities/once'
import { sameFieldElements } from '../../../utilities/same-elements'
import { MARK_GAP } from '../engine/chart-constants'
import { ChartFrame } from '../engine/chart-frame/frame'
import { chartAspectRatio, chartFrameSizing } from '../engine/chart-frame/sizing'
import { sliceShares } from '../engine/chart-geometry/pie'
import {
	majorityMark,
	nearestSeat,
	seatExtent,
	seatGroups,
	seatHole,
	seatLayout,
	seatPointStyle,
	seatRows,
} from '../engine/chart-geometry/seat'
import { ChartHitArea, readsPointer } from '../engine/chart-hit-area'
import { ChartHole } from '../engine/chart-hole'
import { stackedLegendRows } from '../engine/chart-legend/fit-rules'
import { sliceLegendItems } from '../engine/chart-legend/items'
import { ChartLegend } from '../engine/chart-legend/legend'
import { usePrepaint } from '../engine/chart-prepaint/use-prepaint'
import { readoutCell, readoutRow } from '../engine/chart-series'
import type { ChartPolicy } from '../engine/chart-tier'
import { resolveTooltip } from '../engine/chart-tooltip'
import type { ChartMarkRef } from '../engine/context'
import { useChartFullscreen } from '../engine/context'
import type { ChartBaseProps, ChartReadout } from '../engine/types'
import type { ChartFrameBox } from '../engine/use-chart-frame-sizing'
import { useChartFrameSizing } from '../engine/use-chart-frame-sizing'
import { useChartMenuReadsMark } from '../engine/use-chart-menu'
import { markTargetAt } from '../engine/use-chart-pointer'
import { SeatChartMajority } from './seat-chart-majority'
import { SeatChartMarks } from './seat-chart-marks'
import { SeatChartPrepaint } from './seat-chart-prepaint'
import { useSeatChartMajority } from './use-seat-chart-majority'

/** One group of seats in a {@link SeatChart}, such as the seats of one party. */
export type SeatChartGroup = {
	/** The number of seats in the group. */
	seats: number
	/**
	 * The color of the seats: a palette slot, or a raw CSS color such as the
	 * hex of a party. The `color` of a cartesian series takes the same. A raw color
	 * opts the group out of the categorical palette.
	 */
	color: ChartSeriesColor
	/** The name of the group, unique in its chart: the legend, the tooltip, and the data table read it. */
	label: string
	/**
	 * Draws the seats as rings, not discs, such as seats that are not called
	 * yet. The legend key of the group is a frame, not a fill.
	 *
	 * @defaultValue false
	 */
	hollow?: boolean
}

/** The majority of a {@link SeatChart} with a label: the object form of its `majority`. */
export type SeatChartMajorityOptions = {
	/** The seats for a majority. */
	seats: number
	/**
	 * Labels the majority line with the seats to win, such as "218 to win". The
	 * label sits centered above the line. It shows only where the frame has
	 * the space above the line, clear of the seats. The frame never grows for
	 * it.
	 *
	 * @defaultValue false
	 */
	label?: boolean
}

/**
 * Props for {@link SeatChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type SeatChartProps = AccessibleName &
	Omit<
		ChartBaseProps<never>,
		| 'data'
		| 'animate'
		| 'texture'
		| 'hiddenItems'
		| 'defaultHiddenItems'
		| 'onHiddenItemsChange'
		| 'aria-label'
		| 'aria-labelledby'
	> & {
		/**
		 * The groups of seats, in order from the start of the hemicycle. The chamber
		 * holds the sum of their seats.
		 */
		groups: SeatChartGroup[]
		/**
		 * The seats for a majority. The seats part at an aisle before the seat
		 * that makes the majority, and a dashed line runs down the aisle, with the
		 * same clear space to the seats on each side and at each end. A group
		 * passes the line on the seat that makes the majority, so the line of a
		 * simple majority runs down the middle. Omit it for a chamber with no
		 * majority to read, such as the governors. Give the object form to label
		 * the line ({@link SeatChartMajorityOptions}).
		 */
		majority?: number | SeatChartMajorityOptions
		/**
		 * The number of arcs. Omit it to take the number that keeps the seats about
		 * as far apart along an arc as from one arc to the next: 4 for 50 seats, 5
		 * for 100, and 10 for 435.
		 */
		rows?: number
		/**
		 * Content in the hole of the hemicycle, above its base: a total, a stat. Content
		 * too large for the hole scales down to fit it. Content that would become too
		 * small to read does not show, and the plot keeps it as its description.
		 */
		children?: ReactNode
	}

const messages = defineMessages<{ seats: Record<never, never> }>({
	seats: {
		id: 'ui.chart.seats',
		defaultMessage: 'Seats',
		description:
			'The name of the value of each group in a seat chart, such as the seats of a party.',
	},
})

/** The ratio of the width to the height of a seat chart by default: the hemicycle with its margins. @internal */
const SEAT_ASPECT_RATIO = 2

/** The legend of a seat chart hides no group. @internal */
const NO_GROUPS: ReadonlySet<number> = new Set()

/** The legend of a seat chart is a key, so a toggle does nothing. @internal */
function ignoreToggle(_index: number): void {}

/** How far from a seat the pointer still names it, in seat radii. @internal */
const SEAT_REACH = 2.5

/**
 * The row cap of the key, or `undefined` for none. The cap keeps the legend from
 * taking the height of the plot. A plot with a pixel height gives none to the
 * legend, so its key wraps to each group.
 *
 * @internal
 */
function legendMaxRows(
	{ fill, aspect }: Pick<ChartFrameBox, 'fill' | 'aspect'>,
	{ legendRows }: Pick<ChartPolicy, 'legendRows'>,
): number | undefined {
	return fill || aspect !== undefined ? legendRows : undefined
}

/** The seats of a group as a whole count of zero or more. @internal */
function seatCount(group: SeatChartGroup): number {
	return Number.isFinite(group.seats) ? Math.max(0, Math.floor(group.seats)) : 0
}

/**
 * A seat chart: the seats of a chamber as dots on the concentric arcs of a
 * hemicycle, as a parliament draws its floor. The groups take the seats in
 * order from the start of the hemicycle, so each group reads as one block.
 * A hollow group draws rings, such as seats that are not called yet, and its
 * legend key is a frame. A dashed line down an aisle marks the `majority`,
 * with an optional label above it (`majority.label`), and `children`
 * render in the hole, as in a {@link DonutChart}. Content too large for the
 * hole scales down once it is measured, so it covers no seat.
 *
 * The chart reuses the frame of the Chart module: the legend names each group,
 * the tooltip reads the group under the pointer, and a visually-hidden data
 * table lists the seats of each group. The legend is a key, with no switches,
 * because a group that leaves would move every seat of the chamber. With a pixel
 * `height`, the key wraps to as many rows as its groups need, and the chart gets
 * taller. Else the key shares the box of the plot, and the groups that do not fit
 * open from a `+N` chip. A side legend shows them in pages. The plot is one tab
 * stop, and the arrow keys walk the groups. The context menu offers the
 * fullscreen view, the data, and the downloads.
 *
 * The first paint draws the seats, the label, and the content of the hole
 * before the width is measured, where the measured frame draws them. The
 * label takes the width of its text from the table of the font. Content too
 * large for the hole scales down, or hides, once its size is measured. A fill
 * frame (`aspectRatio={false}`) with `majority.label` draws its seats and its
 * label after the measure. The label shows by the height of the frame at each
 * width, and a fill frame does not give that height.
 *
 * @example
 * ```tsx
 * <SeatChart
 *   aria-label="House seats"
 *   groups={[
 *     { seats: 214, color: 'blue', label: 'Democrats' },
 *     { seats: 18, color: 'zinc', label: 'Not called', hollow: true },
 *     { seats: 203, color: 'red', label: 'Republicans' },
 *   ]}
 *   majority={{ seats: 218, label: true }}
 * />
 * ```
 */
export function SeatChart(props: SeatChartProps) {
	const {
		groups,
		majority: majorityProp,
		rows,
		width,
		height,
		aspectRatio,
		legend,
		tooltip,
		formatValue,
		className,
		children,
		...name
	} = props

	const { seats: majority, label: majorityLabel = false } =
		typeof majorityProp === 'object' ? majorityProp : { seats: majorityProp }

	const intl = useIntl()

	const { locale } = useLocale()

	const format = formatValue ?? readoutFormat(locale)

	const percent = percentFormat(locale)

	const resolvedLegend = resolveLegend(legend)

	const { show: showTooltip, trigger } = resolveTooltip(tooltip)

	const menuReadsMark = useChartMenuReadsMark(props.contextMenu)

	const stableGroups = useStableValue(groups, sameFieldElements)

	const counts = useMemo(() => stableGroups.map(seatCount), [stableGroups])

	const total = counts.reduce((sum, count) => sum + count, 0)

	const layout = useMemo(
		() => seatLayout(total, rows ?? seatRows(total), majority),
		[total, rows, majority],
	)

	const mark = useMemo(() => majorityMark(layout), [layout])

	const owners = useMemo(() => seatGroups(counts, total), [counts, total])

	const sizing = chartFrameSizing(
		height,
		chartAspectRatio(aspectRatio, SEAT_ASPECT_RATIO, useChartFullscreen()),
	)

	// The legend of a seat chart is a key, so no entry is switched off.
	const hasLegend = legendVisible(resolvedLegend.value, stableGroups.length, false)

	const { ref, frame, policy, aside, frameAt } = useChartFrameSizing({
		width,
		sizing,
		legend: resolvedLegend.value,
		entries: stableGroups.length,
		switchedOff: false,
		title: props.title,
		subtitle: props.subtitle,
	})

	const labels = stableGroups.map((group) => group.label)

	const paints = useMemo(
		() => stableGroups.map((group) => resolvePaint(group.color)),
		[stableGroups],
	)

	const {
		fit,
		label: markLabel,
		labelAt,
		hostRef: textHostRef,
	} = useSeatChartMajority({
		layout,
		mark,
		majority,
		label: majorityLabel,
		width: frame.width,
		height: frame.height,
	})

	const toFrame = (x: number, y: number) => ({
		x: fit.cx + x * fit.scale,
		y: fit.cy + y * fit.scale,
	})

	// The readout lists the seats of each group, built on first read.
	const seatsLabel = intl.formatMessage(messages.seats)

	const readout = useMemo(
		() =>
			stableGroups.length > 0
				? once(
						(): ChartReadout => ({
							categories: stableGroups.map((group) => group.label),
							// A seat is a disc, which keeps its hue under forced colors, so its key does too.
							rows: [
								{
									...readoutRow(
										seatsLabel,
										stableGroups.map((group) => readoutCell(seatCount(group), format)),
										paints,
									),
									inked: true,
								},
							],
						}),
					)
				: null,
		[stableGroups, paints, seatsLabel, format],
	)

	const shares = sliceShares(counts)

	// A hollow group draws rings, so its legend key is a frame, not a fill. A
	// seat is a disc, which keeps its hue under forced colors, so its key does too.
	const legendItems = hasLegend
		? sliceLegendItems(labels, paints, shares, aside, percent).map((item) => ({
				...item,
				hollow: stableGroups[item.index]?.hollow === true,
				inked: true,
			}))
		: null

	// The pointer names the group of the nearest seat, within a reach of a few
	// seat radii, so a point between two seats still reads one of them.
	const groupAt = useCallback(
		(x: number, y: number): number | null => {
			if (fit.scale <= 0) return null

			const seat = nearestSeat(
				layout.seats,
				(x - fit.cx) / fit.scale,
				(y - fit.cy) / fit.scale,
				layout.dot * SEAT_REACH,
			)

			const group = seat === null ? -1 : (owners[seat] ?? -1)

			return group < 0 ? null : group
		},
		[fit.cx, fit.cy, fit.scale, layout, owners],
	)

	const markAt = useCallback(
		(x: number, y: number): ChartMarkRef | null => {
			const group = groupAt(x, y)

			return group === null ? null : { series: group, datum: null }
		},
		[groupAt],
	)

	// One keyboard stop for each group, at its middle seat.
	const middles = counts.map((count, group) => {
		const first = owners.indexOf(group)

		const seat = count > 0 && first >= 0 ? layout.seats[first + Math.floor(count / 2)] : undefined

		return seat ? [toFrame(seat.x, seat.y)] : []
	})

	const empty = new Set(counts.flatMap((count, group) => (count > 0 ? [] : [group])))

	// The label shows at the widths where it has the space, so its prepaint reads
	// the height of the frame at each width. A free-form fill frame gives none.
	const boxAt = frameAt?.(stackedLegendRows(legendItems)) ?? null

	const prepaintLabel = labelAt &&
		boxAt && {
			text: labelAt.text,
			shownAt: (chartWidth: number) => labelAt.shownAt(chartWidth, boxAt(chartWidth).height),
		}

	const prepaint = usePrepaint(frame.width, !labelAt || prepaintLabel !== null) && (
		<SeatChartPrepaint
			layout={layout}
			owners={owners}
			groups={stableGroups}
			mark={mark}
			label={prepaintLabel}
		/>
	)

	return (
		<ChartFrame
			{...name}
			fullscreen={<SeatChart {...props} />}
			prepaint={prepaint}
			ref={ref}
			frame={frame}
			textHostRef={textHostRef}
			legend={
				legendItems && (
					<ChartLegend
						items={legendItems}
						hidden={NO_GROUPS}
						onToggle={ignoreToggle}
						placement={resolvedLegend.placement}
						panel={aside}
						maxRows={legendMaxRows(frame, policy)}
						inert
					/>
				)
			}
			legendPlacement={resolvedLegend.placement}
			readout={readout}
			hidden={empty}
			seriesCount={stableGroups.length}
			emphasizeMarks
			tooltip={showTooltip}
			focus={{
				points: middles,
				series: middles.map((stops, group) => (stops.length > 0 ? [group] : [])),
				categoryArrows: true,
			}}
			keyboardEmphasis
			className={className}
			overlay={
				children ? (
					<ChartHole
						shape="half-disc"
						anchor={seatPointStyle({ x: 0, y: 0 }, MARK_GAP, seatExtent(layout), labelAt !== null)}
						radius={frame.width > 0 && frame.height > 0 ? seatHole(layout) * fit.scale : null}
					>
						{children}
					</ChartHole>
				) : undefined
			}
		>
			<SeatChartMarks
				seats={layout.seats}
				owners={owners}
				groups={stableGroups}
				dot={layout.dot}
				fit={fit}
			/>

			{mark && <SeatChartMajority mark={mark} fit={fit} label={markLabel} />}

			{readsPointer({ tooltip: showTooltip, menu: menuReadsMark }) && total > 0 && (
				<ChartHitArea
					plot={{ x: 0, y: 0, width: frame.width, height: frame.height }}
					resolve={groupAt}
					markAt={markTargetAt(markAt)}
					trigger={trigger}
					pins={() => ({ keys: labels, points: middles })}
				/>
			)}
		</ChartFrame>
	)
}
