'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { User } from 'auth'
import dynamic from 'next/dynamic'
import { Activity, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import type { TrailStep } from 'shared/trail'
import { Trail } from 'shared/trail'
import { Alert } from 'ui/alert'
import type { ConfirmOptions } from 'ui/confirm'
import { useConfirm } from 'ui/confirm'
import { useIdleLoad, useToday } from 'ui/hooks'
import { useIntl } from 'ui/primitives/intl'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import {
	placesKeys,
	useAddPlace,
	useAddTrip,
	useDeletePlace,
	useDeleteTrip,
	useDeleteVisit,
	useOrderTrip,
	usePlaces,
	useSavePlace,
	useSaveTrip,
	useTrips,
} from '../../queries/places-queries'
import type { Located, MapRecord, Place, RecordKind, Trip, Visit } from '../../types'
import type { HeldFocus } from '../../utilities/held-focus'
import { heldFocus } from '../../utilities/held-focus'
import { atlasNames, atlasRegions } from '../../utilities/places-atlas'
import type { CountryAtlas } from '../../utilities/places-country-atlas'
import { WORLD_COUNTRIES, countryAtlasQuery } from '../../utilities/places-country-atlas'
import { filterPlaces, filterTrips, showsKind } from '../../utilities/places-filter'
import type { AtlasGrouping, Groupings, RegionSeed } from '../../utilities/places-grouping'
import {
	groupRecords,
	groupTravel,
	newRecordView,
	readRegionSeed,
} from '../../utilities/places-grouping'
import type { PaletteSource } from '../../utilities/places-palette'
import { isTrip, placesByTrip, showsTrip, tripSpots } from '../../utilities/places-trips'
import type { PlaceSelection } from '../../utilities/places-url'
import { NOTHING_SELECTED, selectedIds } from '../../utilities/places-url'
import type { PlaceView, RecordRegions } from '../../utilities/places-view'
import {
	drillInto,
	groupTrail,
	initialView,
	pickerRegions,
	regionsHolding,
	viewAtlas,
	viewCrumbs,
	viewKey,
	viewRegion,
	viewUp,
} from '../../utilities/places-view'
import type { VisitedRegions } from '../../utilities/places-visited'
import { visitedRegions } from '../../utilities/places-visited'
import { DayText } from '../day-text'
import { PlaceFilters } from '../place-filters'
import type { PlaceFormTarget, TripFormTarget } from '../place-form-drawer'
import type { PlaceActions, TripActions, VisitActions } from '../place-menu'
import type { ActionSourceInput } from '../place-palette'
import { PlacePalette, actionSource, placeSource, regionSource, tripSource } from '../place-palette'
import type { TripLink } from '../place-summary'
import { PlacesMap } from '../places-map'
import type { RecordTools } from '../record-details'
import { UserMenu } from '../user-menu'
import { VisitedLegend } from '../visited-legend'
import { LazyPanel } from './lazy-panel'
import { usePlaceLocation } from './use-place-location'

/**
 * The code of the indexes, of the form drawers, and of the summary drawers,
 * which a reader opens after the map, if at all. The indexes carry the data
 * grid, the forms carry the address search and the date picker, and the
 * drawers carry the lists and the ratings. Together they are more than a
 * quarter of the JavaScript of the page, so the page does not wait for them.
 */
const loadIndex = () => import('../places-index')

const loadTripsIndex = () => import('../trips-index')

const loadForm = () => import('../place-form-drawer')

const loadDrawer = () => import('../nearby-drawer')

/** Loads the code of the panels. {@link usePanelPrefetch} calls it in idle time. */
const loadPanels = () => Promise.all([loadIndex(), loadTripsIndex(), loadForm(), loadDrawer()])

/**
 * The five panels. {@link LazyPanel} renders them and tells where each gets a
 * Suspense boundary. They take no `loading` option: that gives each one a
 * boundary of its own, and a panel that the address opens then paints a frame
 * after the page.
 */
const PlacesIndex = dynamic(() => loadIndex().then((module) => module.PlacesIndex))

const PlaceFormDrawer = dynamic(() => loadForm().then((module) => module.PlaceFormDrawer))

const NearbyDrawer = dynamic(() => loadDrawer().then((module) => module.NearbyDrawer))

const TripsIndex = dynamic(() => loadTripsIndex().then((module) => module.TripsIndex))

const TripFormDrawer = dynamic(() => loadForm().then((module) => module.TripFormDrawer))

/**
 * The target of the form for a new place. It is held so that its identity is
 * stable, because the drawer takes a new target as a new open.
 */
const NEW_PLACE: PlaceFormTarget = { kind: 'place', place: null }

/** The target of the form for a new trip, held for the reason {@link NEW_PLACE} is. */
const NEW_TRIP: TripFormTarget = { trip: null }

/** The empty list of a kind with no records in play, held so its identity is stable. */
const NO_PLACES: Place[] = []

const NO_TRIPS: Trip[] = []

/** The ids of a summary drawer that is closed, held so its identity is stable. */
const NO_IDS: string[] = []

/** What the region picker calls itself, per atlas. */
const REGION_LABEL = {
	states: 'All states',
	countries: 'All countries',
}

/** The lists of {@link inRegion}, by `byRegion`, then by `filtered`, then by `cut`. */
const inRegionLists = new WeakMap<
	ReadonlyMap<string, readonly MapRecord[]>,
	WeakMap<readonly MapRecord[], Map<string, MapRecord[]>>
>()

/**
 * The records of `filtered` that `byRegion` puts in `cut`, or all of them when
 * `cut` is `null`.
 *
 * Kept for the module, so the hidden map of a view and the map of the same view
 * get one array. The map clusters its points again for a new array, and a new
 * array on the click that shows a preloaded map was that work again.
 */
function inRegion<T extends MapRecord>(
	filtered: T[],
	byRegion: ReadonlyMap<string, readonly MapRecord[]>,
	cut: string | null,
): T[] {
	if (cut === null) return filtered

	let byList = inRegionLists.get(byRegion)

	if (byList === undefined) {
		byList = new WeakMap()

		inRegionLists.set(byRegion, byList)
	}

	let byCut = byList.get(filtered)

	if (byCut === undefined) {
		byCut = new Map()

		byList.set(filtered, byCut)
	}

	const held = byCut.get(cut)

	// The list holds records of `filtered`, which are each a `T`.
	if (held !== undefined) return held as T[]

	const ids = new Set(byRegion.get(cut)?.map((record) => record.id) ?? [])

	const list = filtered.filter((record) => ids.has(record.id))

	byCut.set(cut, list)

	return list
}

/**
 * The view that the region picker of the bar opens: the view cut to `region`,
 * or the view one step up when the reader clears the pick. The top view stays
 * where it is.
 */
function drillOrUp(view: PlaceView, region: string | null): PlaceView {
	return region === null ? (viewUp(view) ?? view) : drillInto(view, region)
}

/**
 * The records of the last step of `trail`: a state's where the trail reached
 * one, the drawn region's otherwise. Empty where the trail is empty.
 */
function trailItems(
	trail: readonly string[],
	byState: ReadonlyMap<string, readonly MapRecord[]>,
	byRegion: ReadonlyMap<string, readonly MapRecord[]>,
): readonly MapRecord[] {
	const deepest = trail[trail.length - 1]

	if (deepest === undefined) return []

	return (trail.length > 1 ? byState : byRegion).get(deepest) ?? []
}

/**
 * What the summary drawer of one kind stands for: the picked records, read
 * back through the live list, the regions they stand in, and the records of
 * the last of those regions.
 *
 * The selection is ids rather than the records themselves, because a record
 * here is a snapshot: read back through the live list, an edit reaches the open
 * panel and a delete closes it, where a held record would go on showing what
 * the store dropped.
 *
 * A summary dot on the world map often merges one town's worth of records, so
 * where the whole group shares a state the trail says so and the list is that
 * state's. The country it drew in is the coarser answer to a question the
 * reader can see the answer to. The last step's records are empty where
 * nothing holds the group, which the panel reads as "stand the picked group in
 * for a list".
 */
function useSummary(
	ids: readonly string[],
	records: readonly MapRecord[],
	states: AtlasGrouping,
	drawn: AtlasGrouping,
	cut: string | null,
) {
	const items = useMemo(() => {
		if (ids.length === 0) return []

		const byId = new Map(records.map((record) => [record.id, record]))

		return ids.map((id) => byId.get(id)).filter((record) => record !== undefined)
	}, [ids, records])

	const opened = regionOfFirst(items, drawn.regions, cut)

	const trail = useMemo(
		() => groupTrail(opened, items, states.regions, states.points),
		[opened, items, states],
	)

	const regionItems = useMemo(
		() => trailItems(trail, states.byRegion, drawn.byRegion),
		[trail, states.byRegion, drawn.byRegion],
	)

	return { items, trail, regionItems }
}

/** The selection of one record. */
function only(kind: RecordKind, record: MapRecord): PlaceSelection {
	return { ...NOTHING_SELECTED, [kind]: [record.id] }
}

/** Whether a view is cut to one country, which draws the fine atlas. */
function isCountryView(view: PlaceView): boolean {
	return viewAtlas(view) === 'countries' && viewRegion(view) !== null
}

/**
 * The geometry that the map of `view` draws: the one country that the view is
 * cut to, or else the whole atlas of the view. `null` while a country that the
 * world map does not have loads.
 */
function viewRegions(view: PlaceView, countries: CountryAtlas) {
	const atlas = viewAtlas(view)

	const cut = viewRegion(view)

	return atlas === 'countries' && cut !== null ? countries.map(cut) : atlasRegions(atlas)
}

/**
 * The props of a map for `view`, from the same sources as the map that shows:
 * the atlas that the view draws, the filtered records in its cut, and the
 * visited regions of that atlas.
 */
function mapForView(
	view: PlaceView,
	sources: {
		countries: CountryAtlas
		groupings: Groupings
		places: Place[]
		trips: Trip[]
		visited: VisitedRegions
	},
) {
	const atlas = viewAtlas(view)

	const cut = viewRegion(view)

	const { byRegion, points } = sources.groupings[atlas]

	return {
		view,
		regions: viewRegions(view, sources.countries),
		places: inRegion(sources.places, byRegion, cut),
		trips: inRegion(sources.trips, byRegion, cut),
		tripPoints: points,
		visited: sources.visited[atlas],
	}
}

/** What a delete removes: a whole place, or one of its visits. */
type Deletion = { place: Place; visit: Visit | null }

/**
 * Whether a delete removes the whole place. A place keeps at least one visit,
 * so a delete of its only visit also deletes the place.
 */
function deletesPlace({ place, visit }: Deletion): boolean {
	return visit === null || place.visits.length === 1
}

/**
 * The question before a delete. It names the place, or the day of the visit.
 * When the visit is the only one, it also says that the place goes with it.
 */
function deleteQuestion(deletion: Deletion): ConfirmOptions {
	const { place, visit } = deletion

	return {
		title:
			visit === null ? (
				`Delete "${place.name}"?`
			) : (
				<>
					Delete the visit on <DayText value={visit.visitedAt} />?
				</>
			),
		description:
			visit !== null && deletesPlace(deletion)
				? `This is the only visit to "${place.name}", so the place is deleted too.`
				: undefined,
		confirm: { label: 'Delete', color: 'red' },
	}
}

/**
 * The question before a delete of a trip. It names the trip and says that its
 * places stay, because a reader can read "delete the trip" as "delete what I
 * did on it".
 */
function deleteTripQuestion(trip: Trip): ConfirmOptions {
	return {
		title: `Delete "${trip.name}"?`,
		description: 'Its places and their visits stay in My places.',
		confirm: { label: 'Delete', color: 'red' },
	}
}

/**
 * Fetches the code of the panels when the main thread is idle after the mount,
 * and tells when all of it has loaded. `useIdleLoad` schedules the fetch. The
 * browser runs the code of a chunk when it arrives, so a fetch at the mount ran
 * it while the page hydrated.
 *
 * The app renders each panel closed from that point on. The render that first
 * shows a lazy panel suspends, also when its code is in the cache, and React
 * holds the content of a boundary that showed its fallback for 300 ms
 * (`FALLBACK_THROTTLE_MS`). A panel that suspended on its first open thus came
 * up about 300 ms after the tap. A closed panel suspends while nothing is on
 * the screen, and the first open renders it at once.
 */
function usePanelPrefetch(): boolean {
	return useIdleLoad(loadPanels) !== undefined
}

/** Props for {@link PlacesHeader}. */
type PlacesHeaderProps = {
	user: User
	/** The page trail, as steps that navigate. */
	steps: readonly TrailStep[]
	paletteSources: PaletteSource[]
	/** The one region that the view is cut to, or `null`. */
	cut: string | null
	/** The number of places and of trips that the bar admits in the cut. */
	counts: Record<RecordKind, number>
	records: ActionSourceInput
}

/** A count for the user menu: only where the view is cut to one region, and only above zero. */
function cutCount(cut: string | null, count: number): number | undefined {
	return cut !== null && count > 0 ? count : undefined
}

/**
 * The header over the map: the page trail, the palette, the appearance
 * settings, and the user menu.
 */
function PlacesHeader({ user, steps, paletteSources, cut, counts, records }: PlacesHeaderProps) {
	return (
		<Flex
			justify="between"
			align="center"
			gap="md"
			className="shrink-0 border-b border-zinc-950/10 dark:border-white/10 px-6 py-4"
		>
			{/* The title is the trail: "Places" alone at the top, and a step per level
				    under it, where every crumb but the last is the way back. It carries the
				    heading's own size rather than the breadcrumb's, so the line reads as the
				    page title it is and does not shrink on a drill.

				    `min-w-0` on the wrapper is what lets the trail give way at all: without
				    it this flex child holds its full width and pushes the controls beside it
				    off the row instead of truncating. `flex-1` gives the trail the row's full
				    width, which is the room of its fit. */}
			<div className="flex-1 min-w-0">
				<Trail className="text-xl/8" steps={steps} />
			</div>

			<Flex
				gap="lg"
				align="center"
				className="shrink-0 density-min-h-[5.5,6.5,7.5,8.5,9.5] density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
			>
				<PlacePalette sources={paletteSources} />

				<AppearanceSettings variant="flush" />

				{/* A count shows only where the view is cut to one region, because it
					    is the count of that region: the length of the list of the bar,
					    narrowed to the cut. */}
				<UserMenu
					user={user}
					count={cutCount(cut, counts.places)}
					tripCount={cutCount(cut, counts.trips)}
					{...records}
				/>
			</Flex>
		</Flex>
	)
}

/**
 * The region that holds the first record of `selected`, or `null` where
 * nothing is selected or no region holds it. A trip can be in more than one
 * region. The region that the view is cut to then comes first, and after it the
 * one that holds each record of `selected`.
 */
function regionOfFirst(
	selected: readonly MapRecord[],
	regions: RecordRegions,
	cut: string | null,
): string | null {
	const names = selected[0] === undefined ? [] : (regions.get(selected[0].id) ?? [])

	if (cut !== null && names.includes(cut)) return cut

	const shared = names.find((name) =>
		selected.every((record) => regions.get(record.id)?.includes(name)),
	)

	return shared ?? names[0] ?? null
}

/**
 * The view of a preload request that is still live: one that came from the
 * view `here`, and that goes to another view. Else `null`.
 */
function livePreload(
	preload: { from: string; view: PlaceView } | null,
	here: string,
): PlaceView | null {
	if (preload === null || preload.from !== here) return null

	return viewKey(preload.view) === here ? null : preload.view
}

/**
 * A target of a form drawer, and the number of its opens. An open can have no
 * target here, because the address holds the form of a new record.
 * The drawer takes the number as its key.
 */
type HeldForm<T> = { target: T | null; opens: number }

/**
 * A held form target, the function that sets it, and the function that counts a
 * new open with no held target. Each target that the first function sets is a new
 * open too, and adds one to the number of the opens. A close sets `null` and
 * keeps the number.
 *
 * A new open must mount the drawer again. A drawer that is already open can be
 * under a panel that opened after it, such as My places over the Add place
 * form. An edit from that panel only changed the target of the open drawer, so
 * the form stayed under the panel. A new mount opens a new overlay, and the
 * overlay that opened last paints on top.
 */
function useHeldForm<T>() {
	const [held, setHeld] = useState<HeldForm<T>>({ target: null, opens: 0 })

	const set = useCallback(
		(target: T | null) =>
			setHeld((prev) => ({ target, opens: target === null ? prev.opens : prev.opens + 1 })),
		[],
	)

	const reopen = useCallback(() => setHeld((prev) => ({ target: null, opens: prev.opens + 1 })), [])

	return [held, set, reopen] as const
}

/**
 * What the two form drawers write, each `null` while its drawer is closed, and
 * the key of each drawer ({@link useHeldForm}).
 *
 * An edit, or a new place from a trip, is held here. A plain new record is
 * not: the address holds it, so that a reload or a shared link opens the form
 * again. A close of either drawer clears both, because one form is open at a
 * time.
 *
 * @param beside - A key of the panels that the address opens beside the form, or
 * `null` where it opens none. A change of it since the open of a form tells that a
 * panel can be over the form.
 */
function useFormTargets(
	adding: RecordKind | null,
	setAdding: (adding: RecordKind | null) => void,
	beside: string | null,
) {
	const [{ target: form, opens: formOpens }, setForm, reopenForm] = useHeldForm<PlaceFormTarget>()

	const [{ target: tripForm, opens: tripOpens }, setTripForm, reopenTripForm] =
		useHeldForm<TripFormTarget>()

	// The panels at the last press of an Add action.
	const [openedBeside, setOpenedBeside] = useState<string | null>(null)

	// A panel that goes away and comes back is over the form, so a change of the
	// panels ends what the last press tells.
	if (openedBeside !== null && openedBeside !== beside) setOpenedBeside(null)

	// Whether the form of a new record is the top panel. It then stays as it is,
	// because a new mount loses the new photos of the entry.
	const onTop = form === null && tripForm === null && (beside === null || beside === openedBeside)

	// The address can hold the form already, and an edit or a panel can be open
	// over it, so each other press of an Add action is a new open.
	const openNew = useCallback(
		(kind: RecordKind) => {
			if (onTop && adding === kind) return

			setOpenedBeside(beside)

			setForm(null)

			setTripForm(null)

			if (kind === 'places') reopenForm()
			else reopenTripForm()

			setAdding(kind)
		},
		[onTop, adding, beside, setForm, setTripForm, reopenForm, reopenTripForm, setAdding],
	)

	const closeForms = useCallback(
		(open: boolean) => {
			if (open) return

			setForm(null)

			setTripForm(null)

			if (adding !== null) setAdding(null)
		},
		[adding, setAdding, setForm, setTripForm],
	)

	return {
		formTarget: form ?? (adding === 'places' ? NEW_PLACE : null),
		tripTarget: tripForm ?? (adding === 'trips' ? NEW_TRIP : null),
		setForm,
		setTripForm,
		formKey: formOpens,
		tripKey: tripOpens,
		openNew,
		closeForms,
	}
}

/** The error of the places, or of the country that the map cannot draw, over the top of the map. */
function PlacesError({ error }: { error: Error | null }) {
	if (!error) return null

	return (
		<div className="absolute inset-x-0 top-0 p-6">
			<Alert severity="error">
				<Text>{error.message}</Text>
			</Alert>
		</div>
	)
}

/**
 * The app: a map filling the screen, a header over it, and the drawers that
 * dock from the bottom.
 *
 * It owns every piece of state the panels share (the filter, the view, and
 * which record is open), because each of them is read by more than one child
 * and none of them belongs to a single panel. `user` is the signed-in user, for
 * the menu. `places` and `trips` are the records that the page read on the
 * server. With them, the filter bar and the squares are correct on the first
 * paint. `regions` is the region of
 * each of those records (`regionSeed`), so the hydration does not test each
 * position against the atlas again.
 */
export function PlacesApp({
	user,
	places: initialPlaces,
	trips: initialTrips,
	regions: initialRegions,
}: {
	user: User
	places: Seed<Place[]>
	trips: Seed<Trip[]>
	regions: RegionSeed
}) {
	const { data: places, error } = usePlaces(initialPlaces)

	const { data: trips } = useTrips(initialTrips)

	const addPlace = useAddPlace()

	const savePlace = useSavePlace()

	const deletePlace = useDeletePlace()

	const deleteVisit = useDeleteVisit()

	const addTrip = useAddTrip()

	const saveTrip = useSaveTrip()

	const orderTrip = useOrderTrip()

	const deleteTrip = useDeleteTrip()

	// Where the reader is: the view, the filter, what the open panel stands for,
	// the step of its trail that it shows, and the index that is up, all read from
	// the address bar rather than held here. `view` is `null` until the address
	// states one, which is what leaves the opening rule below to say it exactly
	// once.
	const {
		view: stated,
		filter,
		tinted,
		selected,
		step,
		listing,
		adding,
		setView,
		setFilter,
		setTinted,
		setSelected,
		setStep,
		setListing,
		backToList,
		settleView,
		openAt,
		toHref,
		toStepHref,
		listHref,
		setAdding,
	} = usePlaceLocation()

	const beside =
		listing === null && selectedIds(selected).length === 0
			? null
			: JSON.stringify([listing, selected, step])

	const { formTarget, tripTarget, formKey, tripKey, setForm, setTripForm, openNew, closeForms } =
		useFormTargets(adding, setAdding, beside)

	const confirm = useConfirm()

	const intl = useIntl()

	// A delete is the one action here the reader cannot undo (the store keeps
	// no history), so it is the one that asks first. It names the record, because
	// a reader who opened a summary has several in front of them.
	const remove = useCallback(
		async (deletion: Deletion) => {
			if (!(await confirm(deleteQuestion(deletion)))) return

			const { place, visit } = deletion

			// The delete of the last visit deletes the place. `useDeleteVisit`
			// decides that on the cached place, which an earlier delete can change.
			if (visit === null) {
				deletePlace.mutate(place.id)

				return
			}

			deleteVisit.mutate({ place, visit })
		},
		[confirm, deletePlace.mutate, deleteVisit.mutate],
	)

	const removeTrip = useCallback(
		async (trip: Trip) => {
			if (await confirm(deleteTripQuestion(trip))) deleteTrip.mutate(trip.id)
		},
		[confirm, deleteTrip.mutate],
	)

	// What the menus of a place and of a visit do, in every spot that shows one.
	// Held, because the index columns and the palette source are memos keyed on it.
	const actions = useMemo<PlaceActions & VisitActions>(
		() => ({
			onAddVisit: (place) => setForm({ kind: 'visit', place, visit: null }),
			onEdit: (place) => setForm({ kind: 'place', place }),
			onDelete: (place) => void remove({ place, visit: null }),
			onEditVisit: (place, visit) => setForm({ kind: 'visit', place, visit }),
			onDeleteVisit: (place, visit) => void remove({ place, visit }),
		}),
		[remove, setForm],
	)

	// What the menu of a trip does, held for the same reason.
	const tripActions = useMemo<TripActions>(
		() => ({
			onAddPlace: (trip) => setForm({ kind: 'place', place: null, trip }),
			onEditTrip: (trip) => setTripForm({ trip }),
			onDeleteTrip: (trip) => void removeTrip(trip),
		}),
		[removeTrip, setForm, setTripForm],
	)

	// Both kinds as one collection, the places first. A point of the map and the
	// panel over it can stand for both kinds, and the ids of places and trips are
	// distinct, so one grouping says where each record is.
	const records = useMemo<MapRecord[]>(() => [...places, ...trips], [places, trips])

	// The regions that the server gave the records of the page. A record that is
	// new or that moved since then is not in them.
	const [settled] = useState(() =>
		readRegionSeed(initialPlaces.data, initialTrips.data, initialRegions),
	)

	// The geometry of the countries: the fine atlas once it is here, and the
	// outlines of the world map until then. The load starts further down, because
	// what needs it follows from the groupings.
	const { data: countries = WORLD_COUNTRIES } = useQuery({ ...countryAtlasQuery, enabled: false })

	// Where each record is. Memoized, because it walks every record and the app
	// re-renders on each drawer, filter, and drill.
	const groupings = useMemo(
		() => groupTravel(places, trips, settled, countries),
		[places, trips, settled, countries],
	)

	// Read off every place, so a trip lists its places whatever the bar admits.
	const { tripPlaces } = groupings

	const today = useToday()

	// The regions that hold a visit. Read off every place and not the ones that the
	// bar admits: a filter changes which dots show, not where the reader has been.
	const visited = useMemo(() => visitedRegions(groupings, today), [groupings, today])

	// The view: the address's, or the smallest geography this app draws that holds
	// every record until the address states one. The atlases are in the code and
	// the records come from the server, so the opening rule reads the whole answer
	// on the first render.
	const opening = initialView(groupings.stateById, groupings.located)

	const view = stated ?? opening

	// The opening view, written down on the mount. Until it is, "the world" and
	// "nothing stated yet" are the same empty address, and a reader who walked out
	// to the world would be sent back by their own reload. It carries no history
	// entry, so the Back button still leaves the app rather than stepping through a
	// view the reader never chose.
	useEffect(() => {
		if (stated === null) settleView(opening)
	}, [stated, opening, settleView])

	const atlas = viewAtlas(view)

	const panelsLoaded = usePanelPrefetch()

	const regions = viewRegions(view, countries)

	// The one region the view is cut to, which the picker and the crumbs share.
	const cut = viewRegion(view)

	const drawn = groupings[atlas]

	// The index gets the states only where the region column is not already the
	// state. Inside the United States the two columns would say the same.
	const indexStates = atlas === 'states' ? undefined : groupings.states.regions

	// The regions the bar's picker offers. Among countries, only the ones that
	// hold a record: the palette reaches every other one. Among states the
	// picker is the only list, so it keeps every state the atlas draws. Read off
	// the unfiltered records for the reason the groupings are.
	const pickedRegions = useMemo(
		() =>
			atlas === 'states'
				? [...atlasNames('states')].sort((a, b) => a.localeCompare(b))
				: pickerRegions(regionsHolding(records, groupings.countries.regions), cut),
		[atlas, records, groupings.countries, cut],
	)

	// What the summary drawer stands for: the places and the trips of the picked
	// point, as one list. Under an index the selection is the record that the
	// reader went into from it, which the drawer of the index shows.
	const summaryIds = useMemo(
		() => (listing === null ? selectedIds(selected) : NO_IDS),
		[listing, selected],
	)

	const summary = useSummary(summaryIds, records, groupings.states, drawn, cut)

	const hasTrips = trips.length > 0

	// What the bar admits, then what the view holds, in that order, because the
	// view is a frame over the filtered set and not a filter of its own.
	const filtered = useMemo(
		() => (showsKind(filter, 'places', hasTrips) ? filterPlaces(places, filter) : NO_PLACES),
		[places, filter, hasTrips],
	)

	const filteredTrips = useMemo(
		() =>
			showsKind(filter, 'trips', hasTrips) ? filterTrips(trips, filter, tripPlaces) : NO_TRIPS,
		[trips, filter, hasTrips, tripPlaces],
	)

	const shown = useMemo(
		() => inRegion(filtered, drawn.byRegion, cut),
		[filtered, cut, drawn.byRegion],
	)

	const shownTrips = useMemo(
		() => inRegion(filteredTrips, drawn.byRegion, cut),
		[filteredTrips, cut, drawn.byRegion],
	)

	// The view that the reader is about to open, and the view that the reader was
	// on when the request came. The map for it renders hidden, keyed on the view,
	// so a pick shows a map that React already rendered. A request from a view
	// that the reader left is stale, and nothing renders for it.
	const [preload, setPreload] = useState<{ from: string; view: PlaceView } | null>(null)

	const here = viewKey(view)

	const preloaded = livePreload(preload, here)

	// Loads the fine atlas when a country opens or is about to, and when a record
	// that the server did not place got its country from the world map.
	const { error: atlasError } = useQuery({
		...countryAtlasQuery,
		enabled:
			groupings.guessed || isCountryView(view) || (preloaded !== null && isCountryView(preloaded)),
	})

	// The palette and the map both ask for it: the palette for the region of its
	// active row, and the map for the region that the pointer stays on.
	const preloadView = useCallback(
		(next: PlaceView) => setPreload({ from: here, view: next }),
		[here],
	)

	const handlePreload = useCallback(
		(region: string) => preloadView(drillInto(view, region)),
		[preloadView, view],
	)

	// The props of the hidden map, from the same sources as the visible map.
	const preloadedMap = useMemo(
		() =>
			preloaded === null
				? null
				: mapForView(preloaded, {
						countries,
						groupings,
						places: filtered,
						trips: filteredTrips,
						visited,
					}),
		[preloaded, countries, filtered, filteredTrips, groupings, visited],
	)

	// Held, because the drawer keys its own trail on this: a fresh arrow each
	// render would rebuild those steps whatever else stayed still.
	const handleNavigate = useCallback(
		(region: string) => setView(drillInto(view, region)),
		[view, setView],
	)

	const getRegionHref = useCallback(
		(region: string) => toHref(drillInto(view, region), NOTHING_SELECTED, null),
		[view, toHref],
	)

	// The focus that the next map takes, from the map or the crumb that a change of
	// the view removes or hides.
	const heldFocusRef = useRef<HeldFocus | null>(null)

	// The page's own trail, as steps that navigate. Every crumb but the last goes
	// back to the view it names; the last is where the reader is and leads nowhere.
	const pageTrail = useMemo(
		() =>
			viewCrumbs(view).map((crumb, index, crumbs) => ({
				label: crumb.label,
				link:
					index === crumbs.length - 1
						? undefined
						: {
								href: toHref(crumb.view, NOTHING_SELECTED, null),
								// The step that the reader picks becomes the last one, which is not a
								// link, so its focus goes to the map that it opens.
								onPick: () => {
									heldFocusRef.current = heldFocus(document.body)

									setView(crumb.view)
								},
							},
			})),
		[view, setView, toHref],
	)

	// The view that a record opens in, for the two opens and the link of a trip. A
	// trip that goes nowhere yet leaves the map where it is.
	const recordView = useCallback(
		(record: MapRecord) => groupings.getView(record) ?? view,
		[groupings, view],
	)

	// Opens one record on the view that `recordView` gives, in one step: the view
	// and the selection are both the address, so writing them apart would leave a
	// history entry standing on a map the reader never saw, and the second write
	// would drop the first. `from` is the index that the record is a step of.
	const openRecord = useCallback(
		(kind: RecordKind, record: MapRecord, from: RecordKind | null) =>
			openAt(recordView(record), only(kind, record), from),
		[openAt, recordView],
	)

	const openPlace = useCallback((place: Place) => openRecord('places', place, null), [openRecord])

	const openTrip = useCallback((trip: Trip) => openRecord('trips', trip, null), [openRecord])

	const queryClient = useQueryClient()

	// The positions of a record that a form just stored. The cache has the places
	// of a new trip by then, and this render does not.
	const storedSpots = useCallback(
		(record: MapRecord): readonly Located[] => {
			if (!isTrip(record)) return [record]

			const held = queryClient.getQueryData<Place[]>(placesKeys.all) ?? []

			return tripSpots(record, placesByTrip(held, [record]).get(record.id))
		},
		[queryClient],
	)

	// Waits for the fine atlas where only it can tell the country of a record that
	// a form just stored. The form holds its pending state until then, so the
	// record opens in the correct country. A new visit to a place on record also
	// opens the place. With no atlas, the world map answers.
	const settleStored = useCallback(
		async <T extends MapRecord>(record: T): Promise<T> => {
			if (groupRecords(storedSpots(record)).guessed) {
				await queryClient.ensureQueryData({ ...countryAtlasQuery, retry: false }).catch(() => {})
			}

			return record
		},
		[queryClient, storedSpots],
	)

	// Opens a record that a form just stored, which the groupings of this render
	// do not have yet.
	const openStored = useCallback(
		(kind: RecordKind, record: MapRecord) =>
			openAt(
				newRecordView(storedSpots(record), queryClient.getQueryData(countryAtlasQuery.queryKey)) ??
					view,
				only(kind, record),
				null,
			),
		[openAt, queryClient, storedSpots, view],
	)

	// The record that the reader went into from an index, or `null` on its list.
	const opened = useMemo(() => {
		if (listing === null) return null

		const [id] = selectedIds(selected)

		return records.find((record) => record.id === id) ?? null
	}, [listing, selected, records])

	// The address names a record that is not there, after a delete or in an old
	// link. The drawer shows the list then, so the address and the map go back to
	// the list too.
	const lost = listing !== null && opened === null && selectedIds(selected).length > 0

	useEffect(() => {
		if (lost) backToList('stay')
	}, [lost, backToList])

	// The trips by id, held apart from the link below, which changes with the
	// address while the trips do not.
	const tripsById = useMemo(() => new Map(trips.map((trip) => [trip.id, trip])), [trips])

	// The way from a visit to its trip, in the place drawer. The link's address
	// is the one the open writes.
	const tripLink = useMemo<TripLink>(
		() => ({
			trips: tripsById,
			href: (trip) => toHref(recordView(trip), only('trips', trip), listing),
			open: (trip) => openRecord('trips', trip, listing),
		}),
		[tripsById, toHref, recordView, openRecord, listing],
	)

	// The palette's sources. Each has its own memo, so a change to one does not
	// build the others again: the regions sort more than 200 names.
	const placeCommands = useMemo(
		() => placeSource(places, openPlace, actions),
		[places, openPlace, actions],
	)

	const tripCommands = useMemo(
		() => tripSource(trips, groupings.formatWhere, openTrip, tripActions),
		[trips, groupings, openTrip, tripActions],
	)

	// Every region of both atlases, whatever the view draws, so a reader can go to
	// a country that holds no places, or to a state from anywhere.
	const regionCommands = useMemo(
		() =>
			regionSource({
				countries: atlasNames('countries'),
				states: atlasNames('states'),
				countryRecords: groupings.countries.byRegion,
				stateRecords: groupings.states.byRegion,
				goTo: setView,
				preload: preloadView,
				formatNumber: intl.formatNumber,
			}),
		[groupings.countries, groupings.states, setView, preloadView, intl.formatNumber],
	)

	const hasPlaces = places.length > 0

	// A list item shows only once there is a list to read. Over an empty store it
	// would open on an empty drawer. Held, because the palette source is a memo
	// keyed on it.
	const recordCommands = useMemo<ActionSourceInput>(
		() => ({
			onAdd: () => openNew('places'),
			onList: hasPlaces ? () => setListing('places') : undefined,
			onAddTrip: () => openNew('trips'),
			onListTrips: hasTrips ? () => setListing('trips') : undefined,
		}),
		[hasPlaces, hasTrips, openNew, setListing],
	)

	const actionCommands = useMemo(() => actionSource(recordCommands), [recordCommands])

	const paletteSources = useMemo(
		() =>
			hasTrips
				? [placeCommands, tripCommands, regionCommands, actionCommands]
				: [placeCommands, regionCommands, actionCommands],
		[hasTrips, placeCommands, tripCommands, regionCommands, actionCommands],
	)

	// What an open record needs, in the summary drawer and in the two indexes. A
	// record that opens another one keeps the index that the reader came from.
	const tools: RecordTools = {
		placeActions: actions,
		tripActions,
		tripLink,
		placesByTrip: tripPlaces,
		formatWhere: groupings.formatWhere,
		onOpenPlace: (place) => openRecord('places', place, listing),
		onOrderTrip: (trip, visitIds) => orderTrip.mutate({ id: trip.id, visitIds }),
	}

	const indexFrame = {
		onOpenChange: () => setListing(null),
		opened,
		onBack: () => backToList('walk'),
		backHref: listHref,
		tools,
	}

	return (
		<Flex direction="col" className="h-full">
			{/* The panels come first in the document, ahead of the map. A panel that
			    the address opens renders in place on the server, and the browser can
			    paint a document that it has not parsed to the end. After the map, the
			    panel could miss that paint, and the map showed for a frame with no
			    panel over it. Each panel covers the page from a layer of its own, so
			    the order changes nothing on the screen. */}

			{/* One drawer for every write of a place, opened on a place to edit it
			    and on nothing to add one. Two would be the same seven fields twice. */}
			<LazyPanel open={formTarget !== null} loaded={panelsLoaded}>
				<PlaceFormDrawer
					key={formKey}
					target={formTarget}
					userId={user.id}
					places={places}
					trips={trips}
					view={view}
					onOpenChange={closeForms}
					onAddVisit={(place, entry) => {
						setForm({ kind: 'visit', place, visit: null, entry, trip: formTarget?.trip })

						if (adding !== null) setAdding(null)
					}}
					onOpenPlace={(place) => {
						// A place that shows in an open trip leaves the trip open, so the
						// reader can add the next one.
						if (!showsTrip(place, { listing, selected, step })) openStored('places', place)
					}}
					countries={countries}
					onSubmit={async (draft) => {
						const place = formTarget?.place ?? null

						if (place === null) return settleStored(await addPlace.mutateAsync(draft))

						const saved = await savePlace.mutateAsync({ id: place.id, draft })

						// The visit that takes the entry of a new place opens the place. An
						// edit opens nothing, so it does not wait.
						return formTarget?.kind === 'visit' && formTarget.entry !== undefined
							? settleStored(saved)
							: saved
					}}
				/>
			</LazyPanel>

			<LazyPanel open={tripTarget !== null} loaded={panelsLoaded}>
				<TripFormDrawer
					key={tripKey}
					target={tripTarget}
					userId={user.id}
					places={places}
					onOpenChange={closeForms}
					onOpenTrip={(trip) => openStored('trips', trip)}
					onSubmit={async (draft, stops) => {
						const trip = tripTarget?.trip ?? null

						if (trip !== null) return saveTrip.mutateAsync({ id: trip.id, draft })

						return settleStored((await addTrip.mutateAsync({ draft, stops })).trip)
					}}
				/>
			</LazyPanel>

			{/* The other index into the same set: the map answers what is near here,
			    and this answers where that place was. It reads the filtered list, so
			    the two never disagree about what is in play. */}
			<LazyPanel open={listing === 'places'} loaded={panelsLoaded}>
				<PlacesIndex
					{...indexFrame}
					open={listing === 'places'}
					places={filtered}
					regionsByPlace={drawn.regions}
					// The region the view is cut to, which the list opens on where it holds
					// anything. The reader came from that projection, so it is the narrowing
					// they already made; clearing the filter widens it back to the bar's.
					region={cut}
					statesByPlace={indexStates}
					onOpen={(place) => openRecord('places', place, 'places')}
				/>
			</LazyPanel>

			<LazyPanel open={listing === 'trips'} loaded={panelsLoaded}>
				<TripsIndex
					{...indexFrame}
					open={listing === 'trips'}
					trips={filteredTrips}
					regionsByTrip={drawn.regions}
					region={cut}
					statesByTrip={indexStates}
					onOpen={(trip) => openRecord('trips', trip, 'trips')}
				/>
			</LazyPanel>

			<LazyPanel open={summary.items.length > 0} loaded={panelsLoaded}>
				<NearbyDrawer
					picked={summaryIds}
					items={summary.items}
					trail={summary.trail}
					regionItems={summary.regionItems}
					step={step}
					onStepChange={setStep}
					getStepHref={toStepHref}
					onNavigate={handleNavigate}
					getRegionHref={getRegionHref}
					onOpenChange={() => setSelected(NOTHING_SELECTED)}
					tools={tools}
				/>
			</LazyPanel>

			<PlacesHeader
				user={user}
				steps={pageTrail}
				paletteSources={paletteSources}
				cut={cut}
				counts={{ places: shown.length, trips: shownTrips.length }}
				records={recordCommands}
			/>

			{/* The bar shows only when there are records to filter. They come from
			    the server, so the bar is there on the first paint and the map under
			    it never changes size. A reader with no records never sees it. */}
			{records.length > 0 ? (
				// No padding on this wrapper: the rail carries its own, so the whole
				// padded band sits inside the scroll container and a wheel anywhere over
				// it scrolls, including the strip above and below the controls.
				<div className="shrink-0 border-b border-zinc-950/10 dark:border-white/10">
					<PlaceFilters
						value={filter}
						onValueChange={setFilter}
						regionNames={pickedRegions}
						regionLabel={REGION_LABEL[atlas]}
						drilled={cut}
						onDrill={(region) => setView(drillOrUp(view, region))}
						hasTrips={hasTrips}
					/>
				</div>
			) : null}

			<div className="relative min-h-0 flex-1">
				{/* Each map is keyed on its view. When the reader goes to the view of the
				    hidden map, React keeps that map and shows it, and does not render a
				    new one. `<Activity>` renders the hidden map at a low priority and
				    starts none of its effects until it shows. */}
				<Activity key={here}>
					<PlacesMap
						regions={regions}
						places={shown}
						trips={shownTrips}
						tripPoints={drawn.points}
						view={view}
						visited={visited[atlas]}
						tinted={tinted}
						onDrill={(region) => setView(drillInto(view, region))}
						onPreload={handlePreload}
						selected={selected}
						onSelect={setSelected}
						heldFocusRef={heldFocusRef}
					/>
				</Activity>

				{preloadedMap === null ? null : (
					<Activity key={viewKey(preloadedMap.view)} mode="hidden">
						<PlacesMap
							regions={preloadedMap.regions}
							places={preloadedMap.places}
							trips={preloadedMap.trips}
							tripPoints={preloadedMap.tripPoints}
							view={preloadedMap.view}
							visited={preloadedMap.visited}
							tinted={tinted}
							onDrill={(region) => setView(drillInto(preloadedMap.view, region))}
							selected={NOTHING_SELECTED}
							onSelect={setSelected}
							heldFocusRef={heldFocusRef}
						/>
					</Activity>
				)}

				<VisitedLegend view={view} visited={visited} tinted={tinted} onTintedChange={setTinted} />

				<PlacesError error={error ?? (regions === null ? atlasError : null)} />
			</div>
		</Flex>
	)
}
