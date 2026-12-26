'use client'

import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import { VISITED_COLOR } from '../../constants'
import type { PlaceView } from '../../utilities/places-view'
import type { VisitedRegions } from '../../utilities/places-visited'
import { visitedCount } from '../../utilities/places-visited'

/** Props for {@link VisitedCount}. */
export type VisitedCountProps = {
	/** Where the map is pointed, which decides what the count counts. */
	view: PlaceView
	/** The regions that hold a visit. */
	visited: VisitedRegions
}

/**
 * How many countries and states the reader visited, centered under the map.
 * Its swatch is the key to the tint of the visited regions. It takes no
 * pointer, so a press on it reaches the map under it.
 */
export function VisitedCount({ view, visited }: VisitedCountProps) {
	const intl = useIntl()

	const count = visitedCount(view, visited, intl.formatNumber)

	if (count === null) return null

	return (
		<Flex
			gap="sm"
			align="center"
			justify="center"
			className="pointer-events-none absolute inset-x-0 bottom-0 px-6 py-4"
		>
			<Swatch variant="soft" color={VISITED_COLOR} />

			<Text tone="muted">{count} visited</Text>
		</Flex>
	)
}
