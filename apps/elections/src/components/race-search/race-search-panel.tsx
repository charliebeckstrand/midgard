'use client'

import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
	CommandPaletteLabel,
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
import type { ListedElection } from '../../utilities/levels'
import { leaders, marginLabel, voteLeader, winningCandidate } from '../../utilities/race-math'
import type { LinkGroup, SearchGroup, SearchRow } from '../../utilities/race-search'
import { electionsSearchGroups, searchGroups } from '../../utilities/race-search'
import type { RaceEntry } from '../../utilities/results'
import { useElectionRaces } from '../election-drawer/context'
import { HeadToHead } from '../race-card'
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
 * The color takes the width of the shape, so the names of the places and the
 * races align. The palette fixes the size of an icon at each density, so the
 * size of the color is fixed too.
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
				<Swatch
					size="md"
					color={slot ?? 'zinc'}
					className={slot === undefined ? 'invisible mx-1.25' : 'mx-1.25'}
				/>
			)}

			<CommandPaletteText>
				<CommandPaletteLabel>{row.label}</CommandPaletteLabel>

				{row.description === '' ? null : (
					<CommandPaletteDescription>{row.description}</CommandPaletteDescription>
				)}
			</CommandPaletteText>

			{row.race === null ? null : <RowResult race={row.race} />}
		</>
	)
}

/** Whether a read of the search goes on or failed. */
type ReadState = { loading: boolean; failed: boolean }

/** What the last row of a search tells: its text, and whether a read still goes on. */
type LoadStatus = { text: string; loading: boolean }

/** The status of the races and the places of a search, or `null` once each has loaded. */
function loadStatus(places: ReadState, races?: ReadState): LoadStatus | null {
	if (races?.loading) return { text: 'Loading races…', loading: true }

	if (places.loading) return { text: 'Loading places…', loading: true }

	if (races?.failed) return { text: "Couldn't load every race", loading: false }

	return places.failed ? { text: "Couldn't load every place", loading: false } : null
}

/**
 * The last row of the results, for a query: it tells that places or races still
 * load or did not load. Without it, the search says that a place or a race does
 * not exist. A load shows as dots, and only a screen reader gets its text. The row
 * is no command, so the highlight skips it, and a live region speaks its text.
 */
function LoadStatusRow({ query, status }: { query: string; status: LoadStatus | null }) {
	const shown = query.trim() === '' ? null : status

	useA11yAnnouncements(shown?.text)

	return shown === null ? null : (
		<CommandPaletteItem disabled className="disabled:opacity-100 data-disabled:opacity-100">
			{shown.loading ? (
				<>
					<Loading variant="dots" aria-hidden="true" />

					<span className="sr-only">{shown.text}</span>
				</>
			) : (
				<CommandPaletteDescription>{shown.text}</CommandPaletteDescription>
			)}
		</CommandPaletteItem>
	)
}

/** The groups that match the query. Only this part renders again on a keystroke. */
function SearchResults({ election }: { election: Election }) {
	const query = useCommandPaletteDeferredQuery()

	const races = useElectionRaces()

	const go = useDrawerGo(election)

	const { pick } = useRaceSearch()

	const { country } = election

	const places = useSubregions([country])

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

			<LoadStatusRow query={query} status={loadStatus(places)} />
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
		<CommandPalette {...palette} placeholder="Search places, races, and candidates">
			<SearchResults election={election} />
		</CommandPalette>
	)
}

/**
 * The groups of every election that match the query. Only this part renders
 * again on a keystroke. The elections show at once, and the races of an election
 * show when they load.
 */
function ElectionsResults({ elections }: { elections: readonly ListedElection[] }) {
	const query = useCommandPaletteDeferredQuery()

	const read = useElectionsRaces(elections)

	const countries = [...new Set(elections.map((election) => election.country))]

	const places = useSubregions(countries)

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

			<LoadStatusRow query={query} status={loadStatus(places, read)} />
		</>
	)
}

/** Props for {@link ElectionsSearchPanel}. */
export type ElectionsSearchPanelProps = PaletteState & { elections: readonly ListedElection[] }

/**
 * The command palette of the search of every election. An empty query lists
 * the elections. A query lists the elections, then the places and the races of
 * each election, that match it (`electionsSearchGroups`). A pick goes to the
 * page of the election, with the Drawer on the place or the race.
 */
export function ElectionsSearchPanel({ elections, ...palette }: ElectionsSearchPanelProps) {
	return (
		<CommandPalette {...palette} placeholder="Search elections, races, and candidates">
			<ElectionsResults elections={elections} />
		</CommandPalette>
	)
}
