'use client'

import { ArrowRight } from 'lucide-react'
import { usePathname } from 'next/navigation'
import type { ComponentType } from 'react'
import { useState } from 'react'
import type { Seed } from 'shared/queries'
import { Badge } from 'ui/badge'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import type { MapFeatureCollection } from 'ui/modules/map'
import { Placeholder } from 'ui/placeholder'
import { SearchInput } from 'ui/search-input'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Stack } from 'ui/structure/stack'
import type { Election } from '../../elections/registry'
import { useDrawerStep } from '../../hooks/use-drawer'
import { useRace } from '../../queries/race-queries'
import type { CountyResult, Race } from '../../types'
import type { DrawerStep, RaceView } from '../../utilities/elections-url'
import { districtName, drawerHref, drawerStep, statePath } from '../../utilities/elections-url'
import { delegation, isCalled } from '../../utilities/race-math'
import type { PackedRace } from '../../utilities/race-pack'
import { unpackSeed } from '../../utilities/race-pack'
import type { OfficeRaces, RaceEntry } from '../../utilities/results'
import {
	entryKey,
	matchesSearch,
	stateRaces,
	stepEntry,
	switchOffice,
} from '../../utilities/results'
import { contestItems } from '../../utilities/trail'
import { OfficeCard } from '../office-card'
import { RaceCard } from '../race-card'
import type { CountyMapSeed, RaceError } from '../race-detail'
import { RaceDetail, usePreloadCountyMap } from '../race-detail'
import type { CountyMapProps } from '../race-detail/county-map'
import { useBackToSearch } from '../race-search'
import { DelegationSummary, RaceSummary } from '../race-summary'
import type { DrawerView, TrailCrumb } from '../result-drawer'
import { ResultDrawer } from '../result-drawer'
import { useElectionRaces } from './context'

/**
 * What the page read on the server for the step of the address, so a reload
 * paints the Drawer whole: the race, and its county map where the step opens
 * on the map of the race.
 */
export type DrawerSeed = {
	race: Seed<PackedRace>
	/** The county map of the race, or `null` where the step shows no map. */
	map: CountyMapSeed | null
}

/** Props for {@link ElectionDrawer}. */
export type ElectionDrawerProps = {
	election: Election
	/** What the page read on the server for the step of the address, or `null`. */
	seed: DrawerSeed | null
}

/** Moves the Drawer to a step, or closes it with `null`. */
type Go = (step: DrawerStep | null) => void

/** The view of the race of the step, which the address holds, so a county keeps it. */
type Views = { view: RaceView; onViewChange: (view: RaceView) => void }

/** The county map of the race (see `RaceDetailProps`): the seeded shapes, and the map from the page. */
type Maps = {
	shapes: MapFeatureCollection | null
	CountyMap: ComponentType<CountyMapProps> | null
}

/** The layout of a county: each candidate in full, or one short line each. */
type CountyLayout = 'detailed' | 'condensed'

/** The layout of a county, which the Drawer holds across counties and races. */
type Layouts = { layout: CountyLayout; onLayoutChange: (layout: CountyLayout) => void }

/** The search of the districts of an office, which the Drawer holds across a visit to a district. */
type Search = { query: string; onQueryChange: (query: string) => void }

/** The number of districts that an office must pass to get a search. */
const SEARCH_ABOVE = 3

/**
 * The trail of a step: the state, which is its overview and leads back to it;
 * then, on an office, the office with the menu of the offices of the state, and
 * the district where there is one. The caller adds the county. Each crumb that
 * leads back has the address of its step on the page at `path`.
 */
