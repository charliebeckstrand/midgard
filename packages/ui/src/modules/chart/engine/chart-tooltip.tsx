'use client'

import type { RefObject } from 'react'
import { useMemo } from 'react'
import { TooltipPointer } from '../../../components/tooltip/tooltip-pointer'
import type { Vec } from '../../../plot/coords'
import { ReadoutCard, ReadoutRow, ReadoutSwatch } from '../../../plot/readout-card'
import { resolveOption } from '../../../utilities/resolve-option'
import type { ChartOrientation } from './chart-orientation'
import { bandCoord, project, valueCoord } from './chart-orientation'
import { seriesGroupClass } from './chart-series'
import type { ChartSnap } from './chart-snap'
import { nearestValue } from './chart-snap'
import type { ChartMarkRef } from './context'
import { useChartHover } from './context'
import type { ChartReadout, ChartReadoutNote, ChartReadoutSource } from './types'

/**
 * How the tooltip is summoned: `'hover'` tracks the pointer, the default.
 * `'click'` pins the readout to a click, and gives the plot a pointer cursor to
 * read as clickable. It dismisses on a second click in the same category, on
 * any series. New data, a legend toggle, or a resize can move the pinned
 * category. The readout then goes with it, and closes when nothing draws there.
 */
export type ChartTooltipTrigger = 'hover' | 'click'

/**
 * The options of the `tooltip` prop of a chart. The options keep the tooltip
 * on, and `trigger` selects how it opens. The prop also takes a boolean:
 * `true` gives the hover default, and `false` removes the tooltip.
 */
export type ChartTooltipOptions = {
	/**
	 * Whether the readout tracks the pointer (`'hover'`) or waits for a click
	 * (`'click'`).
	 * @defaultValue 'hover'
	 */
	trigger?: ChartTooltipTrigger
}

/**
 * A `tooltip` prop resolved to concrete switches: whether to mount the readout
 * and which trigger drives it. The both-on base and the `true` shorthand apply
 * here, so a chart reads one shape however the prop was written.
 *
 * @internal
 */
export type ResolvedTooltip = {
	/** Whether the readout mounts at all. */
	show: boolean
	/** How it opens once shown. */
	trigger: ChartTooltipTrigger
}

/** The options of a chart tooltip that sets none. */
const TOOLTIP_DEFAULTS: Required<ChartTooltipOptions> = { trigger: 'hover' }

/**
 * Reads the `tooltip` prop of a chart into a {@link ResolvedTooltip}. The
 * tooltip is on by default, so `undefined` and `true` give the hover default.
 * `false` removes the readout.
 *
 * @internal
 */
export function resolveTooltip(
	tooltip: boolean | ChartTooltipOptions | undefined,
): ResolvedTooltip {
	const options = resolveOption(tooltip ?? true, TOOLTIP_DEFAULTS)

	return { show: options !== null, trigger: (options ?? TOOLTIP_DEFAULTS).trigger }
}

/** Props for {@link ChartTooltip}. @internal */
export type ChartTooltipProps = {
	/**
	 * The plot region element. Its viewport rect maps the hover's frame
	 * coordinates to the client point floating-ui anchors to. The SVG starts at
	 * the origin of the region, and a frame unit is a layout pixel of it. The
	 * point therefore scales with the region under an ancestor scale or zoom.
	 */
	plotRef: RefObject<HTMLDivElement | null>
	/**
	 * The values behind the marks as a cached thunk. They materialize here only
	 * while a hover is live, so an idle chart never pays the cell formatting.
	 */
	readout: ChartReadoutSource
	/**
	 * Snap targets when the crosshair snaps. Present, the tooltip rides the
	 * snapped intersection wherever the pointer is in the plot; absent, it
	 * tracks the pointer and shows only over a mark.
	 */
	snap?: ChartSnap
	/**
	 * Which way the chart faces, so the snapped anchor projects onto the right axes.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	/**
	 * The series indices, in the order the rows must read: the marks' own visible
	 * top-to-bottom order. A stacked column thus reads its top segment first, and
	 * overlapping lines read in their drawn value order. Omitted, the rows keep
	 * the readout's series order. The readout itself is untouched, so the
	 * visually-hidden table still reads in series order.
	 */
	order?: number[]
	/**
	 * The emphasized marks, when an emphasis holds: the marks that the pointer
	 * emphasizes, or the series of the keyboard cursor or of a legend entry. The
	 * row of each of their series stays at full strength while every other series
	 * row dims, mirroring the marks; `null` (the default) reads every row
	 * equally. A row with no `index` is not a series, so it never dims.
	 */
	emphasis?: readonly ChartMarkRef[] | null
	/**
	 * The emphasized rules, when a rule emphasis holds. The note of each other
	 * rule dims, as its rule recedes; `null` (the default) dims no note.
	 */
	ruleEmphasis?: readonly number[] | null
	/**
	 * The rows of the rules that the pointer emphasizes with the data. Each reads
	 * after the series rows, at full strength, unless the category holds it as a
	 * note.
	 * @defaultValue none
	 */
	rules?: readonly ChartReadoutNote[]
}

