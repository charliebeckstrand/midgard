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
import { labelRooms } from './engine/map-label/room'
import { roundFrame } from './engine/map-projection/frame'
import type { MapRegionLayer } from './engine/map-region/paint'
import { regionPaint } from './engine/map-region/paint'
import { transformAttribute } from './engine/map-zoom/transform'
import type { MapPoint2D } from './engine/types'

/** The size of the text as a share of the one of the table of text widths: `text-2xs` of `text-xs`. */
const TEXT_SIZE = 10 / 12

/** The width at `text-xs` of a character that the table of text widths does not hold, in CSS pixels. */
const CHAR_WIDTH = 8

/** The width at `text-xs` of a character of {@link FULL_WIDTH}, which is as wide as the font size, in CSS pixels. */
const FULL_CHAR_WIDTH = 12

/** Each character of Chinese, Japanese, or Korean, with the full-width forms of ASCII. */
const FULL_WIDTH = /[\uFF01-\uFF5E\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/gu

/** The clear space on each side of a text in its region, in CSS pixels. */
const TEXT_PAD = 1.75

/** The height of the capitals of the text, in CSS pixels. */
const CAP_HEIGHT = 7.2

/** A letter that goes below the line, such as `g`, or one outside ASCII, which can go below or above, such as `ç` or `É`. */
const OVERHANG = /[gjpqy]|[^ -~]/

/** What an overhang adds to the height, in CSS pixels. The box is centered on the capitals, so it adds its depth on both sides. */
const OVERHANG_HEIGHT = 4.2

/**
 * The width at `text-xs` of a text that the table of text widths does not hold,
 * in CSS pixels. Most emoji have a length of 2, which gives them the room that
 * they draw in.
 */
function estimateWidth(text: string): number {
	const full = text.match(FULL_WIDTH) ?? []

	return full.length * FULL_CHAR_WIDTH + (text.length - full.join('').length) * CHAR_WIDTH
}

/** The box of a text with its clear space, in CSS pixels, at a root font size of 16px. */
function textBox(text: string): MapLabelBox {
	const width = (textExtent(text, 'xs-semibold')?.width ?? estimateWidth(text)) * TEXT_SIZE

	const height = CAP_HEIGHT + (OVERHANG.test(text) ? OVERHANG_HEIGHT : 0)

	return { width: width + TEXT_PAD * 2, height: height + TEXT_PAD * 2 }
}

/** Props for {@link LabelText}. @internal */
type LabelTextProps = {
	text: string
	at: MapPoint2D
	unitsPerPixel: number
	className: string | undefined
}

/** One text at its CSS-pixel size, centered on a point of the frame. */
function LabelText({ text, at, unitsPerPixel, className }: LabelTextProps) {
	return (
		<text
			transform={transformAttribute({ x: at.x, y: at.y, k: unitsPerPixel })}
			textAnchor="middle"
			dominantBaseline="central"
			pointerEvents="none"
			className={cn(...k.region.label.text, className)}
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
	/** The ink of the text: the one of the region that it stands on, or of open ground where that region is dimmed. */
	ink: string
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
	ink,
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
				d={`M${roundFrame(from.x)} ${roundFrame(from.y)}L${roundFrame(end.x)} ${roundFrame(end.y)}`}
				strokeWidth={unitsPerPixel}
				pointerEvents="none"
				className={cn(...k.selected)}
			/>
			<LabelText text={text} at={callout} unitsPerPixel={unitsPerPixel} className={ink} />
			<rect
				data-region-index={index}
				x={roundFrame(callout.x - width / 2)}
				y={roundFrame(callout.y - height / 2)}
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
 * The text of each region (`regionText`): in the middle of the region where it
 * fits, and else beside it with a line. A region with no open ground in reach has
 * its text on a region near it. Where one text has no place at the fit,
 * no text draws, because a map with some of its labels looks unfinished.
 *
 * It draws in the canonical frame, inside the group that carries the regions
 * onto the plot. The places come from the fit alone, so a zoom moves no text on
 * the ground, and a text with a line goes inside once its region has the room.
 * The texts need the size of the box, so the server markup of a map with no
 * `width` has none.
 *
 * @remarks A text grows with the root font size, and its box does not. A box
 * that grows takes the last free place from a text on a map of the same size,
 * and then no text draws. A reader with a larger font keeps the texts, which can
 * go a small way past a border.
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

	const { boxes, rooms } = useMemo(() => {
		const boxes = texts.map((text) => (text === null ? null : textBox(text)))

		return { boxes, rooms: labelRooms(statics, boxes) }
	}, [statics, texts])

	const callouts = useMemo(
		() => labelCallouts(statics, rooms, boxes, fit),
		[statics, rooms, boxes, fit],
	)

	const labels = useMemo(
		() =>
			callouts === null
				? []
				: texts.flatMap((text, index) => {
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

				if (callout == null || unitsPerPixel <= room.reach) {
					return (
						<LabelText
							key={index}
							text={text}
							at={room}
							unitsPerPixel={unitsPerPixel}
							className={cn(paint.label, ...k.group(dimmed))}
						/>
					)
				}

				const { host } = callout

				const hostPaint = host === null ? null : regionPaint(paints, regionCategory, host)

				// A dimmed region shows the surface, so a text on it takes the ink of open ground.
				const ink =
					host !== null && hostPaint !== null && lit(host, hostPaint.groupId)
						? hostPaint.label
						: k.region.label.ground

				return (
					<RegionCallout
						key={index}
						index={index}
						text={text}
						box={box}
						callout={callout}
						ink={cn(ink)}
						unitsPerPixel={unitsPerPixel}
						dimmed={dimmed}
						disabled={disabled?.[index] === true}
						onTrack={onTrack}
					/>
				)
			})}
		</g>
	)
}
