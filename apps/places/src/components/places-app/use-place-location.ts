'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import type { RecordKind } from '../../types'
import type { PlaceFilterValue } from '../../utilities/places-filter'
import type { PlaceLocation, PlacePanelStep, PlaceSelection } from '../../utilities/places-url'
import {
	NOTHING_SELECTED,
	PANEL_START,
	readAdding,
	readFilter,
	readListing,
	readLocation,
	readSelected,
	readStep,
	readTinted,
	readView,
	selectedIds,
	writeLocation,
} from '../../utilities/places-url'
import type { PlaceView } from '../../utilities/places-view'

/**
 * Whether a change is a step the reader can walk back out of.
 *
 * A drill, a crumb, an opened place, and a step inside the open panel are places
 * they went, so each earns a history entry and the browser's Back button undoes
 * it. Narrowing the bar is
 * not: a reader picking through categories would otherwise have to press Back
 * once per pick to leave the page they arrived on.
 */
export type PlaceStep = 'walk' | 'stay'

/** What {@link usePlaceLocation} hands back: where the reader is, and the ways to move them. */
export type PlaceLocationHandle = PlaceLocation & {
	/** Points the map somewhere, as a step the reader can walk back out of. */
	setView: (view: PlaceView) => void
	/** Narrows the bar, without a history entry of its own. */
	setFilter: (filter: PlaceFilterValue) => void
	/** Turns the tint of the visited regions on or off, without a history entry of its own. */
	setTinted: (tinted: boolean) => void
	/**
	 * Opens the panel on some records, or closes it with an empty selection. The
	 * panel opens at its start, whatever step it was on before.
	 */
	setSelected: (selected: PlaceSelection) => void
	/** Moves the open panel to a step of its trail, as a step the reader can walk back out of. */
	setStep: (step: PlacePanelStep) => void
	/** The address that {@link setStep} writes for the same step, for the link of a crumb. */
	toStepHref: (step: PlacePanelStep) => string
	/**
	 * Points the map somewhere and opens the panel there, as one step.
	 *
	 * One write, because both are the address: written apart, the first would
	 * leave a history entry standing on a map the reader never saw, and the second
	 * would be composed against the address the first had not yet landed.
	 *
	 * `listing` is the index that the panel is a step of, or `null` for a panel of
	 * its own.
	 */
	openAt: (view: PlaceView, selected: PlaceSelection, listing: RecordKind | null) => void
	/**
	 * The address that {@link openAt} writes for the same arguments, for a link
	 * that opens it from a new tab.
	 */
	toHref: (view: PlaceView, selected: PlaceSelection, listing: RecordKind | null) => string
	/**
	 * Opens the index of one kind on its list, or closes it with `null`, as a step
	 * the reader can walk back out of.
	 */
	setListing: (listing: RecordKind | null) => void
	/**
	 * Goes back from a record of the open index to its list, in the view that the
	 * list was on. The caller states the entry, because a crumb is a step of the
	 * reader and a deleted record is not.
	 */
	backToList: (entry: PlaceStep) => void
	/** The address that {@link backToList} writes, for the link of the crumb of the list. */
	listHref: string
	/**
	 * States the view the opening rule settled on, without a history entry.
	 *
	 * It is what makes the address authoritative from the first paint: until the
	 * view is written down, "the world" and "nothing written yet" are the same
	 * empty address, and a reader who walked out to the world would be sent back
	 * by their own reload.
	 */
	settleView: (view: PlaceView) => void
	/**
	 * Opens the form for a new record of one kind, or closes it with `null`,
	 * without a history entry. A step would let Back open the form again after a
	 * submit. A step to another view takes the open form with it.
	 */
	setAdding: (adding: RecordKind | null) => void
}

