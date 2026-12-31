'use client'

import type { ComponentType } from 'react'
import { Activity, Suspense, lazy, useEffect, useMemo } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { cn } from 'ui/core'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { useHasHover } from 'ui/hooks'
import type { MapFeatureCollection } from 'ui/modules/map'
import { Odometer } from 'ui/odometer'
import { Placeholder } from 'ui/placeholder'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import type { DateText } from 'ui/server'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import { COUNTRIES } from '../../countries'
import type { Candidate, Race, RegionResult } from '../../types'
import type { RaceView } from '../../utilities/elections-url'
import { totalVotes } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { entryName, isRaceCalled, matchesWords, subregionRows } from '../../utilities/results'
import { CandidateList, FirstRoundSection, ReportingRow } from '../race-summary'
import type { ReadError } from '../retry-alert'
import { RetryAlert } from '../retry-alert'
import { loadSubregionMap } from './load-subregion-map'
import type { SubregionMapProps } from './subregion-map'
import { usePreloadSubregionMap } from './use-preload-subregion-map'

/**
 * The subregion map of a race whose address opens on the map, which the page
 * passes from the server, so that the first paint and hydration draw the map.
 */
export type SubregionMapSeed = {
	/** The subregion shapes of the region of the race. */
	shapes: MapFeatureCollection
	/**
	 * The subregion map, as a client reference from the page. The browser loads
	 * its chunk before it hydrates the Drawer.
	 */
	SubregionMap: ComponentType<SubregionMapProps>
}

/** Props for {@link RaceDetail}. */
export type RaceDetailProps = {
	/** The race of the national results, which the Drawer has before the race loads. */
	entry: Pick<
		RaceEntry,
		| 'candidates'
		| 'reporting'
		| 'called'
		| 'seats'
		| 'region'
		| 'district'
		| 'contest'
		| 'firstRound'
	>
	/** The race with its subregions, or `undefined` while it loads or after it fails. */
	race: Race | undefined
	/**
	 * A failed read, or `null`. A failed refresh keeps the map and votes in view.
	 */
	error: ReadError | null
	/** The query of the search of the candidates, which filters them on the overview. */
	query: string
	/** Opens a subregion of the race, by its id. */
	onSubregion: (id: string) => void
	/** The view. The address holds it, so a reload opens the same view. */
	view: RaceView
	onViewChange: (view: RaceView) => void
	/**
	 * The subregion shapes of the region, which the page read on the server where
	 * the address opens the race on its map, so the first paint draws the map.
	 * `null` reads them in the browser.
	 */
	shapes: MapFeatureCollection | null
	/**
	 * The subregion map from the page (`SubregionMapSeed`), or `null` to load the
	 * map from its chunk. With it, the map renders with no Suspense boundary.
	 *
	 * After hydration, the Drawer moves into its portal and mounts again. The
	 * lazy map then waits for its chunk again and shows the placeholder, so a
	 * reload uses the map from the page when available. A boundary also lets the
	 * server send a large map after its fallback, and the fallback then paints
	 * first, so a map with its code takes no boundary.
	 *
	 * The value must stay the same for the life of the Drawer: a change swaps the
	 * element type and mounts a new map, which drops its zoom.
	 */
	SubregionMap: ComponentType<SubregionMapProps> | null
}

/** The subregion map, from its chunk. */
const LazySubregionMap = lazy(() =>
	loadSubregionMap().then((module) => ({ default: module.SubregionMap })),
)

/** The still shape of the subregion map while its code loads. */
const MAP_PLACEHOLDER = (
	<div aria-busy="true">
		<Placeholder className="aspect-[4/3] h-auto w-full" />
	</div>
)

/**
 * A time of a race: a still line of one text height while the race loads, so
 * the row keeps its height when the time arrives, then the time. A time that
 * the race does not give reads `Unknown`, so the row stays.
 *
 * The server writes the text of the time, in the zone of the region (see
 * `readRace`). The browser does not format it again, so the hydration render
 * has the text of the HTML, and a reload paints the time, not a skeleton.
 */
function FactTime({ time }: { time: DateText | null | undefined }) {
	if (time === undefined) {
		return <Placeholder as="span" pulse={false} className="inline-block h-[1lh] w-40 align-top" />
	}

	return time === null ? (
		<Text as="span" tone="muted">
			Unknown
		</Text>
	) : (
		<DateTime value={time} />
	)
}

/** Keep the rows for poll and call times in place while the race loads. */
function RaceTimes({ entry, race }: Pick<RaceDetailProps, 'entry' | 'race'>) {
	if (!COUNTRIES[entry.region.country].times) return null

	return (
		<DescriptionList variant="plain">
			<DescriptionTerm>Polls closed</DescriptionTerm>
			<DescriptionDetails>
				<FactTime time={race?.pollsClose} />
			</DescriptionDetails>

			{isRaceCalled(entry, race) ? (
				<>
					<DescriptionTerm>Called</DescriptionTerm>
					<DescriptionDetails>
						<FactTime time={race?.calledAt} />
					</DescriptionDetails>
				</>
			) : null}
		</DescriptionList>
	)
}

/**
 * The overview of a race: its candidates, its times, and its first round. A
 * query leaves the candidates whose name it matches. The first round then opens,
 * so a candidate of only that round shows, and it goes when it has no match.
 */