/** No rule rows. @internal */
const NO_RULES: readonly ChartReadoutNote[] = []

/**
 * One row of a rule in a readout: the note of a category rule, or the row of a
 * value rule that the pointer emphasizes. Its key mirrors the rule: its paint,
 * its dash, and its direction.
 *
 * @internal
 */
function ChartTooltipNote({
	note,
	slot,
	receded,
}: {
	note: ChartReadoutNote
	slot: 'chart-tooltip-note' | 'chart-tooltip-rule'
	receded: boolean
}) {
	return (
		<ReadoutRow
			data-slot={slot}
			className={seriesGroupClass(receded)}
			swatch={
				<ReadoutSwatch
					shape="line"
					dashed={note.dashed}
					orientation={note.orientation}
					className={note.swatchClass}
					color={note.swatchColor}
				/>
			}
			value={note.text}
			label={note.description}
		/>
	)
}

/** The readout's rows in the caller's display order, or as they are without one. @internal */
function readoutRows(readout: ChartReadout | null, order: number[] | undefined) {
	if (readout === null) return []

	if (!order) return readout.rows

	return order.flatMap((series) => {
		const row = readout.rows.find((candidate) => candidate.index === series)

		return row ? [row] : []
	})
}

/**
 * The readout at hover `index` as one line of text, for the announcement of a
 * keyboard cursor step. It reads what the tooltip shows: the category, then
 * each row label with its value, in the display order, then the note of each
 * category reference at the category. A cursor on one series
 * reads only the row of that series, which is the row the tooltip keeps lit.
 * Returns `null` for an index past the categories.
 *
 * @internal
 */
export function describeReadout(
	readout: ChartReadout | null,
	index: number,
	series: number | null,
	order?: number[],
): string | null {
	if (readout === null || index >= readout.categories.length) return null

	const rows = readoutRows(readout, order)

	const lit = series === null ? [] : rows.filter((row) => row.index === series)

	const values = (lit.length > 0 ? lit : rows).flatMap((row) => {
		const value = row.values[index]

		if (!value) return []

		return [row.label ? `${row.label}: ${value}` : value]
	})

	const notes = (readout.notes?.[index] ?? []).map((note) =>
		note.description ? `${note.text}: ${note.description}` : note.text,
	)

	return [readout.categories[index], ...values, ...notes].filter(Boolean).join(', ')
}

/**
 * Where the readout anchors for the hover at `index`. Snapped, it is the band
 * center crossed with the value nearest `point`, projected onto the screen
 * through the orientation. Else it is `point`.
 *
 * @internal
 */
function tooltipAnchor(
	point: Vec,
	index: number,
	snap: ChartSnap | undefined,
	orientation: ChartOrientation,
): Vec {
	if (!snap) return point

	const value = valueCoord(orientation, point)

	return project(
		orientation,
		nearestValue(snap.valuePoints[index], value) ?? value,
		snap.bandPositions[index] ?? bandCoord(orientation, point),
	)
}

/** The gap in px floating-ui keeps between the anchor point and the readout. @internal */
const TRACK_OFFSET = 12

/**
 * The hover readout: one tooltip listing every series at the pointed category,
 * values leading their labels. The panel is the shared {@link TooltipPointer},
 * which drives the real Tooltip chrome from a client point. The chart
 * readout therefore wears exactly the Tooltip chrome, motion, and glass
 * adoption. `flip` / `shift` keep it inside the frame at the edges.
 *
 * Snapped, it rides the nearest point: the band center crossed with the value
 * nearest the pointer, the line it sits closest to. It reads there wherever the
 * pointer is in the plot. `placement: 'top'` centers it over that point, so the
 * snapped category is unmistakable. Off the snap it tracks the pointer and
 * shows only over a mark.
 *
 * With a series emphasized (the keyboard cursor reading one dataset), that
 * series' row stays lit while the rest dim to a quarter opacity. It is the same
 * recede the marks take, so the readout foregrounds the row the cursor is on.
 *
 * @remarks A pointer enhancement, `aria-hidden` by design: the same values ship
 * in the visually-hidden table, so nothing is gated behind hover.
 * @internal
 */
