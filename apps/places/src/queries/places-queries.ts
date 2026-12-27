'use client'

import type { QueryClient } from '@tanstack/react-query'
import { mutationOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import {
	createPlace,
	createTrip,
	deletePlace,
	deleteTrip,
	fetchPlaces,
	fetchTrips,
	orderTrip,
	savePlace,
	saveTrip,
} from '../api/places-api'
import type { Place, PlaceDraft, Trip, TripDraft, TripStop, Visit } from '../types'
import { placeDraft } from '../utilities/places-visits'

/**
 * The query keys, in one place. Both a reader and a writer name the places
 * entry, and an invalidation that spelled the key a second way would refresh
 * nothing.
 */
export const placesKeys = {
	all: ['places'] as const,
	trips: ['trips'] as const,
	tripOrder: ['trip-order'] as const,
}

/**
 * The time between two reads of the lists while the page shows, in milliseconds.
 * The address of a photo holds for at least 45 minutes, and this read gives a new
 * one before that.
 */
const PHOTO_REFRESH = 30 * 60 * 1000

/**
 * Every stored place.
 *
 * `initial` is the list that the page read on the server (see `seededQuery`).
 * It fills the cache before the first render, so the filter bar is there on the
 * first paint, and the map does not change size when the list lands. The query
 * refetches it when it goes stale, as with any other entry.
 */
export function usePlaces(initial: Seed<Place[]>) {
	return useQuery({
		queryKey: placesKeys.all,
		queryFn: ({ signal }) => fetchPlaces(signal),
		refetchInterval: PHOTO_REFRESH,
		...seededQuery(initial),
	})
}

/**
 * Every stored trip. `initial` is the list that the page read on the server, for
 * the same reason the places are: the Show filter, My trips, and the trip squares
 * must be right on the first paint.
 */
export function useTrips(initial: Seed<Trip[]>) {
	return useQuery({
		queryKey: placesKeys.trips,
		queryFn: ({ signal }) => fetchTrips(signal),
		refetchInterval: PHOTO_REFRESH,
		...seededQuery(initial),
	})
}

/**
 * `written` merged into a cached list: a stored record takes the position of
 * its old copy, and a new one goes first, as a new record does on an add.
 */
export function mergeById<T extends { id: string }>(
	held: readonly T[] | undefined,
	written: readonly T[],
): T[] {
	const list = held ?? []

	const byId = new Map(written.map((record) => [record.id, record]))

	const kept = list.map((record) => byId.get(record.id) ?? record)

	const known = new Set(list.map((record) => record.id))

	return [...written.filter((record) => !known.has(record.id)), ...kept]
}

/**
 * Adds a trip with its stops. The route answers with the trip and every place
 * its stops wrote, so both cached lists take the stored records without a
 * refetch.
 */
export function useAddTrip() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ draft, stops }: { draft: TripDraft; stops: TripStop[] }) =>
			createTrip(draft, stops),
		// The form shows the error.
		meta: { inlineError: true },
		onSuccess: ({ trip, places }) => {
			client.setQueryData<Trip[]>(placesKeys.trips, (trips) => mergeById(trips, [trip]))

			client.setQueryData<Place[]>(placesKeys.all, (held) => mergeById(held, places))
		},
	})
}

/** Replaces the fields of a trip from the form, and writes the stored record into the cached list. */
export function useSaveTrip() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ id, draft }: { id: string; draft: TripDraft }) => saveTrip(id, draft),
		// The form shows the error.
		meta: { inlineError: true },
		onSuccess: (trip) => {
			client.setQueryData<Trip[]>(placesKeys.trips, (trips) => mergeById(trips, [trip]))
		},
	})
}

type TripOrder = { id: string; visitIds: string[] }

/** The cached trips, with the order of the visits of one trip replaced. */
function orderCached(client: QueryClient, id: string, visitOrder: string[] | undefined) {
	client.setQueryData<Trip[]>(placesKeys.trips, (trips) =>
		(trips ?? []).map((trip) => (trip.id === id ? { ...trip, visitOrder } : trip)),
	)
}

/**
 * Puts the visits of a trip in an order. The cache takes the order before the
 * request answers, so each surface that lists the places shows it.
 *
 * Each step of a keyboard move is a mutation. The mutations share one scope, so
 * their requests run one at a time, in the order of the moves. Only the answer
 * to the last move of a trip in flight changes the cache, because each request
 * carries the full order. A failure of that move puts back the order from before
 * it.
 *
 * That order can be one that an earlier failed move left there. Thus the last
 * move of all reads the trips again, and no sooner, because the read would hide
 * a move in flight. An answer equal to the cache renders nothing.
 */
