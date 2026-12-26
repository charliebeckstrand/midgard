'use client'

import type { ComponentType } from 'react'
import { Activity, Suspense, lazy, useMemo } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import type { MapFeatureCollection } from 'ui/modules/map'
import { Odometer } from 'ui/odometer'
import { Placeholder } from 'ui/placeholder'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import type { DateText } from 'ui/server'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Candidate, FirstRound, Race } from '../../types'
import type { RaceView } from '../../utilities/elections-url'
import { isCalled } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { countyRows, entryName } from '../../utilities/results'
import { CandidateList, RaceSummary } from '../race-summary'
import type { CountyMapProps } from './county-map'
import { CountySearch } from './county-search'
import { loadCountyMap } from './load-county-map'

/**
 * The county map of a race whose address opens on the map, which the page
 * passes from the server, so that the first paint and hydration draw the map.
 */
export type CountyMapSeed = {
	/** The county shapes of the state of the race. */
	shapes: MapFeatureCollection
	/**
	 * The county map, as a client reference from the page. The browser loads its
	 * chunk before it hydrates the Drawer.
	 */
	CountyMap: ComponentType<CountyMapProps>
}

/** A race that did not load, and the read of it again. */
export type RaceError = {
	/** Reads the race again. */
	onRetry: () => void
	/** A read again is in flight. */
	retrying: boolean
}

/** Props for {@link RaceDetail}. */
export type RaceDetailProps = {
	/** The race of the national results, which the Drawer has before the race loads. */
	entry: Pick<
		RaceEntry,
		'candidates' | 'reporting' | 'called' | 'state' | 'district' | 'contest' | 'firstRound'
	>
	/** The race with its counties, or `undefined` while it loads or after it fails. */
	race: Race | undefined
	/**
	 * The race did not load, or `null`. An alert with a Retry button then shows
	 * under the Segment, and the county map stops its pulse.
	 */
	error: RaceError | null
	/** Opens a county of the race, by its FIPS code. */
	onCounty: (fips: string) => void
	/** The view. The address holds it, so a reload opens the same view. */
	view: RaceView
	onViewChange: (view: RaceView) => void
	/**
	 * The county shapes of the state, which the page read on the server where the
	 * address opens the race on its map, so the first paint draws the map. `null`
	 * reads them in the browser.
	 */
	shapes: MapFeatureCollection | null
	/**
	 * The county map from the page (`CountyMapSeed`), or `null` to load the map
	 * from its chunk. With it, the map renders with no Suspense boundary.
	 *
	 * After hydration, the Drawer moves into its portal and mounts again. The
	 * lazy map then waits for its chunk again and shows the placeholder, so a
	 * reload on the map takes the map from the page. A boundary also lets the
	 * server send a large map after its fallback, and the fallback then paints
	 * first, so a map with its code takes no boundary.
	 *
	 * The value must stay the same for the life of the Drawer: a change swaps the
	 * element type and mounts a new map, which drops its zoom.
	 */
	CountyMap: ComponentType<CountyMapProps> | null
}

/** The county map, from its chunk. */
const LazyCountyMap = lazy(() => loadCountyMap().then((module) => ({ default: module.CountyMap })))

/** The still shape of the county map while its code loads. */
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
 * The server writes the text of the time, in the zone of the state (see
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

/**
 * The facts of a race under its candidates: the votes, the polls, and the
 * call. The percent reporting is in the row over the facts, so the facts do
 * not repeat it. The votes come from the national results at once. The times
 * come with the race; until then each holds its row with a still line.
 *
 * The rows come from what the Drawer has before the race loads: the polls
 * always, and the call when a candidate won. The race only fills in the times,
 * so the facts keep their height when the race loads.
 */
function RaceFacts({
	candidates,
	called,
	race,
}: {
	candidates: readonly Candidate[]
	called: boolean
	race: Race | undefined
}) {
	const votes = candidates.reduce((sum, candidate) => sum + candidate.votes, 0)

	return (
		<DescriptionList>
			<DescriptionTerm>Total votes</DescriptionTerm>
			<DescriptionDetails>
				<Odometer value={votes} />
			</DescriptionDetails>

			<DescriptionTerm>Polls closed</DescriptionTerm>
			<DescriptionDetails>
				<FactTime time={race?.pollsClose} />
			</DescriptionDetails>

			{called ? (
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
 * The first round of a race that a runoff decides, in a section that opens on a
 * click: each candidate with the share. The result over it is the runoff.
 */
function FirstRoundSection({ round }: { round: FirstRound }) {
	return (
		<Collapse>
			<CollapseTrigger>
				<Flex as="span" gap="sm" className="text-base/6 font-semibold">
					{round.day === null ? 'First round' : `First round, ${round.day.text}`}
					<CollapseIndicator />
				</Flex>
			</CollapseTrigger>

			<CollapsePanel className="pt-4">
				<CandidateList candidates={round.candidates} />
			</CollapsePanel>
		</Collapse>
	)
}

/**
 * One race in full, the body of the Drawer on a statewide race or a district.
 * A Segment at the top switches between two views:
 *
 * - Overview: the candidates with their party and votes, then the facts of the
 *   race. A race that a runoff decides then has its first round, closed.
 * - By county: a search of the counties of the race over their map. A pick in
 *   the search or a click on the map opens the county. A race that did not load
 *   has no search.
 *
 * The candidates and the facts show from the national results at once. The
 * times of the facts and the colors of the map show when the race loads. When
 * the race does not load, an alert under the Segment says so, in each view,
 * and its Retry button reads the race again.
 *
 * The map renders in the background while the overview shows, in a hidden
 * `Activity`. A switch to By county therefore shows a map that is already
 * drawn.
 */
export function RaceDetail({
	entry,
	race,
	error,
	onCounty,
	view,
	onViewChange,
	shapes,
	CountyMap,
}: RaceDetailProps) {
	const candidates = race?.candidates ?? entry.candidates

	const called = race === undefined ? entry.called : isCalled(race.candidates)

	const counties = race?.counties

	const rows = useMemo(() => counties && countyRows(counties), [counties])

	const countyMap = {
		label: `${entryName(entry)} ${entry.contest.label}`,
		state: entry.state.key,
		statewide: entry.district === null,
		counties: rows,
		failed: error !== null,
		onCounty,
		shapes,
	}

	return (
		<Stack gap="xl">
			<Segment value={view} onValueChange={(next) => onViewChange(next as RaceView)}>
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="counties">By county</SegmentItem>
				</SegmentControl>
			</Segment>

			{error === null ? null : (
				<Alert
					severity="error"
					description="The details of this race did not load."
					actions={
						<Button loading={error.retrying} onClick={error.onRetry}>
							Retry
						</Button>
					}
				/>
			)}

			{view === 'overview' ? (
				<>
					<RaceSummary
						candidates={candidates}
						reporting={race?.reporting ?? entry.reporting}
						called={called}
						rows="all"
						detail
					/>

					<RaceFacts candidates={candidates} called={called} race={race} />

					{entry.firstRound === null ? null : <FirstRoundSection round={entry.firstRound} />}
				</>
			) : null}

			{view === 'counties' && error === null ? (
				<CountySearch counties={counties} onCounty={onCounty} />
			) : null}

			<Activity mode={view === 'counties' ? 'visible' : 'hidden'}>
				{CountyMap === null ? (
					<Suspense fallback={MAP_PLACEHOLDER}>
						<LazyCountyMap {...countyMap} />
					</Suspense>
				) : (
					<CountyMap {...countyMap} />
				)}
			</Activity>
		</Stack>
	)
}
