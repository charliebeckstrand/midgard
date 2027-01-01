'use client'

import { TooltipPointer } from '../../components/tooltip/tooltip-pointer'
import { ReadoutCard, ReadoutRow } from '../../plot/readout-card'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import { useMapHoverState } from './context'
import type { MapHoverTarget, MapOverlayTarget } from './engine/map-hover/target'
import { seriesSwatchClass } from './engine/map-legend/items'
import type { MapOverlayEntry, MapStopPart } from './engine/map-overlay/entry'
import type { MapNumberFormat } from './engine/map-overlay/readout'
import { markReadout } from './engine/map-overlay/readout'
import { targetParts } from './engine/map-overlay/selection'
import type { MapCategoryMeta } from './engine/map-region/category'
import { activeCategory, colorPaint, paintSwatch } from './engine/map-region/category'
import type { MapRegionDetail } from './engine/map-region/data'
import type { MapSwatchKey } from './engine/types'
import { MapSwatch } from './map-swatch'

/** One resolved overlay entry the tooltip can read: the entry, with the currentColor class of its color. @internal */
export type MapTooltipEntry = Pick<
	MapOverlayEntry,
	'label' | 'swatch' | 'detail' | 'stopRows' | 'getStop'
> & { swatchClass: string }

/** Props for {@link MapTooltip}. @internal */
export type MapTooltipProps = {
	/** Region display names by feature index. */
	regionNames: string[]
	/** Each region's category index, `null` where no datum matches. */
	regionCategory: (number | null)[]
	/** Each region's own formatted value (numeric mode); shown instead of the bin
	 * range. `null` in categorical mode, where the category label reads instead. */
	regionValues: (string | null)[]
	/** The detail lines of each region (`regionDetail`), `null` on a map with none. */
	regionDetails: (readonly MapRegionDetail[])[] | null
	categories: MapCategoryMeta[]
	/** Registered overlay entries by mark id. */
	entries: ReadonlyMap<string, MapTooltipEntry>
	/**
	 * What the legend holds off: the legend id of a category, and the id of each
	 * mark that a toggled-off entry silences. Their targets read as no data.
	 */
	hidden: ReadonlySet<string>
	/** Name a region no row matched, rather than staying away. See {@link MapPlatProps.nameRegions}. */
	nameRegions?: boolean
	/** Writes the position of an unnamed stop in the number format of the reader's locale. */
	formatNumber: MapNumberFormat
}

/** One detail line as text, in the order that the tooltip shows it. @internal */
export function detailText({ label, value }: MapRegionDetail): string {
	return label === undefined ? value : `${value} ${label}`
}

/** The detail lines, each with a key. Two lines of one region can have the same text. @internal */
function keyLines(detail: readonly MapRegionDetail[] = []) {
	const keys = keyByOccurrence(detail.map(detailText))

	return detail.map((line, index) => ({ key: keys[index]?.key, line }))
}

/** What the tooltip shows for the current target: a title, an optional swatch row, and the detail lines. @internal */
type MapTooltipContent = {
	title: string
	row?: { swatch: MapSwatchKey; text: string }
	detail?: readonly MapRegionDetail[]
}

/** A name-only readout, for a region carrying no value the tooltip could show. @internal */
function nameOnly(name: string | undefined, asked: boolean | undefined): MapTooltipContent | null {
	return asked && name ? { title: name } : null
}

/**
 * The swatch of one stop of an entry. That is the swatch of the entry, or the
 * shape and the color of the stop's own dot where the stop has them.
 *
 * @internal
 */
function stopSwatch(entry: MapTooltipEntry, stop: number): MapSwatchKey {
	const own = entry.stopRows?.[stop]

	return {
		shape: own?.swatch ?? entry.swatch,
		className: own?.color === undefined ? entry.swatchClass : seriesSwatchClass(own.color),
	}
}

/**
 * What one stop of an entry shows. It is the one readout rule, shared with the
 * table: the pointer and a screen reader must never disagree about the same dot.
 *
 * @internal
 */
function stopContent(
	entry: MapTooltipEntry,
	stop: number,
	formatNumber: MapNumberFormat,
): MapTooltipContent {
	const readout = markReadout(entry, stop, formatNumber)

	return {
		title: readout.name,
		row: readout.detail ? { swatch: stopSwatch(entry, stop), text: readout.detail } : undefined,
	}
}

/**
 * The parts of the mark under an overlay target that the legend shows, each with
 * its entry (`targetParts`). `null` where the legend holds the mark off or no
 * mark registered it.
 *
 * @internal
 */
export function visibleParts(
	target: MapOverlayTarget,
	{ entries, hidden }: Pick<MapTooltipProps, 'entries' | 'hidden'>,
): (MapStopPart & { owner: MapTooltipEntry })[] | null {
	const shown = (id: string) => (hidden.has(id) ? undefined : entries.get(id))

	const entry = shown(target.id)

	if (entry === undefined) return null

	return targetParts(target, entry).flatMap((part) => {
		const owner = shown(part.id)

		return owner === undefined ? [] : [{ ...part, owner }]
	})
}

/**
 * What the tooltip shows for a hover target: one block for each part of the
 * drawn mark under it, each keyed. The pointer reaches a shared summary as one
 * dot. Thus a stop of a shared summary shows every part of the summary, in the
 * order of the ledger. Every other target shows one block, its own. A part that
 * the legend toggled off shows nothing. `null` where the tooltip stays away.
 *
 * @internal
 */