export function orderTripMutation(client: QueryClient) {
	// The mutation that asks is still in flight, so 1 is that move alone.
	const isLastMove = (id: string) =>
		client.isMutating({
			mutationKey: placesKeys.tripOrder,
			predicate: (mutation) => (mutation.state.variables as TripOrder | undefined)?.id === id,
		}) === 1

	return mutationOptions({
		scope: { id: 'trip-order' },
		mutationKey: placesKeys.tripOrder,
		mutationFn: ({ id, visitIds }: TripOrder) => orderTrip(id, visitIds),
		onMutate: async ({ id, visitIds }: TripOrder) => {
			// A refetch that lands after the move would overwrite it.
			await client.cancelQueries({ queryKey: placesKeys.trips })

			const before = client
				.getQueryData<Trip[]>(placesKeys.trips)
				?.find((trip) => trip.id === id)?.visitOrder

			orderCached(client, id, visitIds)

			return { before }
		},
		onError: (_error, { id }, context) => {
			if (context === undefined || !isLastMove(id)) return

			orderCached(client, id, context.before)
		},
		onSuccess: (trip) => {
			if (isLastMove(trip.id)) orderCached(client, trip.id, trip.visitOrder)
		},
		onSettled: () => {
			if (client.isMutating({ mutationKey: placesKeys.tripOrder }) === 1) {
				void client.invalidateQueries({ queryKey: placesKeys.trips })
			}
		},
	})
}

/** {@link orderTripMutation} on the client of the app. */
export function useOrderTrip() {
	return useMutation(orderTripMutation(useQueryClient()))
}

/** A visit with its link to a trip cleared. */
function unlinked({ tripId: _tripId, ...visit }: Visit): Visit {
	return visit
}

/**
 * Removes a trip. Mimir keeps its places and their visits and clears the link,
 * so the cache clears `tripId` on those visits the same way.
 */
export function useDeleteTrip() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (id: string) => deleteTrip(id),
		onSuccess: (_result, id) => {
			client.setQueryData<Trip[]>(placesKeys.trips, (trips) =>
				(trips ?? []).filter((trip) => trip.id !== id),
			)

			client.setQueryData<Place[]>(placesKeys.all, (places) =>
				(places ?? []).map((place) =>
					place.visits.some((visit) => visit.tripId === id)
						? {
								...place,
								visits: place.visits.map((visit) =>
									visit.tripId === id ? unlinked(visit) : visit,
								),
							}
						: place,
				),
			)
		},
	})
}

/**
 * Adds a place from the form, and puts it straight into the cached list, so the new point is on
 * the map by the time the drawer closes.
 *
 * No refetch behind it: the route answers with the stored record, so the cache
 * already holds what a re-read would return. The refetch would also land a new
 * array identity, and every derived value hangs off that one: the grouping
 * walks every record again, and the map re-clusters and re-projects every dot
 * behind it.
 */
export function useAddPlace() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (draft: PlaceDraft) => createPlace(draft),
		// The form shows the error.
		meta: { inlineError: true },
		onSuccess: (place) => {
			client.setQueryData<Place[]>(placesKeys.all, (places) => mergeById(places, [place]))
		},
	})
}

/**
 * Replaces a place from the form, and writes the stored record straight into the cached list,
 * so the map and the open panel show the edit when the drawer closes. No refetch follows, for
 * the reason that {@link useAddPlace} gives.
 */
export function useSavePlace() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ id, draft }: { id: string; draft: PlaceDraft }) => savePlace(id, draft),
		// The form shows the error.
		meta: { inlineError: true },
		onSuccess: (place) => {
			client.setQueryData<Place[]>(placesKeys.all, (places) => mergeById(places, [place]))
		},
	})
}

/**
 * Removes a place and drops it from the cached list at once, so the dot leaves
 * the map with the panel that deleted it rather than a round trip later.
 */
export function useDeletePlace() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (id: string) => deletePlace(id),
		onSuccess: (_result, id) => {
			client.setQueryData<Place[]>(placesKeys.all, (places) =>
				(places ?? []).filter((place) => place.id !== id),
			)
		},
	})
}

/**
 * Removes one visit of a place, and writes the stored record into the cached
 * list. A place keeps at least one visit, so the delete of its last visit
 * deletes the place and drops it from the cached list. A failure shows in a
 * toast, because the confirm that asked for the removal is closed.
 *
 * The write sends all the visits of the place. Thus the deletes run one at a
 * time, and each one reads the place from the cache, which holds the answer of
 * the delete before it. A delete that started from the `place` of an older
 * render would put back a visit that an earlier delete removed, and would not
 * see that its visit is now the last one.
 */
export function useDeleteVisit() {
	const client = useQueryClient()

	return useMutation({
		scope: { id: 'delete-visit' },
		mutationFn: async ({ place, visit }: { place: Place; visit: Visit }) => {
			const held =
				client.getQueryData<Place[]>(placesKeys.all)?.find((entry) => entry.id === place.id) ??
				place

			const visits = held.visits.filter((kept) => kept.id !== visit.id)

			if (visits.length === 0) {
				await deletePlace(held.id)

				return null
			}

			return savePlace(held.id, placeDraft({ ...held, visits }))
		},
		onSuccess: (stored, { place }) => {
			client.setQueryData<Place[]>(placesKeys.all, (places) =>
				stored === null
					? (places ?? []).filter((entry) => entry.id !== place.id)
					: mergeById(places, [stored]),
			)
		},
	})
}
