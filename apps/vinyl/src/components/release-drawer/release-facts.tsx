'use client'

import type { ReactNode } from 'react'
import {
	Collapse,
	CollapseIndicator,
	CollapsePanel,
	CollapseTrigger,
	useCollapseContext,
} from 'ui/collapse'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { useMediaQuery } from 'ui/hooks'
import { Divider } from 'ui/structure/divider'
import { Stack } from 'ui/structure/stack'
import type { Pressing, Release } from '../../types'
import {
	countryName,
	formatDiscs,
	formatGenres,
	pressingNote,
	releaseDateFormat,
} from '../../utilities/pressing-text'
import { readVinylLook } from '../../utilities/vinyl-look'

/** A term and what the catalog tells for it. */
type Fact = [term: string, value: ReactNode]

/** The facts that a phone shows before the reader asks for more. The tracks are under them. */
const FIRST_FACTS = 4

/** The facts in rows. The terms have one width, so the lists on each side of a divider line up. */
function FactList({ facts }: { facts: readonly Fact[] }) {
	return (
		<DescriptionList orientation="horizontal" className="grid-cols-[--spacing(26)_minmax(0,1fr)]">
			{facts.map(([term, value]) => [
				<DescriptionTerm key={term}>{term}</DescriptionTerm>,
				<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
			])}
		</DescriptionList>
	)
}

/** The text of the toggle: what its next press does. */
function MoreLabel() {
	const { open } = useCollapseContext()

	return open ? 'Show less' : 'Show more'
}

/** Props for {@link ReleaseFacts}. */
export type ReleaseFactsProps = {
	pressing: Pressing
	/** The release of the pressing, once it loads. */
	release?: Release
}

/**
 * What the catalog tells about a pressing, with the color of the vinyl first
 * and any other note last. A phone shows the first facts, and
 * the others open under them, so the tracks stay near the top. A wide screen
 * has the tracks beside the facts, and shows each fact.
 */
export function ReleaseFacts({ pressing, release }: ReleaseFactsProps) {
	const isWide = useMediaQuery('(min-width: 48rem)')

	const { releasedOn } = pressing

	const note = pressingNote(pressing)

	const isColor = readVinylLook(pressing.note) !== undefined

	const all: Fact[] = [
		['Color', isColor && note],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(pressing.country)],
		['Label', pressing.label],
		['Number', pressing.catalogNumber],
		['Format', formatDiscs(pressing.format, release?.discs)],
		['Genres', release && formatGenres(release.genres)],
		['Note', !isColor && note],
	]

	const facts = all.filter(([, value]) => value)

	if (isWide || facts.length <= FIRST_FACTS) return <FactList facts={facts} />

	return (
		<Collapse>
			<FactList facts={facts.slice(0, FIRST_FACTS)} />

			<CollapsePanel>
				<Stack gap="md" className="pt-3">
					<Divider />

					<FactList facts={facts.slice(FIRST_FACTS)} />
				</Stack>
			</CollapsePanel>

			<CollapseTrigger className="mt-4">
				<MoreLabel />
				<CollapseIndicator />
			</CollapseTrigger>
		</Collapse>
	)
}
