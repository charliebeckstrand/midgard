'use client'

import { useState } from 'react'
import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteNote,
	CommandPaletteText,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { useA11yAnnouncements } from 'ui/hooks'
import { Loading } from 'ui/loading'
import { Flex } from 'ui/structure/flex'
import { Swatch } from 'ui/swatch'
import { OUTLINE_SIZE } from '../../elections/regions'
import type { Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { useElectionsRaces } from '../../queries/race-queries'
import { useSubregions } from '../../queries/region-queries'
import type { SearchReads } from '../../queries/search-reads'
import { leaders, marginLabel, voteLeader, winningCandidate } from '../../utilities/race-math'
import type { LinkGroup, SearchGroup, SearchRow } from '../../utilities/race-search'
import { electionsSearchGroups, searchGroups } from '../../utilities/race-search'
import type { RaceEntry } from '../../utilities/results'
import { raceKind } from '../../utilities/results'
import { useElectionRaces } from '../election-drawer/context'
import { HeadToHead } from '../race-card'
import { RaceHeading } from '../race-heading'
import { CallDot } from '../race-summary'
import { OutlineIcon, RegionIcon } from '../region-icon'
import { useRaceSearch } from './context'

/**
 * The heading of a group. When the group holds more matches than it shows, the
 * heading gives the two counts, such as `House (8 of 38)`. The heading names
 * the group, so a screen reader speaks the counts too.
 */
function GroupHeading({ group }: { group: LinkGroup | SearchGroup }) {
	const { heading, rows, total } = group

	return (
		<CommandPaletteHeading>
			{total > rows.length ? `${heading} (${rows.length} of ${total})` : heading}
		</CommandPaletteHeading>
	)
}

/**
 * The result of a race at the end of its row: the head-to-head bar of its two
 * leaders, then the lead, such as `D+18.1`. The leads of a list align, so a
 * reader compares the races down the column. A race that is not called has the
 * amber dot. A race that fills more than one seat has no bar (`RaceCard`), and
 * its lead is for the last seat. A narrow screen shows no bar, so the names keep their space. A race
 * of two or more candidates with no votes shows nothing.
 */
function RowResult({ race }: { race: RaceEntry }) {
	const { leader, runnerUp } = leaders(race.candidates)

	const margin = marginLabel(race.region.country, race)

	if (leader === undefined || margin === null) return null

	return (
		<Flex as="span" gap="md" className="shrink-0">
			{race.called ? null : <CallDot called={false} />}

			{runnerUp === undefined || race.seats > 1 ? null : (
				// The lead and the names of the row say what the bar shows.
				<span aria-hidden="true" className="w-28 max-sm:hidden">
					<HeadToHead leader={leader} runnerUp={runnerUp} />
				</span>
			)}

			<span className="min-w-14 text-right text-sm font-medium tabular-nums">{margin}</span>
		</Flex>
	)
}

/**
 * The content of a row: the shape of a place or the color of the winner or the
 * leader of a race, the name, the description, and the result of a race. A race
 * with neither, such as a race with no votes, shows no color and keeps its space.
 * The row gives the color the width of the shape, so the names of the places
 * and the races align.
 */
function RowContent({ row }: { row: Omit<SearchRow, 'step'> }) {
	const candidates = row.race?.candidates ?? []

	const slot = (winningCandidate(candidates) ?? voteLeader(candidates))?.slot

	return (
		<>
			{row.region === null ? null : <RegionIcon region={row.region} />}

			{row.subregion === null ? null : (
				<OutlineIcon path={row.subregion.path} viewBox={`0 0 ${OUTLINE_SIZE} ${OUTLINE_SIZE}`} />
			)}

			{row.race === null ? null : (
				<Swatch color={slot ?? 'zinc'} className={slot === undefined ? 'invisible' : undefined} />
			)}

			<CommandPaletteText>
				<RaceHeading as="span" overline={raceKind(row.race)}>
					<CommandPaletteLabel>{row.label}</CommandPaletteLabel>
				</RaceHeading>

				{row.description === '' ? null : (
					<CommandPaletteDescription>{row.description}</CommandPaletteDescription>
				)}
			</CommandPaletteText>

			{row.race === null ? null : <RowResult race={row.race} />}
		</>
	)
}

/** A failure takes precedence so a slow read cannot block Retry. */
function searchFailure(places: SearchReads, races?: SearchReads): string | null {
	if (races?.retry && places.retry) return "Couldn't load all races and places"

	if (races?.retry) return "Couldn't load every race"

	return places.retry ? "Couldn't load every place" : null
}

/** The last row of the search. Retry keeps the query and the focus in the field. */
function LoadStatusRow({
	query,
	places,
	races,
}: {
	query: string
	places: SearchReads
	races?: SearchReads
}) {
	const failure = searchFailure(places, races)

	const loading = races?.loading ? 'Loading races…' : places.loading ? 'Loading places…' : null

	const searched = query.trim() !== ''

	useA11yAnnouncements(searched ? (failure ?? loading) : null)

	if (!searched) return null

	if (failure !== null) {
		return (
			<CommandPaletteItem
				closeOnAction={false}
				onAction={() => {
					races?.retry?.()
					places.retry?.()
				}}
			>
				<CommandPaletteText>
					<CommandPaletteLabel>Retry</CommandPaletteLabel>
					<CommandPaletteDescription>{failure}</CommandPaletteDescription>
				</CommandPaletteText>
			</CommandPaletteItem>
		)
	}

	return loading === null ? null : (
		<CommandPaletteNote>
			<Loading variant="dots" aria-hidden="true" />

			<span className="sr-only">{loading}</span>
		</CommandPaletteNote>
	)
}

/**
 * Start the reads on the first term. Keep them active when the field clears
 * so the next query can reuse a pending download.
 */
function useSearchQuery() {
	const query = useCommandPaletteDeferredQuery()

	const [started, setStarted] = useState(false)

	if (!started && query.trim() !== '') setStarted(true)

	return { query, started }
}

/** The groups that match the query. Only this part renders again on a keystroke. */
function SearchResults({ election }: { election: Election }) {
	const { query, started } = useSearchQuery()

	const races = useElectionRaces()

	const go = useDrawerGo(election)

	const { pick } = useRaceSearch()

	const { country } = election

	const places = useSubregions(started ? [country] : [])

	const subregions = places.subregions.get(country) ?? []

	return (
		<>
			{searchGroups({ election, races, subregions }, query).map((group) => (
				<CommandPaletteGroup key={group.heading}>
					<GroupHeading group={group} />

					{group.rows.map((row) => (
						<CommandPaletteItem
							key={row.key}
							onAction={() => {
								pick(query)

								go(row.step)
							}}
						>
							<RowContent row={row} />
						</CommandPaletteItem>
					))}
				</CommandPaletteGroup>
			))}

			<LoadStatusRow query={query} places={places} />
		</>
	)
}

/** The state of the palette of a search, which `RaceSearch` holds. */
type PaletteState = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The query, which `RaceSearch` sets at each open. */
	query: string
	onQueryChange: (query: string) => void
}

