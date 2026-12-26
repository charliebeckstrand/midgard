'use client'

import { Button } from 'ui/button'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import { VISITED_COLOR } from '../../constants'
import type { PlaceView } from '../../utilities/places-view'
import type { VisitedRegions } from '../../utilities/places-visited'
import { visitedCount } from '../../utilities/places-visited'

/** Props for {@link VisitedLegend}. */
export type VisitedLegendProps = {
	/** Where the map is pointed, which decides what the count counts. */
	view: PlaceView
	/** The regions that hold a visit. */
	visited: VisitedRegions
	/** Whether the map tints the visited regions. */
	tinted: boolean
	/** Fires with the next state of the tint when the reader presses the entry. */
	onTintedChange: (tinted: boolean) => void
}

/**
 * The legend of the visited regions, centered under the map: one entry that
 * names the tint, counts the countries and states that hold a visit, and turns
 * the tint on and off. An entry that is off looks as it does in the legend of a
 * chart: the label strikes through, and the swatch dims. The count stays,
 * because the tint does not change where the reader has been.
 *
 * It is not the legend of `MapPlat`, which also lists the mark of the places
 * and the trips. The Show field of the filter bar is the switch of those.
 *
 * Only the entry takes the pointer, so a press beside it reaches the map.
 */
export function VisitedLegend({ view, visited, tinted, onTintedChange }: VisitedLegendProps) {
	const intl = useIntl()

	const count = visitedCount(view, visited, intl.formatNumber)

	if (count === null) return null

	return (
		<Flex justify="center" className="pointer-events-none absolute inset-x-0 bottom-0 px-6 py-3">
			<Button
				size="sm"
				variant="plain"
				aria-pressed={tinted}
				onClick={() => onTintedChange(!tinted)}
				className="pointer-events-auto"
			>
				<Swatch
					variant="soft"
					color={VISITED_COLOR}
					className="in-[[aria-pressed=false]]:opacity-40"
				/>

				<Text as="span" tone="muted" className="font-normal in-[[aria-pressed=false]]:line-through">
					{count} visited
				</Text>
			</Button>
		</Flex>
	)
}