/**
 * One slice of the address, held by what it says rather than by the object it
 * was read from.
 *
 * `useSearchParams` hands back a new object on every write, so a location read
 * whole gives every slice a new identity whenever any one of them moves.
 * Downstream that is not free: `filter` and `selected` are memo keys for the
 * filtered list, the drawn points, and the clustering the map runs over them,
 * so opening a place used to re-cluster a map that had not changed.
 *
 * Keyed on what the reader answered and not on the fields it read, so nothing
 * outside the codec has to know which fields those are, and two addresses that
 * parse alike hold one value between them. The reader runs every render, which
 * is a handful of `getAll` calls; what it hands back is what holds.
 *
 * The held value is state, not a memo. The React Compiler sets the dependencies
 * of a memo from what its body reads, so a memo on the key alone recomputed on
 * each new `params` and kept nothing. When the key changes, the render stores
 * the new value, and React renders the component again before its children.
 */
function useSlice<T>(params: URLSearchParams, read: (params: URLSearchParams) => T): T {
	const value = read(params)

	const key = JSON.stringify(value)

	const [held, setHeld] = useState({ key, value })

	if (held.key === key) return held.value

	setHeld({ key, value })

	return value
}

/** What the app keeps in a history entry beside its address. */
type EntryState = {
	/** For a record of an open index: the view that its list was on. */
	listView: PlaceView | null
}

/** The view of the list that the current history entry holds, or `null`. */
function readListView(): PlaceView | null {
	const state: Partial<EntryState> | null = window.history.state

	return state?.listView ?? null
}

/**
 * The view of the list that the next history entry holds.
 *
 * A record takes the map to its own view, and the regions in the list follow the
 * view, so the way back to the list also needs the view that the list was on. A
 * step out of the list holds the view that it leaves, and each later step under
 * the list passes that view on. It is in the entry, so the Back button and a
 * reload each find the view of their own list.
 */
function nextListView(current: PlaceLocation, next: PlaceLocation): PlaceView | null {
	if (next.listing === null || selectedIds(next.selected).length === 0) return null

	const wasUnderList = current.listing === next.listing && selectedIds(current.selected).length > 0

	return wasUnderList ? readListView() : current.view
}

/** The parts of the address that go back to the list of an open index, in the view of the list. */
function getListParts(listView: PlaceView | null): Partial<PlaceLocation> {
	return {
		...(listView === null ? {} : { view: listView }),
		selected: NOTHING_SELECTED,
		step: PANEL_START,
	}
}

/** Calls `onChange` when the reader goes to another history entry. */
function subscribeToHistory(onChange: () => void) {
	window.addEventListener('popstate', onChange)

	return () => window.removeEventListener('popstate', onChange)
}

/** The address of `location` with the parts of `next` over it, at `pathname`. */
function buildHref(
	pathname: string,
	location: PlaceLocation,
	next: Partial<PlaceLocation>,
): string {
	const query = writeLocation({ ...location, ...next }).toString()

	return query === '' ? pathname : `${pathname}?${query}`
}

/**
 * The reader's place in the app, held in the address bar rather than in state.
 *
 * The address is the one source: every panel reads it, and each of the setters
 * writes it. Held in `useState` these were lost on reload, absent from a shared
 * link, and unreachable by the Back button, while both breadcrumb trails
 * rendered as links that went nowhere.
 */
