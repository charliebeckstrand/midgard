'use client'

import { useMemo } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { textExtent } from '../../utilities/text-extent'
import { useMapZoomScale } from './context'
import type { StaticMapGeometry } from './engine/map-geometry/cache'
import type { MapHoverTarget } from './engine/map-hover/target'
import type { MapLabelBox } from './engine/map-label/room'
import { labelRooms } from './engine/map-label/room'
import type { MapRegionLayer } from './engine/map-region/paint'
import { regionPaint } from './engine/map-region/paint'
import { transformAttribute } from './engine/map-zoom/transform'

/** The size of the text as a share of the one of the table of text widths: `text-2xs` of `text-xs`. */
const TEXT_SIZE = 10 / 12

/** The width at `text-xs` of a character that the table of text widths does not hold, in CSS pixels. */
const CHAR_WIDTH = 8

/** The clear space on each side of a text in its region, in CSS pixels. */
const TEXT_PAD = 1.75

/** The height of the capitals of the text, in CSS pixels. */
const CAP_HEIGHT = 7.2

/** A letter that goes below the line, such as `g`, or one outside ASCII, which can go below or above, such as `ç` or `É`. */
const OVERHANG = /[gjpqy]|[^ -~]/

/** What an overhang adds to the height, in CSS pixels. The box is centered on the capitals, so it adds its depth on both sides. */
const OVERHANG_HEIGHT = 4.2

/** The box of a text with its clear space, in CSS pixels. */
function textBox(text: string): MapLabelBox {
	const width = (textExtent(text, 'xs-semibold')?.width ?? text.length * CHAR_WIDTH) * TEXT_SIZE

	const height = CAP_HEIGHT + (OVERHANG.test(text) ? OVERHANG_HEIGHT : 0)

	return { width: width + TEXT_PAD * 2, height: height + TEXT_PAD * 2 }
}

/** Props for {@link MapRegionLabels}. @internal */
type MapRegionLabelsProps = Omit<MapRegionLayer, 'paths'> & {
	/** The text of each region, `null` where none draws. */
	texts: readonly (string | null)[]
	statics: StaticMapGeometry
	/** The pointed mark while the layer recedes. */
	pointed: MapHoverTarget | null
	/** The emphasized legend entry while the layer recedes. */
	emphasis: string | null
}

/**
 * The text of each region (`regionText`), at one place and one size. It draws
 * where it fits inside its region, and else not until a zoom gives it room.
 *
 * It draws in the canonical frame, inside the group that carries the regions
 * onto the plot. The texts need the measured box, so the server markup has none.
 *
 * @internal
 */
export function MapRegionLabels({
	texts,
	statics,
	regionCategory,
	paints,
	pointed,
	emphasis,
}: MapRegionLabelsProps) {
	const unitsPerPixel = useMapZoomScale()

	const labels = useMemo(() => {
		const rooms = labelRooms(
			statics,
			texts.map((text) => (text === null ? null : textBox(text))),
		)

		return rooms.flatMap((room, index) =>
			room === null ? [] : [{ ...room, index, text: texts[index] }],
		)
	}, [statics, texts])

	const lit = (index: number, groupId: string | null) => {
		if (pointed !== null) return pointed.kind === 'region' && pointed.index === index

		return emphasis === null || groupId === emphasis
	}

	return (
		<g data-slot="map-region-labels">
			{labels.map(({ index, text, x, y, reach }) => {
				if (unitsPerPixel > reach) return null

				const paint = regionPaint(paints, regionCategory, index)

				return (
					<text
						key={index}
						transform={transformAttribute({ x, y, k: unitsPerPixel })}
						textAnchor="middle"
						dominantBaseline="central"
						pointerEvents="none"
						className={cn(
							...k.region.label.text,
							paint.label,
							...k.group(!lit(index, paint.groupId)),
						)}
					>
						{text}
					</text>
				)
			})}
		</g>
	)
}