function resolveCard(
	target: MapHoverTarget,
	props: MapTooltipProps,
): { key: string; content: MapTooltipContent }[] | null {
	if (target.kind === 'region') {
		const content = regionContent(target.index, props)

		return content === null ? null : [{ key: 'target', content }]
	}

	return (
		visibleParts(target, props)?.map(({ id, stop, owner }) => ({
			key: `${id}:${stop}`,
			content: stopContent(owner, stop, props.formatNumber),
		})) ?? null
	)
}

/** Resolves the tooltip content for the region at `index`, or `null` to stay away. @internal */
function regionContent(
	index: number,
	{
		regionNames,
		regionCategory,
		regionValues,
		regionDetails,
		categories,
		hidden,
		nameRegions,
	}: MapTooltipProps,
): MapTooltipContent | null {
	const meta = activeCategory(regionCategory[index], categories, hidden)

	// What a region with no value of its own reads as: its name where the caller
	// asked for one, and silence otherwise. The shape under the pointer is still a
	// place, and naming it is the whole of what a navigation map has to say; the
	// silence is what keeps a backdrop map from raising an empty tooltip over
	// every region it draws. A row with no listed category can still carry a
	// detail, which reads under the name. A category that the legend toggled off
	// takes its detail with it.
	const title = regionNames[index] ?? ''

	const detail = regionDetails?.[index]

	if (meta === null) {
		return regionCategory[index] == null && detail?.length
			? { title, detail }
			: nameOnly(title, nameRegions)
	}

	return {
		title,
		row: {
			swatch: paintSwatch(meta.paint),
			// A region's own value in numeric mode (its bin only drives the color);
			// the category label otherwise.
			text: regionValues[index] ?? meta.label,
		},
		detail,
	}
}

/**
 * The readout for `target` as one line of text, for the announcement of a
 * keyboard cursor step. It reads what {@link MapTooltip} shows: the title, then
 * the row text and the detail lines, for each block. Returns `null` where the tooltip stays away.
 *
 * @internal
 */
export function describeMapTarget(target: MapHoverTarget, props: MapTooltipProps): string | null {
	const card = resolveCard(target, props)

	if (card === null) return null

	return (
		card
			.map(({ content }) =>
				[content.title, content.row?.text, ...(content.detail ?? []).map(detailText)]
					.filter(Boolean)
					.join(', '),
			)
			.filter(Boolean)
			.join('; ') || null
	)
}

/**
 * The name of `target` alone, for the announcement of a keyboard cursor step on
 * a map that shows no readout, or onto a stop whose readout says nothing. A
 * region reads its display name, and an overlay stop reads the name that
 * {@link markReadout} gives it, for each part of a shared summary
 * (`targetParts`). Returns `null` for a target with no name, or an overlay that
 * its legend toggled off.
 *
 * @internal
 */
export function nameMapTarget(
	target: MapHoverTarget,
	props: Pick<MapTooltipProps, 'regionNames' | 'entries' | 'hidden' | 'formatNumber'>,
): string | null {
	if (target.kind === 'region') return props.regionNames[target.index] || null

	return (
		(visibleParts(target, props) ?? [])
			.map(({ stop, owner }) => markReadout(owner, stop, props.formatNumber).name)
			.filter(Boolean)
			.join('; ') || null
	)
}

/**
 * The hover readout: the pointed region's name over its category, or an
 * overlay's name over its detail. It is a {@link TooltipPointer} anchored at the
 * pointer client point, so the map's readout wears exactly the Tooltip chrome,
 * motion, and glass adoption. It flips and shifts at the viewport edges.
 *
 * @remarks An enhancement, never the only channel: the same values ship in the
 * visually-hidden table, so nothing is gated behind a readout. The keyboard
 * cursor raises it as the pointer does, anchoring at the pointed region's
 * projected centroid (`use-map-keyboard`). Regions with no matching datum (and
 * targets whose legend entry is toggled off) read nothing, matching the
 * charts' off-the-marks silence.
 * @internal
 */
export function MapTooltip(props: MapTooltipProps) {
	const { target, point } = useMapHoverState()

	const card = target === null ? null : resolveCard(target, props)

	const open = card !== null && point !== null

	// `track="point"`: a pure-hover readout repositions on every pointer move, so
	// it skips autoUpdate's per-open observer wiring. That drops the observer
	// setup and teardown of each open (`tooltip-track.bench.tsx`). Safe
	// here because the map tooltip has no click-pinned mode that would need
	// autoUpdate across a scroll.
	return (
		<TooltipPointer open={open} point={point} target={target} track="point" size="sm">
			{card && (
				// One column, so the block of each part of a shared summary stands apart.
				<div className="flex flex-col gap-2">
					{card.map(({ key, content }) => (
						<ReadoutCard key={key} title={content.title}>
							{content.row && (
								<ReadoutRow
									swatch={<MapSwatch {...content.row.swatch} size="sm" />}
									value={content.row.text}
								/>
							)}

							{keyLines(content.detail).map(({ key, line }) => (
								<ReadoutRow
									key={key}
									// The row of a line with no color holds the place of its swatch, so
									// the values align.
									swatch={
										<MapSwatch
											{...(line.color
												? paintSwatch(colorPaint(line.color))
												: { className: 'invisible' })}
											shape="dot"
											size="sm"
										/>
									}
									value={line.value}
									label={line.label}
								/>
							))}
						</ReadoutCard>
					))}
				</div>
			)}
		</TooltipPointer>
	)
}