function drawerTrail(
	election: Election,
	races: readonly OfficeRaces[],
	step: DrawerStep,
	go: Go,
	path: string,
): TrailCrumb[] {
	const { region, office } = step

	// The overview of the state is the state alone.
	if (office === null) return [{ label: region.name }]

	const back = (target: DrawerStep) => ({
		href: drawerHref(path, target),
		onPick: () => go(target),
	})

	const offices = new Set(
		races.filter((entry) => entry.entries.length > 0).map((entry) => entry.contest.slug),
	)

	const items = contestItems(election, offices)

	const trail: TrailCrumb[] = [
		{
			label: region.name,
			...back(drawerStep(region)),
		},
		{
			label: items.find((item) => item.value === office)?.label ?? office,
			// The crumb of a statewide race leads back to the view of the race.
			...back(
				drawerStep(region, { office, view: step.district === null ? step.view : 'overview' }),
			),
			menu: items.map((item) => ({
				label: item.label,
				current: item.value === office,
				disabled: item.disabled,
				onPick: () => go(switchOffice(races, step, item.value)),
			})),
		},
	]

	if (step.district !== null) {
		trail.push({
			label: districtName(step.district),
			...back({ ...step, county: null }),
		})
	}

	return trail
}

/**
 * The overview of a state: a card of each office with a race in the state,
 * which leads to the office. Under the cards, a link leads to the page of the
 * state, except on a page of that state.
 */
function StateOverview({
	election,
	races,
	step,
	go,
}: {
	election: Election
	races: readonly OfficeRaces[]
	step: DrawerStep
	go: Go
}) {
	const pathname = usePathname()

	const page = statePath(election, step.region, null)

	const onPage = pathname === page || pathname.startsWith(`${page}/`)

	return (
		<Stack gap="lg">
			{races.map(({ contest, entries }) => {
				const target = drawerStep(step.region, { office: contest.slug })

				return (
					<OfficeCard
						key={contest.slug}
						contest={contest}
						entries={entries}
						href={drawerHref(pathname, target)}
						onPick={() => go(target)}
					/>
				)
			})}

			{onPage ? null : (
				<Button href={page} variant="plain" suffix={<Icon icon={<ArrowRight />} />}>
					View {step.region.name}
				</Button>
			)}
		</Stack>
	)
}

/**
 * The delegation of a state, then a card of each district, which leads to the
 * district. Above {@link SEARCH_ABOVE} districts, a search over the cards finds a
 * district by its name, its code, or the name of a candidate.
 */
function StateDelegation({
	office,
	step,
	go,
	search,
}: {
	office: OfficeRaces
	step: DrawerStep
	go: Go
	search: Search
}) {
	const pathname = usePathname()

	const searchable = office.entries.length > SEARCH_ABOVE

	const query = searchable ? search.query : ''

	const districts = office.entries.filter((district) => matchesSearch(district, query))

	return (
		<Stack gap="lg">
			<DelegationSummary delegation={delegation(office.entries.map((race) => race.candidates))} />

			{searchable ? (
				<SearchInput
					value={search.query}
					onValueChange={search.onQueryChange}
					placeholder="Search districts and candidates"
					aria-label="Search districts and candidates"
				/>
			) : null}

			{/* The status stays in the page while the search shows, so a screen reader
			    reads its text when a query matches nothing (WCAG 4.1.3). */}
			{searchable ? (
				<p
					role="status"
					className={
						districts.length === 0 ? 'text-sm text-zinc-500 dark:text-zinc-400' : 'sr-only'
					}
				>
					{districts.length === 0 ? 'No district matches.' : null}
				</p>
			) : null}

			{districts.map((district) => {
				const target = { ...step, district: district.district, county: null }

				return (
					<RaceCard
						key={entryKey(district)}
						entry={district}
						href={drawerHref(pathname, target)}
						onPick={() => go(target)}
					/>
				)
			})}
		</Stack>
	)
}

/**
 * One county of a race. A Segment at the top switches between two layouts:
 *
 * - Detailed: each candidate with an avatar, the party, and the votes, as the
 *   overview of the race shows them.
 * - Condensed: each candidate with a swatch, the name, and the share.
 *
 * While the race loads after a switch of office, placeholders hold the height of
 * each candidate and of the percent reporting. Thus the panel keeps its height.
 */
