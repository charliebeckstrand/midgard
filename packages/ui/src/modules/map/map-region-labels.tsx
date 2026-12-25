'use client'

import type { PointerEvent } from 'react'
import { memo, useMemo } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { textExtent } from '../../utilities/text-extent'
import { useMapZoomScale } from './context'
import type { StaticMapGeometry } from './engine/map-geometry/cache'
import type { MapHoverTarget } from './engine/map-hover/target'
import type { MapLabelCallout } from './engine/map-label/callout'
import { calloutLineEnd, calloutTarget, labelCallouts } from './engine/map-label/callout'
import type { MapLabelBox } from './engine/map-label/room'
import { labelRooms, labelShapes } from './engine/map-label/room'
import type { MapRegionLayer } from './engine/map-region/paint'
import { regionPaint } from './engine/map-region/paint'
import { transformAttribute } from './engine/map-zoom/transform'
import type { MapPoint2D } from './engine/types'

/** The width of a character that the table of text widths does not hold, in CSS pixels. */
const CHAR_WIDTH = 8

/** The clear space at each side of a text in its region, in CSS pixels. */
const TEXT_PAD = 1

/** The height of the capitals of the text, with the clear space above and below, in CSS pixels. */
const TEXT_HEIGHT = 11

/** The canonical units that one CSS pixel spans from which the text takes its small size: a plot under 500px. */
const COMPACT_FIT = 2

/** The small size of the text, as a share of the full one: `text-2xs` of `text-xs`. */
const COMPACT_SIZE = 10 / 12

/** The box of a text, in CSS pixels. */
function textBox(text: string, size: number): MapLabelBox {
	const width = textExtent(text, 'xs-semibold')?.width ?? text.length * CHAR_WIDTH

	return { width: width * size + TEXT_PAD * 2, height: TEXT_HEIGHT * size }
}

/** Props for {@link LabelText}. @internal */
type LabelTextProps = {
	text: string
	at: MapPoint2D
	compact: boolean
	unitsPerPixel: number
	className: string | undefined
}

/** One text at its CSS-pixel size, centered on a point of the frame. */
function LabelText({ text, at, compact, unitsPerPixel, className }: LabelTextProps) {
	return (
		<text
			transform={transformAttribute({ x: at.x, y: at.y, k: unitsPerPixel })}
			textAnchor="middle"
			dominantBaseline="central"
			pointerEvents="none"
			className={cn(...k.region.label.text, compact ? 'text-2xs' : 'text-xs', className)}
		>
			{text}
		</text>
	)
}

/** Props for {@link RegionCallout}. @internal */
type RegionCalloutProps = {
	index: number
	text: string
	box: MapLabelBox
	callout: MapLabelCallout
	compact: boolean
	unitsPerPixel: number
	dimmed: boolean
	disabled: boolean
	onTrack: ((event: PointerEvent<SVGElement>) => void) | undefined
}

/**
 * A text beside its region, with a line to it. Its box carries the anchor of
 * the region (`data-region-index`), so a click, a tap, and the pointer read it
 * as the region. A region that needs a callout is often too small to press.
 */
const RegionCallout = memo(function RegionCallout({
	index,
	text,
	box,
	callout,
	compact,
	unitsPerPixel,
	dimmed,
	disabled,
	onTrack,
}: RegionCalloutProps) {
	const { from } = callout

	const end = calloutLineEnd(callout, box, unitsPerPixel)

	const target = calloutTarget(box)

	const width = target.width * unitsPerPixel

	const height = target.height * unitsPerPixel

	return (
		<g data-slot="map-region-callout" className={cn(...k.group(dimmed))}>
			<path
				d={`M${from.x} ${from.y}L${end.x} ${end.y}`}
				strokeWidth={unitsPerPixel}
				pointerEvents="none"
				className={cn(...k.selected)}
			/>
			<LabelText
				text={text}
				at={callout}
				compact={compact}
				unitsPerPixel={unitsPerPixel}
				className={cn(...k.region.label.ground)}
			/>
			<rect
				data-region-index={index}
				x={callout.x - width / 2}
				y={callout.y - height / 2}
				width={width}
				height={height}
				fill="transparent"
				stroke="none"
				className={cn(disabled && k.region.disabled)}
				onPointerEnter={onTrack}
				onPointerMove={onTrack}
			/>
		</g>
	)
})

/** Props for {@link MapRegionLabels}. @internal */
type MapRegionLabelsProps = Omit<MapRegionLayer, 'paths'> & {
	/** The text of each region, `null` where none draws. */
	texts: readonly (string | null)[]
	statics: StaticMapGeometry
	/** What one CSS pixel spans in canonical units with no zoom. */
	fit: number
	/** The pointed mark while the layer recedes. */
	pointed: MapHoverTarget | null
	/** The emphasized legend entry while the layer recedes. */
	emphasis: string | null
	disabled: readonly boolean[] | undefined
	/** `undefined` on a map with nothing to read out, which answers no pointer. */
	onTrack: ((event: PointerEvent<SVGElement>) => void) | undefined
}

/**
 * The text of each region (`regionText`): on the region where it fits, else
 * beside it with a line, else nothing until a zoom gives it room.
 *
 * It draws in the canonical frame, inside the group that carries the regions
 * onto the plot. The places come from the fit alone, so a zoom moves no text on
 * the ground, and only the size of each text follows the scale. The texts need
 * the measured box, so the server markup has none.
 *
 * @internal
 */
export function MapRegionLabels({
	texts,
	statics,
	fit,
	regionCategory,
	paints,
	pointed,
	emphasis,
	disabled,
	onTrack,
}: MapRegionLabelsProps) {
	const unitsPerPixel = useMapZoomScale()

	const compact = fit > COMPACT_FIT

	const boxes = useMemo(
		() => texts.map((text) => (text === null ? null : textBox(text, compact ? COMPACT_SIZE : 1))),
		[texts, compact],
	)

	const shapes = useMemo(() => labelShapes(statics, boxes), [statics, boxes])

	const rooms = useMemo(() => labelRooms(shapes, fit), [shapes, fit])

	const callouts = useMemo(
		() => labelCallouts(statics, rooms, boxes, fit),
		[statics, rooms, boxes, fit],
	)

	const labels = useMemo(
		() =>
			texts.flatMap((text, index) => {
				const room = rooms[index]

				const box = boxes[index]

				return text === null || room == null || box == null
					? []
					: [{ index, text, room, box, callout: callouts[index] }]
			}),
		[texts, rooms, boxes, callouts],
	)

	const lit = (index: number, groupId: string | null) => {
		if (pointed !== null) return pointed.kind === 'region' && pointed.index === index

		return emphasis === null || groupId === emphasis
	}

	return (
		<g data-slot="map-region-labels">
			{labels.map(({ index, text, room, box, callout }) => {
				const paint = regionPaint(paints, regionCategory, index)

				const dimmed = !lit(index, paint.groupId)

				if (unitsPerPixel <= room.reach) {
					return (
						<LabelText
							key={index}
							text={text}
							at={room}
							compact={compact}
							unitsPerPixel={unitsPerPixel}
							className={cn(paint.label, ...k.group(dimmed))}
						/>
					)
				}

				return callout ? (
					<RegionCallout
						key={index}
						index={index}
						text={text}
						box={box}
						callout={callout}
						compact={compact}
						unitsPerPixel={unitsPerPixel}
						dimmed={dimmed}
						disabled={disabled?.[index] === true}
						onTrack={onTrack}
					/>
				) : null
			})}
		</g>
	)
}
