'use client'

import type { RefObject } from 'react'
import { useIntl } from '../../../primitives/intl/context'
import { defineMessages } from '../../../primitives/intl/intl-messages'
import { MARK_GAP } from '../engine/chart-constants'
import { CALLOUT_CHAR_WIDTH } from '../engine/chart-geometry/pie'
import type {
	MajorityLabel,
	MajorityMark,
	SeatFit,
	SeatLayout,
} from '../engine/chart-geometry/seat'
import { majorityLabel, seatExtent, seatFit } from '../engine/chart-geometry/seat'
import { useChartTextWidth } from '../engine/use-chart-text-width'
import { CALLOUT_TEXT_STYLE } from '../sector-chart/sector-chart-callouts'

const messages = defineMessages<{ toWin: { majority: number } }>({
	toWin: {
		id: 'ui.chart.seatsToWin',
		defaultMessage: '{majority, number} to win',
		description:
			'The label above the majority line of a seat chart: the seats for a majority, such as "218 to win".',
	},
})

/** Parameters for {@link useSeatChartMajority}. @internal */
type SeatChartMajorityParams = {
	layout: SeatLayout
	/** The majority mark ({@link majorityMark}), or `null` where the chamber has no aisle. */
	mark: MajorityMark | null
	majority: number | undefined
	label: boolean
	/** The size of the frame, in px. */
	width: number
	height: number
}

/** The majority label at each size of the frame ({@link useSeatChartMajority}). @internal */
type SeatChartLabelAt = {
	text: string
	/** Whether the label shows in a frame of `width` by `height` px. */
	shownAt: (width: number, height: number) => boolean
}

/** What {@link useSeatChartMajority} returns. @internal */
type SeatChartMajority = {
	/** The fit of the hemicycle, with the room of the line and of the label. */
	fit: SeatFit
	/** The label above the line, or `null` where it is off or has no space. */
	label: (MajorityLabel & { text: string }) | null
	/**
	 * The label at each size of the frame, for the drawing before the measure:
	 * its text, and whether it shows in a frame of a size. `null` where the
	 * label is off.
	 */
	labelAt: SeatChartLabelAt | null
	/** Attach to an element inside the chart, so that the label measures in its font. */
	hostRef: RefObject<HTMLDivElement | null>
}

/**
 * The fit of a seat chart and the label of its majority mark when `label` is
 * on. The label measures its drawn width, and it shows only where it has the
 * space ({@link majorityLabel}). The fit reserves the room of the label whether
 * it shows or not, so the text never changes the fit.
 *
 * @internal
 */
export function useSeatChartMajority({
	layout,
	mark,
	majority,
	label,
	width,
	height,
}: SeatChartMajorityParams): SeatChartMajority {
	const intl = useIntl()

	const text =
		label && mark !== null && majority !== undefined
			? intl.formatMessage(messages.toWin, { majority })
			: ''

	const textWidth = useChartTextWidth(
		text === '' ? [] : [text],
		CALLOUT_TEXT_STYLE,
		CALLOUT_CHAR_WIDTH,
	)

	const extent = seatExtent(layout)

	const fitAt = (frameWidth: number, frameHeight: number) =>
		seatFit(frameWidth, frameHeight, MARK_GAP, extent, text !== '')

	const placeAt = (frameWidth: number, frameHeight: number) =>
		mark === null || text === ''
			? null
			: majorityLabel({
					mark,
					fit: fitAt(frameWidth, frameHeight),
					width: frameWidth,
					height: frameHeight,
					margin: MARK_GAP,
					textWidth: textWidth.width(text),
				})

	const placed = placeAt(width, height)

	return {
		fit: fitAt(width, height),
		label: placed && { ...placed, text },
		labelAt:
			text === ''
				? null
				: {
						text,
						shownAt: (frameWidth, frameHeight) => placeAt(frameWidth, frameHeight) !== null,
					},
		hostRef: textWidth.hostRef,
	}
}