function CountyView({
	county,
	candidates,
	called,
	layouts,
}: {
	/** The county, or `undefined` while the race loads. */
	county: CountyResult | undefined
	/** The number of candidates of the race. */
	candidates: number
	called: boolean
	layouts: Layouts
}) {
	return (
		<Stack gap="xl">
			<Segment
				value={layouts.layout}
				onValueChange={(next) => layouts.onLayoutChange(next as CountyLayout)}
			>
				<SegmentControl aria-label="Layout">
					<SegmentItem value="detailed">Detailed</SegmentItem>
					<SegmentItem value="condensed">Condensed</SegmentItem>
				</SegmentControl>
			</Segment>

			{county === undefined ? (
				<Stack gap="lg" aria-busy="true">
					<Stack gap="md">
						{Array.from({ length: candidates }, (_, index) => (
							<Placeholder
								key={index}
								className={layouts.layout === 'detailed' ? 'h-18.5 w-full' : 'h-10 w-full'}
							/>
						))}
					</Stack>

					<Placeholder className="h-6 w-36" />
				</Stack>
			) : (
				<RaceSummary
					candidates={county.candidates}
					reporting={county.reporting}
					called={called}
					rows="all"
					detail={layouts.layout === 'detailed'}
				/>
			)}
		</Stack>
	)
}

/**
 * The view of one race: the race in full, or one county of it. While the race
 * loads, `place` names the county when the race before it held the county, so a
 * switch of office stays on the county. With no name, the Drawer holds the race.
 */
function raceView(
	entry: RaceEntry,
	race: Race | undefined,
	error: RaceError | null,
	place: string | undefined,
	trail: TrailCrumb[],
	step: DrawerStep,
	go: Go,
	views: Views,
	layouts: Layouts,
	maps: Maps,
): DrawerView {
	// The results tell a runoff at once. Only the race tells a special election,
	// so that badge comes when the race loads. It sits in the row of the trail, so
	// the panel keeps its height.
	const special = race?.special ? 'Special' : null

	const label = entry.firstRound === null ? special : 'Runoff'

	const badge =
		label === null ? undefined : (
			<Badge variant="soft" color="zinc">
				{label}
			</Badge>
		)

	const county = race?.counties.find(({ fips }) => fips === step.county)

	const name = race === undefined && error === null ? place : county?.name

	if (name !== undefined) {
		return {
			steps: [...trail, { label: name }],
			badge,
			body: (
				<CountyView
					county={county}
					candidates={entry.candidates.length}
					called={race === undefined ? entry.called : isCalled(race.candidates)}
					layouts={layouts}
				/>
			),
		}
	}

	return {
		steps: trail,
		badge,
		body: (
			<RaceDetail
				entry={entry}
				race={race}
				error={error}
				onCounty={(fips) => go({ ...step, county: fips })}
				view={views.view}
				onViewChange={views.onViewChange}
				shapes={maps.shapes}
				CountyMap={maps.CountyMap}
			/>
		),
	}
}

/**
 * The view of a step: the overview of the state, the delegation of the House,
 * or one race. `null` for a step whose race the results do not hold.
 */
function drawerView(
	election: Election,
	results: readonly OfficeRaces[],
	step: DrawerStep,
	entry: RaceEntry | undefined,
	race: Race | undefined,
	error: RaceError | null,
	place: string | undefined,
	go: Go,
	views: Views,
	layouts: Layouts,
	search: Search,
	path: string,
	maps: Maps,
): DrawerView | null {
	const races = stateRaces(results, step.region)

	const trail = drawerTrail(election, races, step, go, path)

	const office = races.find((candidate) => candidate.contest.slug === step.office)

	if (office === undefined) {
		return {
			steps: trail,
			body: <StateOverview election={election} races={races} step={step} go={go} />,
		}
	}

	if (entry !== undefined)
		return raceView(entry, race, error, place, trail, step, go, views, layouts, maps)

	if (office.contest.depth !== 'district' || step.district !== null) return null

	return {
		steps: trail,
		body: <StateDelegation office={office} step={step} go={go} search={search} />,
	}
}

/**
 * The error of the read of a race, or `null` when the Drawer has the race or
 * no read of it failed. A read again of a query with no data clears its error
 * until the read ends. Thus the count of errors holds the alert in place, and
 * its button shows the read.
 */