export function ChartTooltip({
	plotRef,
	readout: source,
	snap,
	orientation = 'vertical',
	order,
	emphasis = null,
	ruleEmphasis = null,
	rules = NO_RULES,
}: ChartTooltipProps) {
	const { index: hovered, point, onData } = useChartHover()

	// Materialized only while a hover is live: the thunk caches, so the first
	// pointed frame pays the build once and every later move reads it back.
	const readout = hovered === null ? null : source()

	// In the render of new data, the hover still holds the index of the old data.
	// The hit layer corrects it after that render. An index past the categories
	// reads nothing until then.
	const index =
		readout !== null && hovered !== null && hovered < readout.categories.length ? hovered : null

	// The rows read in the marks' visible order when the chart supplies one (a
	// stacked column top-first, overlapping lines in value order), looked up by
	// series index off the readout, which itself stays in series order for the
	// hidden data table. No order given, the rows keep that series order. The
	// readout is cached, so the rows hold across the moves of one hover.
	const rows = useMemo(() => readoutRows(readout, order), [readout, order])

	// The notes of the rules at the category under the pointer.
	const notes = (index !== null && readout?.notes?.[index]) || NO_RULES

	// The card holds across the moves inside one category, so a move repositions
	// the panel and renders no row.
	const card = useMemo(
		() =>
			index !== null &&
			readout !== null && (
				<ReadoutCard title={readout.categories[index]}>
					<div className="space-y-0.5">
						{rows.map((row, position) => (
							<ReadoutRow
								// Two series can share a name, so a row keys on its series.
								key={row.index ?? position}
								data-slot="chart-tooltip-row"
								// An emphasis dims each series outside it, the same recede the marks take.
								// A row with no series index names no series, so an emphasis never dims it.
								className={seriesGroupClass(
									emphasis !== null &&
										row.index !== undefined &&
										!emphasis.some((mark) => mark.series === row.index),
								)}
								swatch={
									<ReadoutSwatch
										shape={row.swatch}
										className={row.swatches?.[index]?.swatchClass ?? row.swatchClass}
										color={row.swatches?.[index]?.swatchColor ?? row.swatchColor}
										inked={row.inked}
									/>
								}
								value={row.values[index]}
								label={row.label}
							/>
						))}

						{rules
							.filter((rule) => !notes.some((note) => note.index === rule.index))
							.map((note) => (
								<ChartTooltipNote
									key={note.key}
									note={note}
									slot="chart-tooltip-rule"
									receded={false}
								/>
							))}

						{notes.map((note) => (
							<ChartTooltipNote
								key={note.key}
								note={note}
								slot="chart-tooltip-note"
								receded={ruleEmphasis !== null && !ruleEmphasis.includes(note.index)}
							/>
						))}
					</div>
				</ReadoutCard>
			),
		[index, readout, rows, notes, emphasis, ruleEmphasis, rules],
	)

	// Snapped, the anchor is the intersection: the band center crossed with the
	// value nearest the pointer, projected onto the screen through the orientation;
	// otherwise it is the pointer itself.
	const anchor =
		index !== null && point !== null ? tooltipAnchor(point, index, snap, orientation) : null

	// A snapping crosshair carries the tooltip to the nearest point, so it reads
	// anywhere in the plot; otherwise it waits for the pointer to sit on a mark.
	const open = anchor !== null && (snap != null || onData)

	// Frame coordinates map to the viewport by the plot region's own rect. The
	// pointer scales the frame point by the drawn size of the region over its
	// layout size, and adds it to the origin, so an ancestor scale or zoom keeps
	// the readout on its mark. It reads that rect when it positions the panel,
	// not here in render.
	return (
		<TooltipPointer
			open={open}
			point={anchor}
			target={index}
			originRef={plotRef}
			offset={TRACK_OFFSET}
			// `track="point"` under both triggers. A hover readout repositions on every
			// move, and the chart's hover-across-scroll rescue handles a scroll under a
			// still pointer. A pin anchors to the client point of this render, so
			// autoUpdate would re-place it at that viewport point on a window scroll,
			// off its mark. Without autoUpdate, the pin keeps its document position and
			// scrolls with the plot.
			track="point"
			size="sm"
		>
			{card}
		</TooltipPointer>
	)
}
