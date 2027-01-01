'use client'

import { usePathname } from 'next/navigation'
import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type { Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { drawerHref } from '../../utilities/elections-url'
import type { RaceEntry } from '../../utilities/results'
import { entryKey, entryStep } from '../../utilities/results'
import { RaceCard, RaceCardGrid } from '../race-card'
import { usePreloadSubregionMap } from '../race-detail/use-preload-subregion-map'

/** Props for {@link RaceCards}. */
type RaceCardsProps = {
	election: Election
	entries: readonly RaceEntry[]
	/** Shows the office under the name of each race, for races of many offices. */
	office?: boolean
}

/** A card of each race. A card opens its race in the Drawer. */
function RaceCards({ election, entries, office = false }: RaceCardsProps) {
	const go = useDrawerGo(election)

	const preload = usePreloadSubregionMap()

	const pathname = usePathname()

	return (
		<RaceCardGrid>
			{entries.map((entry) => (
				<RaceCard
					key={entryKey(entry)}
					entry={entry}
					office={office}
					href={drawerHref(pathname, entryStep(entry))}
					onPick={() => go(entryStep(entry))}
					onIntent={() => preload(entry.region)}
				/>
			))}
		</RaceCardGrid>
	)
}

/**
 * The closest races of a page, in a section that the reader can close. The page
 * picks the races on the server (`pageClosest`), so it sends only the races that
 * show. With no races, the section shows nothing.
 *
 * @param defaultOpen - Starts open. A page sets it while its votes are counted.
 */
export function ClosestRaces({ defaultOpen, ...cards }: RaceCardsProps & { defaultOpen: boolean }) {
	if (cards.entries.length === 0) return null

	return (
		<Collapse defaultOpen={defaultOpen}>
			<Heading level={2} className="flex">
				<CollapseTrigger>
					<Flex as="span" gap="sm" className="text-base/6 font-semibold">
						Closest races
						<CollapseIndicator />
					</Flex>
				</CollapseTrigger>
			</Heading>

			<CollapsePanel className="pt-4">
				<RaceCards {...cards} />
			</CollapsePanel>
		</Collapse>
	)
}

/** The called races of an office in a region, under a heading. With no races, it shows nothing. */
export function CalledRaces(props: RaceCardsProps) {
	if (props.entries.length === 0) return null

	return (
		<section>
			<Stack gap="lg">
				<Heading level={2}>Called races</Heading>

				<RaceCards {...props} />
			</Stack>
		</section>
	)
}