function raceError(read: ReturnType<typeof useRace>, race: Race | undefined): RaceError | null {
	if (race !== undefined || read.errorUpdateCount === 0) return null

	return { onRetry: () => void read.refetch(), retrying: read.isFetching }
}

/**
 * The Drawer of an election, on each page of it. A state opens it; the address
 * holds its step (see {@link useDrawerStep}). It reads the races from the
 * `ElectionRacesProvider` of the layout of the election.
 *
 * Its trail is the state, the office, then the district and the county where
 * the reader went that deep, such as `Georgia › House › 6th District › Fulton`.
 * The state alone is its overview, and the state crumb leads back to it. The
 * office crumb opens the offices of the state, and an office with no race in
 * the state is disabled. A switch of office keeps the county and the view of
 * the race (see {@link switchOffice}).
 *
 * - The overview: a card of each office of the state, which leads to the
 *   office, and a link to the page of the state.
 * - A statewide office or a district: the race, with a Segment between its
 *   overview and its counties on a map.
 * - The House: the delegation of the state, then a card of each district.
 * - A county: the race in that county, with a Segment between a detailed and a
 *   condensed layout of the candidates.
 *
 * A pick in the search of the header opens the Drawer with Back to search,
 * which closes the Drawer and opens the search again on the same query. The
 * Drawer reads the search from `RaceSearchProvider`.
 */
export function ElectionDrawer({ election, seed }: ElectionDrawerProps) {
	const results = useElectionRaces()

	const { step, go } = useDrawerStep(election)

	const pathname = usePathname()

	const entry = step === null ? undefined : stepEntry(results, step)

	const read = useRace(entry?.raceId ?? null, seed && unpackSeed(seed.race))

	// The shapes belong to the state of the seeded race, so only that race takes them.
	const shapes =
		seed !== null && seed.race.data.id === entry?.raceId ? (seed.map?.shapes ?? null) : null

	// The map of the first seed stays for the life of the Drawer. A refresh reads
	// the seed again for the address of the moment, and a change of the map would
	// mount a new map, at its first zoom. Its code serves each race. The
	// initializer returns the component, because `useState` calls a function value.
	const [CountyMap] = useState(() => seed?.map?.CountyMap ?? null)

	const maps: Maps = { shapes, CountyMap }

	usePreloadCountyMap(step?.region.key ?? null, shapes)

	const race = read.data?.id === entry?.raceId ? read.data : undefined

	const error = raceError(read, race)

	// The race of the read before names the county until the race of the step loads.
	const place = read.data?.counties.find(({ fips }) => fips === step?.county)?.name

	// The address holds the view of the race, so a reload opens the same view.
	// A switch of view writes over the entry, so Back walks the trail and not the
	// switches. A county keeps the view, so the map stays across a visit to one of
	// its counties.
	const views: Views = {
		view: step?.view ?? 'overview',
		onViewChange: (next) => {
			if (step !== null) go({ ...step, view: next }, 'replace')
		},
	}

	// The layout of a county is a choice of the reader, so it stays across
	// counties and races.
	const [layout, setLayout] = useState<CountyLayout>('detailed')

	const layouts: Layouts = { layout, onLayoutChange: setLayout }

	// The search belongs to an office of a state: it stays across a visit to one
	// of its districts, and empties once the Drawer leaves the office.
	const scope = step === null || step.office === null ? null : `${step.region.key}:${step.office}`

	const [held, setHeld] = useState({ scope, query: '' })

	if (held.scope !== scope) setHeld({ scope, query: '' })

	const search: Search = {
		query: held.scope === scope ? held.query : '',
		onQueryChange: (query) => setHeld({ scope, query }),
	}

	const onBackToSearch = useBackToSearch(step !== null, () => go(null))

	const view =
		step === null
			? null
			: drawerView(
					election,
					results,
					step,
					entry,
					race,
					error,
					place,
					go,
					views,
					layouts,
					search,
					pathname,
					maps,
				)

	return <ResultDrawer view={view && { ...view, onBackToSearch }} onClose={() => go(null)} />
}
