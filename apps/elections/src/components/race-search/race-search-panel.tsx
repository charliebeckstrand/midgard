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
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import type { Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { delegation } from '../../utilities/race-math'
import type { ElectionRaces, LinkGroup, SearchGroup, SearchRow } from '../../utilities/race-search'
import { electionsSearchGroups, searchGroups } from '../../utilities/race-search'
import type { OfficeRaces } from '../../utilities/results'
import { useElectionRaces } from '../election-drawer/context'
import { DelegationSummary, RaceSummary } from '../race-summary'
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

/** The content of a row: the color of the leader of a race, the name, and the description. */
function RowContent({ row }: { row: Omit<SearchRow, 'step'> }) {
	return (
		<>
			{row.slot === null ? null : <Swatch color={row.slot} className="mx-1" />}

			<CommandPaletteText>
				<CommandPaletteLabel>{row.label}</CommandPaletteLabel>

				{row.description === '' ? null : (
					<CommandPaletteDescription>{row.description}</CommandPaletteDescription>
				)}
			</CommandPaletteText>
		</>
	)
}

/** The most candidates of a race that its preview shows. */
const PREVIEW_ROWS = 4

/**
 * The preview of a row beside the list. A race shows its leading candidates in
 * full, with the votes. A state shows each of its offices, as the cards of its
 * overview do.
 */
function RacePreview({ label, races }: { label: string; races: readonly OfficeRaces[] }) {
	const [first] = races

	const race = races.length === 1 && first?.entries.length === 1 ? first.entries[0] : undefined

	return (
		<Stack gap="lg">
			<div>
				<div className="text-base/6 font-semibold">{label}</div>

				{race === undefined ? null : <Text tone="muted">{race.contest.label}</Text>}
			</div>

			{race === undefined ? (
				races.map(({ contest, entries: [only, ...rest] }) =>
					only === undefined ? null : (
						<Stack key={contest.slug} gap="md">
							<span className="font-medium">{contest.label}</span>

							{contest.depth === 'district' ? (
								<DelegationSummary
									delegation={delegation([only, ...rest].map((entry) => entry.candidates))}
								/>
							) : (
								<RaceSummary
									candidates={only.candidates}
									reporting={only.reporting}
									called={only.called}
								/>
							)}
						</Stack>
					),
				)
			) : (
				<RaceSummary
					candidates={race.candidates}
					reporting={race.reporting}
					called={race.called}
					rows={PREVIEW_ROWS}
					detail
				/>
			)}
		</Stack>
	)
}

/** The groups that match the query. Only this part renders again on a keystroke. */
function SearchResults({ election }: { election: Election }) {
	const query = useCommandPaletteDeferredQuery()

	const races = useElectionRaces()

	const go = useDrawerGo(election)

	const { pick } = useRaceSearch()

	return searchGroups(races, query).map((group) => (
		<CommandPaletteGroup key={group.heading}>
			<GroupHeading group={group} />

			{group.rows.map((row) => (
				<CommandPaletteItem
					key={row.key}
					preview={<RacePreview label={row.label} races={row.races} />}
					onAction={() => {
						pick()

						go(row.step)
					}}
				>
					<RowContent row={row} />
				</CommandPaletteItem>
			))}
		</CommandPaletteGroup>
	))
}

/** Props for {@link RaceSearchPanel}. */
export type RaceSearchPanelProps = {
	election: Election
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The query, which the search holds across a close. */
	query: string
	onQueryChange: (query: string) => void
}

/**
 * The command palette of the search of an election. An empty query lists
 * nothing. A query lists the states, then the races of each office, that match
 * it (`searchGroups`). A pick closes the palette and opens the Drawer on the
 * state or the race, with Back to search.
 */
export function RaceSearchPanel({
	election,
	open,
	onOpenChange,
	query,
	onQueryChange,
}: RaceSearchPanelProps) {
	return (
		<CommandPalette
			open={open}
			onOpenChange={onOpenChange}
			query={query}
			onQueryChange={onQueryChange}
			width="4xl"
			placeholder="Search states, races, and candidates"
		>
			<SearchResults election={election} />
		</CommandPalette>
	)
}

/** The groups of every election that match the query. Only this part renders again on a keystroke. */
function ElectionsResults({ elections }: { elections: readonly ElectionRaces[] }) {
	const query = useCommandPaletteDeferredQuery()

	return electionsSearchGroups(elections, query).map((group) => (
		<CommandPaletteGroup key={group.heading}>
			<GroupHeading group={group} />

			{group.rows.map((row) => (
				<CommandPaletteItem
					key={row.key}
					href={row.href}
					preview={
						row.races.length === 0 ? undefined : <RacePreview label={row.label} races={row.races} />
					}
				>
					<RowContent row={row} />
				</CommandPaletteItem>
			))}
		</CommandPaletteGroup>
	))
}

/** Props for {@link ElectionsSearchPanel}. */
export type ElectionsSearchPanelProps = {
	elections: readonly ElectionRaces[]
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The query, which the search holds across a close. */
	query: string
	onQueryChange: (query: string) => void
}

/**
 * The command palette of the search of every election. An empty query lists
 * the elections. A query lists the elections, then the states and the races of
 * each election, that match it (`electionsSearchGroups`). A pick goes to the
 * page of the election, with the Drawer on the state or the race.
 */
export function ElectionsSearchPanel({
	elections,
	open,
	onOpenChange,
	query,
	onQueryChange,
}: ElectionsSearchPanelProps) {
	return (
		<CommandPalette
			open={open}
			onOpenChange={onOpenChange}
			query={query}
			onQueryChange={onQueryChange}
			width="4xl"
			placeholder="Search elections, races, and candidates"
		>
			<ElectionsResults elections={elections} />
		</CommandPalette>
	)
}
