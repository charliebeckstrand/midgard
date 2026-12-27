import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type { Place, PlaceDraft, Trip, TripDraft, TripStop } from '../types'

/**
 * The client's whole reach: same-origin `/api/*` paths, per CONVENTIONS §6.3.
 * The photos go through `shared/photos`, and nothing else in the app fetches.
 * The places and the trips go through the gateway to Mimir, in asgard, whose
 * spec types {@link mimir}.
 */

const mimir = createMimirClient()

/** Every stored place, newest visit first. */
export function fetchPlaces(signal?: AbortSignal): Promise<Place[]> {
	return unwrap(mimir.GET('/api/places', { signal }))
}

/** Adds one place and hands back the stored record, identity and all. */
export function createPlace(draft: PlaceDraft): Promise<Place> {
	return unwrap(mimir.POST('/api/places', { body: draft }))
}

/** Replaces one place and hands back the stored record. */
export function savePlace(id: string, draft: PlaceDraft): Promise<Place> {
	return unwrap(mimir.PUT('/api/places/{id}', { params: { path: { id } }, body: draft }))
}

/** Removes one place. */
export async function deletePlace(id: string): Promise<void> {
	await unwrap(mimir.DELETE('/api/places/{id}', { params: { path: { id } } }))
}

/** Every stored trip, newest first. */
export function fetchTrips(signal?: AbortSignal): Promise<Trip[]> {
	return unwrap(mimir.GET('/api/places/trips', { signal }))
}

/**
 * Adds one trip with its places, in one write, and hands back the stored trip
 * and the places that its stops added or changed.
 */
export function createTrip(
	draft: TripDraft,
	stops: TripStop[],
): Promise<{ trip: Trip; places: Place[] }> {
	return unwrap(mimir.POST('/api/places/trips', { body: { ...draft, stops } }))
}

/** Replaces the fields of one trip and hands back the stored record. */
export function saveTrip(id: string, draft: TripDraft): Promise<Trip> {
	return unwrap(mimir.PUT('/api/places/trips/{id}', { params: { path: { id } }, body: draft }))
}

/** Puts the visits of one trip in an order and hands back the stored record. */
export function orderTrip(id: string, visitIds: string[]): Promise<Trip> {
	return unwrap(
		mimir.PUT('/api/places/trips/{id}/order', { params: { path: { id } }, body: { visitIds } }),
	)
}

/** Removes one trip. Its places and their visits stay. */
export async function deleteTrip(id: string): Promise<void> {
	await unwrap(mimir.DELETE('/api/places/trips/{id}', { params: { path: { id } } }))
}
