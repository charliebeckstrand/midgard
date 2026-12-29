'use client'

import type { UseQueryResult } from '@tanstack/react-query'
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
import { Text } from 'ui/text'
import { COUNTRIES } from '../../countries'
import type { Election } from '../../elections/registry'
import { soleContest } from '../../elections/registry'
import { useDrawerStep } from '../../hooks/use-drawer'
import { useRace } from '../../queries/race-queries'
import { useSubregionName, useSubregionResults } from '../../queries/region-queries'
import type { Race, RegionResult, SubregionResults } from '../../types'
import type { DrawerStep, RaceView } from '../../utilities/elections-url'
import { districtName, drawerHref, drawerStep, regionPath } from '../../utilities/elections-url'
import { delegation } from '../../utilities/race-math'
import type { PackedRace } from '../../utilities/race-pack'
import { unpackSeed } from '../../utilities/race-pack'
import type { OfficeRaces, RaceEntry } from '../../utilities/results'
import {
	civicRaceId,
	entryKey,
	isRaceCalled,
	matchesSearch,
	regionRaces,
	shownStep,
	stepEntry,
	switchOffice,
} from '../../utilities/results'
import { contestItems } from '../../utilities/trail'
import { OfficeCard } from '../office-card'
import { RaceCard } from '../race-card'
import type { SubregionMapSeed } from '../race-detail'
import { RaceDetail, usePreloadSubregionMap } from '../race-detail'
import type { SubregionMapProps } from '../race-detail/subregion-map'
import { useBackToSearch } from '../race-search'
import { DelegationSummary, RaceSummary } from '../race-summary'
import type { DrawerView, TrailCrumb } from '../result-drawer'
import { ResultDrawer } from '../result-drawer'
import type { ReadError } from '../retry-alert'
import { SubregionOverview } from '../subregion-overview'
import { useElectionRaces } from './context'

/**
 * What the page read on the server for the step of the address, so a reload
 * paints the Drawer whole: the race, and its map where the step opens on the map
 * of the race, or the results of a subregion.
 */
export type DrawerSeed =
	| {
			kind: 'race'
			race: Seed<PackedRace>
			/** The map of the race, or `null` where the step shows no map. */
			map: SubregionMapSeed | null
	  }
	| {
			kind: 'subregion'
			/** The key of the region of the address, which can name a subregion of another region. */
			region: string
			/** The id of the subregion of the step. */
			id: string
			/** The results of the subregion, or `null` for an id that the region does not have. */
			results: Seed<SubregionResults | null>
	  }

/** Props for {@link ElectionDrawer}. */
export type ElectionDrawerProps = {
	election: Election
	/** What the page read on the server for the step of the address, or `null`. */
	seed: DrawerSeed | null
}

/** Moves the Drawer to a step, or closes it with `null`. */
type Go = (step: DrawerStep | null) => void

/** The view of the race of the step, which the address holds, so a subregion keeps it. */
type Views = { view: RaceView; onViewChange: (view: RaceView) => void }

/** The subregion map of the race (see `RaceDetailProps`): the seeded shapes, and the map from the page. */
type Maps = {
	shapes: MapFeatureCollection | null
	SubregionMap: ComponentType<SubregionMapProps> | null
}

/** The subregion of a step: its name when a read gave it, and for its overview, the results and the error of their read. */
type Place = {
	name: string | undefined
	results: SubregionResults | undefined
	error: ReadError | null
}

/** The layout of a subregion: each candidate in full, or one short line each. */
type SubregionLayout = 'detailed' | 'condensed'

/** The layout of a subregion, which the Drawer holds across subregions and races. */
type Layouts = { layout: SubregionLayout; onLayoutChange: (layout: SubregionLayout) => void }

/** The search of the districts of an office, which the Drawer holds across a visit to a district. */
type Search = { query: string; onQueryChange: (query: string) => void }