export function usePlaceLocation(): PlaceLocationHandle {
	const params = useSearchParams()

	const pathname = usePathname()

	const view = useSlice(params, readView)

	const filter = useSlice(params, readFilter)

	const selected = useSlice(params, readSelected)

	const step = useSlice(params, readStep)

	const tinted = readTinted(params)

	const listing = readListing(params)

	const adding = readAdding(params)

	// Where the reader is, whole. Held rather than rebuilt, so a setter that
	// changes one part is not a new identity for the parts it leaves alone.
	const location = useMemo<PlaceLocation>(
		() => ({ view, filter, tinted, selected, step, listing, adding }),
		[view, filter, tinted, selected, step, listing, adding],
	)

	// Takes the parts that move and composes them over the parts that do not, so
	// each setter below states its own change and nothing else. It reads the
	// address of the render, because `toHref` runs during the render, also on the
	// server.
	const compose = useCallback(
		(next: Partial<PlaceLocation>) => buildHref(pathname, location, next),
		[location, pathname],
	)

	// Reads the address when it writes and not from the render, so the setters
	// keep their identity across writes. A new setter on each write made a new
	// palette source of each region command, a new trail, and new closures for
	// each panel that stays mounted while closed.
	const write = useCallback((next: Partial<PlaceLocation>, entry: PlaceStep) => {
		const { pathname: path, search } = window.location

		const current = readLocation(new URLSearchParams(search))

		const href = buildHref(path, current, next)

		const state: EntryState = { listView: nextListView(current, { ...current, ...next }) }

		// The form for a new record goes with the reader to the new entry. The entry
		// that they leave drops it, so Back does not open a form that they closed
		// or submitted in the meantime.
		if (entry === 'walk' && current.adding !== null) {
			const left: EntryState = { listView: readListView() }

			window.history.replaceState(left, '', buildHref(path, current, { adding: null }))
		}

		// The History API, not the router. The page reads the session and the
		// places on the server, and a router step runs the page again: each
		// open and each close of a place then waited on three gateway reads
		// before the drawer moved. The query is client state that the page
		// does not read, so the server has nothing new to send. Next patches
		// these two calls, so `useSearchParams` gets the new address, and Back
		// and Forward restore it from the router cache. The page does not
		// scroll, so no scroll step is necessary.
		if (entry === 'walk') window.history.pushState(state, '', href)
		else window.history.replaceState(state, '', href)
	}, [])

	const openAt = useCallback(
		(view: PlaceView, selected: PlaceSelection, listing: RecordKind | null) =>
			write({ view, selected, step: PANEL_START, listing }, 'walk'),
		[write],
	)

	const toHref = useCallback(
		(view: PlaceView, selected: PlaceSelection, listing: RecordKind | null) =>
			compose({ view, selected, step: PANEL_START, listing }),
		[compose],
	)

	const setView = useCallback(
		// The open panel is left behind by design: a place picked in one region is
		// not what the reader is looking at once they have gone somewhere else, so
		// pointing the map is opening it on nothing.
		(view: PlaceView) => openAt(view, NOTHING_SELECTED, null),
		[openAt],
	)

	const backToList = useCallback(
		(entry: PlaceStep) => write(getListParts(readListView()), entry),
		[write],
	)

	// The view of the list is in the history entry, which the server cannot read.
	// Two entries can have one address and two views, so the address alone does
	// not tell that the entry changed.
	const listHref = useSyncExternalStore(
		subscribeToHistory,
		() => compose(getListParts(readListView())),
		() => compose(getListParts(null)),
	)

	const settleView = useCallback((view: PlaceView) => write({ view }, 'stay'), [write])

	const setFilter = useCallback((filter: PlaceFilterValue) => write({ filter }, 'stay'), [write])

	const setTinted = useCallback((tinted: boolean) => write({ tinted }, 'stay'), [write])

	const setAdding = useCallback((adding: RecordKind | null) => write({ adding }, 'stay'), [write])

	const setSelected = useCallback(
		(selected: PlaceSelection) => write({ selected, step: PANEL_START, listing: null }, 'walk'),
		[write],
	)

	const setListing = useCallback(
		(listing: RecordKind | null) =>
			write({ selected: NOTHING_SELECTED, step: PANEL_START, listing }, 'walk'),
		[write],
	)

	const setStep = useCallback((step: PlacePanelStep) => write({ step }, 'walk'), [write])

	const toStepHref = useCallback((step: PlacePanelStep) => compose({ step }), [compose])

	return {
		view,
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
		toStepHref,
		setListing,
		backToList,
		listHref,
		settleView,
		openAt,
		toHref,
		setAdding,
	}
}
