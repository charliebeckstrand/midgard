import type { Place, PlaceDraft, Visit, VisitDraft } from '../types'

/**
 * The newest visit to a place that the reader made, or `undefined` where each
 * visit is a plan, which is a visit after `today`. Mimir stores the visits newest
 * first.
 *
 * @param today - The day of the reader, or `null` while it is not known
 * (`useToday`). Each visit then counts.
 */
export function lastVisit(place: Place, today: string | null): Visit | undefined {
	return place.visits.find((visit) => today === null || visit.visitedAt <= today)
}

/**
 * The newest visit to a place that has a rating, or `undefined` where no visit
 * has one. A visit with no rating says nothing about the place, so it does not
 * hide the rating of an older visit.
 */
export function ratedVisit(place: Place): Visit | undefined {
	return place.visits.find((visit) => visit.rating > 0)
}

/**
 * A stored visit as the draft that writes it back unchanged. A stored photo
 * reads as its key and an address, and a draft names a photo by its key alone.
 */
function visitDraft(visit: Visit): VisitDraft {
	return { ...visit, photos: visit.photos.map((photo) => photo.key) }
}

/**
 * A stored place as the draft that writes it back unchanged. A change to the
 * visits of a place sends the whole place, because Mimir replaces a place as
 * one record.
 */
export function placeDraft({
	id: _id,
	createdAt: _createdAt,
	visits,
	...draft
}: Place): PlaceDraft {
	return { ...draft, visits: visits.map(visitDraft) }
}

/** The orders that a list of places can take. */
export type PlaceOrder = 'name' | 'visited' | 'rating'

/** The name of each order, as a picker shows it. */
export const PLACE_ORDER_LABEL: Readonly<Record<PlaceOrder, string>> = {
	name: 'Alphabetical',
	visited: 'Visited date',
	rating: 'Rating',
}

/**
 * The places in an order. The last visit and the rating go highest first, and
 * places that tie stay in alphabetical order. A place that the reader only plans
 * to visit goes after the visited ones ({@link lastVisit}). The rating of a place is the
 * rating of its newest rated visit ({@link ratedVisit}).
 */
export function sortPlaces(
	places: readonly Place[],
	order: PlaceOrder,
	today: string | null,
): Place[] {
	const byName = (a: Place, b: Place) => a.name.localeCompare(b.name)

	if (order === 'name') return [...places].sort(byName)

	const key =
		order === 'visited'
			? (place: Place) => lastVisit(place, today)?.visitedAt ?? ''
			: (place: Place) => ratedVisit(place)?.rating ?? 0

	return [...places].sort((a, b) => {
		const left = key(a)
		const right = key(b)

		if (left === right) return byName(a, b)

		return left < right ? 1 : -1
	})
}