/** The number of districts that an office must pass to get a search. */
const SEARCH_ABOVE = 3

/**
 * The trail of a step: the region, which is its overview and leads back to it;
 * then, on an office, the office with the menu of the offices of the region,
 * and the district where there is one. In an election with one race in each
 * region, the trail is the region alone. The caller adds the subregion. Each
 * crumb that leads back has the address of its step on the page at `path`.
 */
function drawerTrail(
	election: Election,
	races: readonly OfficeRaces[],
	step: DrawerStep,
	go: Go,
	path: string,
): TrailCrumb[] {
	const { region, office } = step

	const back = (target: DrawerStep) => ({
		href: drawerHref(path, target),
		onPick: () => go(target),
	})

	// The overview of the region is the region alone. The caller adds a subregion,
	// and the last crumb of a trail is never a link.
	if (office === null) return [{ label: region.name, ...back(drawerStep(region)) }]

	// The region is its race, so the trail has no step over the race.
	if (soleContest(election) !== undefined) return [{ label: region.name }]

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
			// The crumb of a region-wide race leads back to the view of the race.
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
			...back({ ...step, subregion: null }),
		})
	}

	return trail
}

/**
 * The overview of a region: a card of each office with a race in the region,
 * which leads to the office. Under the cards, a link leads to the page of the
 * region, except on a page of that region.
 */
function RegionOverview({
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

	const page = regionPath(election, step.region, null)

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
				<Button
					href={page}
					variant="flush"
					color="inherit"
					suffix={<Icon icon={<ArrowRight />} />}
					// The body clips at its bottom edge, so the wash of the button keeps its room there.
					className="my-0"
				>
					View {step.region.name}
				</Button>
			)}
		</Stack>
	)
}

/**
 * The delegation of a region, then a card of each district, which leads to the
 * district. Above {@link SEARCH_ABOVE} districts, a search over the cards finds
 * a district by its name, its code, or the name of a candidate.
 */