function RaceOverview({ entry, race, query }: Pick<RaceDetailProps, 'entry' | 'race' | 'query'>) {
	const matches = (candidates: readonly Candidate[]) =>
		candidates.filter((candidate) => matchesWords([candidate.name], query))

	const searching = query.trim() !== ''

	const candidates = matches(race?.candidates ?? entry.candidates)

	const { firstRound } = entry

	const round = firstRound && { ...firstRound, candidates: matches(firstRound.candidates) }

	const roundShown = round !== null && (!searching || round.candidates.length > 0)

	const empty = searching && candidates.length === 0 && !roundShown

	return (
		<>
			{/* The status stays in the page, so a screen reader reads its text when a
			    query matches nothing (WCAG 4.1.3). */}
			<Text role="status" tone="muted" className={empty ? 'text-sm' : 'sr-only'}>
				{empty ? 'No candidate matches.' : null}
			</Text>

			{candidates.length === 0 ? null : <CandidateList candidates={candidates} detail />}

			<RaceTimes entry={entry} race={race} />

			{roundShown ? (
				// The key opens the section on the first character, and closes it when the field clears.
				<FirstRoundSection key={String(searching)} round={round} defaultOpen={searching} />
			) : null}
		</>
	)
}

/** A failed read of a race, on the race itself or in one of its subregions. */
export function RaceAlert({
	entry,
	race,
	error,
}: Pick<RaceDetailProps, 'entry' | 'race' | 'error'>) {
	if (error === null) return null

	return race === undefined ? (
		<RetryAlert description="The details of this race did not load." error={error} />
	) : (
		<RetryAlert error={error} refresh={{ updated: race.updated, zone: entry.region.zone }} />
	)
}

/** The count for the results in view. The call always belongs to the race. */
export function RaceFooter({
	entry,
	race,
	subregion,
}: Pick<RaceDetailProps, 'entry' | 'race'> & { subregion?: RegionResult }) {
	const results = subregion ?? race ?? entry

	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Flex full wrap justify="between" gap="sm">
			<ReportingRow reporting={results.reporting} called={isRaceCalled(entry, race)} />

			<Tooltip trigger={trigger} echo>
				<TooltipTrigger>
					<button
						type="button"
						className={cn(
							'whitespace-nowrap text-sm/6 font-semibold text-zinc-950 dark:text-white',
							FOCUS_RING,
						)}
					>
						<span className="sr-only">Total votes</span>{' '}
						<Odometer value={totalVotes(results.candidates)} />
					</button>
				</TooltipTrigger>

				<TooltipContent>Total votes</TooltipContent>
			</Tooltip>
		</Flex>
	)
}

/**
 * One race in full, the body of the Drawer on a region-wide race or a district.
 * A Segment at the top switches between two views. In a country with no
 * subregions, the race has only the overview, and no Segment.
 *
 * - Overview: the candidates with their party and votes, then the poll and
 *   call times where the country gives them. A race with a runoff ends with
 *   a closed section for the first round. The query of the search in the bar of
 *   the Drawer filters the candidates of both rounds.
 * - By county: the subregions of the race on a map. A click on the map opens the
 *   subregion.
 *
 * The gap between two parts is the slot gap of the panel. Thus the Segment, the
 * candidates, and the times stand as far apart as the header, the body, and the
 * footer.
 *
 * The candidates show from the national results at once. The times and the
 * colors of the map show when the race loads. If the race does not load,
 * each view shows an alert with a Retry button.
 *
 * The map renders in the background while the overview shows, in a hidden
 * `Activity`. This gives the code and shapes time to load before the reader
 * switches to By county.
 */
export function RaceDetail({
	entry,
	race,
	error,
	query,
	onSubregion,
	view,
	onViewChange,
	shapes,
	SubregionMap,
}: RaceDetailProps) {
	const preload = usePreloadSubregionMap()

	useEffect(() => preload(entry.region, shapes), [preload, entry.region, shapes])

	const subregions = race?.subregions

	const rows = useMemo(
		() => subregions && subregionRows(entry.region.country, subregions),
		[entry.region.country, subregions],
	)

	const { subregion: level } = COUNTRIES[entry.region.country]

	const subregionMap = {
		label: `${entryName(entry)} ${entry.contest.label}`,
		region: entry.region,
		whole: entry.district === null,
		subregions: rows,
		failed: race === undefined && error !== null,
		onSubregion,
		shapes,
	}

	return (
		<Stack gap="lg">
			{level === null ? null : (
				<Segment value={view} onValueChange={(next) => onViewChange(next as RaceView)}>
					<SegmentControl aria-label="View">
						<SegmentItem value="overview">Overview</SegmentItem>
						<SegmentItem value="map">By {level.slug}</SegmentItem>
					</SegmentControl>
				</Segment>
			)}

			<RaceAlert entry={entry} race={race} error={error} />

			{view === 'overview' ? <RaceOverview entry={entry} race={race} query={query} /> : null}

			{level === null ? null : (
				<Activity mode={view === 'map' ? 'visible' : 'hidden'}>
					{SubregionMap === null ? (
						<Suspense fallback={MAP_PLACEHOLDER}>
							<LazySubregionMap {...subregionMap} />
						</Suspense>
					) : (
						<SubregionMap {...subregionMap} />
					)}
				</Activity>
			)}
		</Stack>
	)
}