/** Props for {@link RaceSearchPanel}. */
export type RaceSearchPanelProps = PaletteState & { election: Election }

/**
 * The command palette of the search of an election. An empty query lists
 * nothing. A query lists the regions, the subregions, then the races of each
 * office, that match it (`searchGroups`). A pick closes the palette and opens
 * the Drawer on the place or the race, with Back to search.
 */
export function RaceSearchPanel({ election, ...palette }: RaceSearchPanelProps) {
	return (
		<CommandPalette {...palette} placeholder="Search races">
			<SearchResults election={election} />
		</CommandPalette>
	)
}

/**
 * The groups of every election that match the query. Only this part renders
 * again on a keystroke. The elections show at once, and the races of an election
 * show when they load.
 */
function ElectionsResults({ elections }: { elections: readonly Election[] }) {
	const { query, started } = useSearchQuery()

	const read = useElectionsRaces(elections, started)

	const countries = [...new Set(elections.map((election) => election.country))]

	const places = useSubregions(started ? countries : [])

	return (
		<>
			{electionsSearchGroups(read.elections, places.subregions, query).map((group) => (
				<CommandPaletteGroup key={group.heading}>
					<GroupHeading group={group} />

					{group.rows.map((row) => (
						<CommandPaletteItem key={row.key} href={row.href}>
							<RowContent row={row} />
						</CommandPaletteItem>
					))}
				</CommandPaletteGroup>
			))}

			<LoadStatusRow query={query} places={places} races={read} />
		</>
	)
}

/** Props for {@link ElectionsSearchPanel}. */
export type ElectionsSearchPanelProps = PaletteState & { elections: readonly Election[] }

/**
 * The command palette of the search of every election. An empty query lists
 * the elections. A query lists the elections, then the places and the races of
 * each election, that match it (`electionsSearchGroups`). A pick goes to the
 * page of the election, with the Drawer on the place or the race.
 */
export function ElectionsSearchPanel({ elections, ...palette }: ElectionsSearchPanelProps) {
	return (
		<CommandPalette {...palette} placeholder="Search elections">
			<ElectionsResults elections={elections} />
		</CommandPalette>
	)
}