function RegionDelegation({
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
				<Text role="status" tone="muted" className={districts.length === 0 ? 'text-sm' : 'sr-only'}>
					{districts.length === 0 ? 'No district matches.' : null}
				</Text>
			) : null}

			{districts.map((district) => {
				const target = { ...step, district: district.district, subregion: null }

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
 * One subregion of a race. A Segment at the top switches between two layouts:
 *
 * - Detailed: each candidate with an avatar, the party, and the votes, as the
 *   overview of the race shows them.
 * - Condensed: each candidate with a swatch, the name, and the share.
 *
 * While the race loads after a switch of office, placeholders hold the height of
 * each candidate and of the percent reporting. Thus the panel keeps its height.
 */
function SubregionView({
	subregion,
	candidates,
	called,
	layouts,
}: {
	/** The subregion, or `undefined` while the race loads. */
	subregion: RegionResult | undefined
	/** The number of candidates of the race. */
	candidates: number
	called: boolean
	layouts: Layouts
}) {
	return (
		<Stack gap="xl">
			<Segment
				value={layouts.layout}
				onValueChange={(next) => layouts.onLayoutChange(next as SubregionLayout)}
			>
				<SegmentControl aria-label="Layout">
					<SegmentItem value="detailed">Detailed</SegmentItem>
					<SegmentItem value="condensed">Condensed</SegmentItem>
				</SegmentControl>
			</Segment>

			{subregion === undefined ? (
				<Stack gap="lg" aria-busy="true">
					<Stack gap="md">
						{Array.from({ length: candidates }, (_, index) => (
							<Placeholder
								// biome-ignore lint/suspicious/noArrayIndexKey: the placeholders are the same, and never move
								key={index}
								className={layouts.layout === 'detailed' ? 'h-18.5 w-full' : 'h-10 w-full'}
							/>
						))}
					</Stack>

					<Placeholder className="h-6 w-36" />
				</Stack>
			) : (
				<RaceSummary
					candidates={subregion.candidates}
					reporting={subregion.reporting}
					called={called}
					rows="all"
					detail={layouts.layout === 'detailed'}
				/>
			)}
		</Stack>
	)
}

/**
 * The view of one race: the race in full, or one subregion of it. While the
 * race loads, `known` names the subregion, so a switch of office stays on the
 * subregion. With no name, the Drawer holds the race.
 */
function raceView(
	entry: RaceEntry,
	race: Race | undefined,
	error: ReadError | null,
	known: string | undefined,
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

	const subregion = race?.subregions.find(({ id }) => id === step.subregion)

	const name = race === undefined && error === null ? known : subregion?.name

	if (name !== undefined) {
		return {
			steps: [...trail, { label: name }],
			badge,
			body: (
				<SubregionView
					subregion={subregion}
					candidates={entry.candidates.length}
					called={isRaceCalled(entry, race)}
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
				onSubregion={(id) => go({ ...step, subregion: id })}
				view={views.view}
				onViewChange={views.onViewChange}
				shapes={maps.shapes}
				SubregionMap={maps.SubregionMap}
			/>
		),
	}
}

/**
 * The view of a step: the overview of the region, the delegation of the House,
 * or one race. `null` for a step whose race the results do not hold.
 */
function drawerView(
	election: Election,
	results: readonly OfficeRaces[],
	step: DrawerStep,
	entry: RaceEntry | undefined,
	race: Race | undefined,
	error: ReadError | null,
	go: Go,
	views: Views,
	layouts: Layouts,
	search: Search,
	path: string,
	maps: Maps,
	place: Place | null,
): DrawerView | null {
	const races = regionRaces(results, step.region)

	const trail = drawerTrail(election, races, step, go, path)

	const office = races.find((candidate) => candidate.contest.slug === step.office)

	if (office === undefined && step.subregion !== null && place !== null) {
		const name = place.name ?? COUNTRIES[election.country].subregion?.label ?? ''

		return {
			steps: [...trail, { label: name }],
			body: (
				<SubregionOverview
					id={step.subregion}
					name={name}
					offices={races}
					races={place.results?.races}
					error={place.error}
					path={path}
					go={go}
				/>
			),
		}
	}

	if (office === undefined) {
		return {
			steps: trail,
			body: <RegionOverview election={election} races={races} step={step} go={go} />,
		}
	}

	if (entry !== undefined)
		return raceView(entry, race, error, place?.name, trail, step, go, views, layouts, maps)

	if (office.contest.depth !== 'district' || step.district !== null) return null

	return {
		steps: trail,
		body: <RegionDelegation office={office} step={step} go={go} search={search} />,
	}
}

/**
 * The error of a read, or `null` when the Drawer has what it reads or
 * no read of it failed. A read again of a query with no data clears its error
 * until the read ends. Thus the count of errors holds the alert in place, and
 * its button shows the read.
 */
function readError(
	read: Pick<UseQueryResult, 'errorUpdateCount' | 'refetch' | 'isFetching'>,
	loaded: boolean,
): ReadError | null {
	if (loaded || read.errorUpdateCount === 0) return null

	return { onRetry: () => void read.refetch(), retrying: read.isFetching }
}

/**
 * The subregion of a step, or `null` for a step with none, and for a subregion
 * that the region does not have. A step on such a subregion with no office
 * shows the overview of the region. Only the overview of a subregion reads its
 * results; the race of a subregion takes the name from a read before it.
 *
 * @param held - The name from the race that the Drawer showed before, if any.
 */
function usePlace(
	election: Election,
	step: DrawerStep | null,
	seed: DrawerSeed | null,
	held: string | undefined,
): Place | null {
	const id = step?.subregion ?? null

	const read = useSubregionResults(
		election,
		step?.region ?? null,
		id,
		seed?.kind === 'subregion' && seed.region === step?.region.key && seed.id === id
			? seed.results
			: null,
		step?.office === null,
	)

	const known = useSubregionName(election.country, id)

	if (id === null || read.data === null) return null

	return {
		name: read.data?.name ?? held ?? known,
		results: read.data,
		error: readError(read, read.data !== undefined),
	}
}

/**
 * The Drawer of an election, on each page of it. A region opens it; the address
 * holds its step (see {@link useDrawerStep}). It reads the races from the
 * `ElectionRacesProvider` of the layout of the election.
 *
 * Its trail is the region, the office, then the district and the subregion
 * where the reader went that deep, such as `Georgia › House › 6th District ›
 * Fulton`. The region alone is its overview, and the region crumb leads back to
 * it. The office crumb opens the offices of the region, and an office with no
 * race in the region is disabled. A switch of office keeps the subregion and the
 * view of the race (see {@link switchOffice}).
 *
 * - The overview: a card of each office of the region, which leads to the
 *   office, and a link to the page of the region.
 * - The overview of a subregion: a card of each race on its ballots, which
 *   leads to the race in the subregion.
 * - A region-wide office or a district: the race, with a Segment between its
 *   overview and its subregions on a map, where the country has subregions.
 * - The House: the delegation of the region, then a card of each district.
 * - A subregion: the race in that subregion, with a Segment between a detailed and a
 *   condensed layout of the candidates.
 *
 * A pick in the search of the header opens the Drawer with Back to search,
 * which closes the Drawer and opens the search again on the same query. The
 * Drawer reads the search from `RaceSearchProvider`.
 */
export function ElectionDrawer({ election, seed }: ElectionDrawerProps) {
	const results = useElectionRaces()

	const { step: addressStep, go } = useDrawerStep(election)

	const step = shownStep(results, addressStep)

	const pathname = usePathname()

	const entry = step === null ? undefined : stepEntry(results, step)

	const read = useRace(
		election,
		civicRaceId(entry),
		seed?.kind === 'race' ? unpackSeed(seed.race) : null,
	)

	// The shapes belong to the region of the seeded race, so only that race takes
	// them.
	const shapes =
		seed?.kind === 'race' && seed.race.data.id === entry?.raceId ? (seed.map?.shapes ?? null) : null

	// The map of the first seed stays for the life of the Drawer. A refresh reads
	// the seed again for the address of the moment, and a change of the map would
	// mount a new map, at its first zoom. Its code serves each race. The
	// initializer returns the component, because `useState` calls a function value.
	const [SubregionMap] = useState(() =>
		seed?.kind === 'race' ? (seed.map?.SubregionMap ?? null) : null,
	)

	const maps: Maps = { shapes, SubregionMap }

	usePreloadSubregionMap(step?.region ?? null, shapes)

	const race = read.data?.id === entry?.raceId ? read.data : undefined

	const error = readError(read, race !== undefined)

	const place = usePlace(
		election,
		step,
		seed,
		// The race of the read before names the subregion until the race of the step loads.
		read.data?.subregions.find(({ id }) => id === step?.subregion)?.name,
	)

	// The address holds the view of the race, so a reload opens the same view. A
	// switch of view writes over the entry, so Back walks the trail and not the
	// switches. A subregion keeps the view, so the map stays across a visit to one
	// of its subregions.
	const views: Views = {
		view: step?.view ?? 'overview',
		onViewChange: (next) => {
			if (step !== null) go({ ...step, view: next }, 'replace')
		},
	}

	// The layout of a subregion is a choice of the reader, so it stays across
	// subregions and races.
	const [layout, setLayout] = useState<SubregionLayout>('detailed')

	const layouts: Layouts = { layout, onLayoutChange: setLayout }

	// The search belongs to an office of a region: it stays across a visit to one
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
					go,
					views,
					layouts,
					search,
					pathname,
					maps,
					place,
				)

	return <ResultDrawer view={view && { ...view, onBackToSearch }} onClose={() => go(null)} />
}
