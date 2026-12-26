import type { MapFeatureCollection } from 'ui/modules/map'
import type { FormatNumber, Located, VisitScope } from '../types'
import type { BoundedRegion } from './places-geography'
import { boxHolds, geographyKm, regionName } from './places-geography'

/**
 * How the United States names itself in `world-atlas`, which is the one country
 * that draws regions of its own.
 *
 * The atlas's name and not the geocoder's. Natural Earth writes "United States
 * of America" where a geocoder commonly writes "United States", and this
 * constant is only ever compared against a name the atlas gave, never against
 * a name a place carries. Nothing here compares it with {@link Located.country}.
 */
export const UNITED_STATES = 'United States of America'

/**
 * Regions no map here draws.
 *
 * Antarctica alone, and for how it looks rather than for what it is. Every world
 * projection stretches the pole into a band across the foot of the frame (a
 * flat smear that reads as a drawing fault, and worse under Mercator than under
 * most), and it takes a tenth of the frame's height to say nothing a reader of
 * this app is looking for.
 *
 * A place recorded there still draws, because a dot is a position and not a
 * membership. It groups under no country and opens no drill, which is the same
 * answer the map gives for a place at sea.
 */
const UNDRAWN = new Set(['Antarctica'])

/** Whether a map here draws the region `name`: each region but {@link UNDRAWN}. */
export function isDrawn(name: string): boolean {
	return !UNDRAWN.has(name)
}

/**
 * An atlas as the map draws it, which is every region but {@link UNDRAWN}.
 *
 * Applied to both atlases rather than to the world alone: no state carries one
 * of these names, so the states atlas passes through untouched and neither the
 * query nor its callers need to know which grain they hold.
 */
export function drawnRegions(regions: MapFeatureCollection | null): MapFeatureCollection | null {
	if (regions === null) return null

	const drawn = regions.features.filter((region) => isDrawn(regionName(region)))

	return drawn.length === regions.features.length
		? regions
		: { type: 'FeatureCollection', features: drawn }
}

/**
 * How far outside the world outline a place can sit and still be rescued by the
 * nearest country, in kilometers.
 *
 * It is a fact about `world-atlas` at 110m and not a preference. That drawing
 * runs a coastline inland of the harbors and beach towns a travel log is full
 * of (Newport, Oregon falls 3.1 km outside the United States as it is drawn),
 * and 50 km covers that generalization with room to spare. Whatever lies outside
 * every country of a world atlas is water, so the nearest coast is the right
 * answer and a generous tolerance costs nothing.
 *
 * The states atlas is given none. It is drawn at 10m, fine enough to contain its
 * own coastline, and what lies outside its regions is Canada and Mexico: at
 * 10 km a place in Tijuana snaps to California, which is a worse answer than
 * none.
 */
export const COUNTRY_SNAP_KM = 50

/**
 * Where the map is pointed.
 *
 * Three levels, held as two fields rather than a level and a name, because the
 * pair is what the trail back needs: a reader inside Oregon goes up to the
 * United States, and the United States is still in `country` to go up to.
 *
 * The United States is the only country that opens further, because it is the
 * only one this app carries a second atlas for.
 */
export type PlaceView = {
	/** The country the map has drilled into, or `null` for the whole world. */
	country: string | null
	/** The state, once the country is the United States; `null` at every other level. */
	state: string | null
}

/**
 * Which atlas a view draws. It is the visit scope: an atlas divides the world
 * one way, and a region is marked visited under the atlas that named it, so
 * `viewMark`'s scope crosses into the store without a conversion.
 */
export type PlaceAtlas = VisitScope

/** The whole world, which is where a collection that reaches outside one country opens. */
export const WORLD: PlaceView = { country: null, state: null }

/** The United States, whole: the view this app opened on before it drew anywhere else. */
export const UNITED_STATES_VIEW: PlaceView = { country: UNITED_STATES, state: null }

/**
 * The atlas a view draws.
 *
 * Inside the United States the map draws states, at every other level countries
 * (including inside one country, which is the countries atlas cut to one shape).
 */
export function viewAtlas(view: PlaceView): PlaceAtlas {
	return view.country === UNITED_STATES ? 'states' : 'countries'
}

/**
 * The one region a view is cut to, in the atlas it draws, or `null` for the
 * whole atlas. It is what {@link regionFrame} cuts out and what the paint and
 * the pointer are withdrawn over.
 */
export function viewRegion(view: PlaceView): string | null {
	return viewAtlas(view) === 'states' ? view.state : view.country
}

/**
 * How far the lower 48 states reach from coast to coast, in kilometers. It is a
 * constant because a measure of the whole atlas walks each of its outlines on
 * the first render.
 */
const UNITED_STATES_KM = 4_600

/**
 * The ground that the map of a country or a state shows from side to side at
 * its deepest zoom, in kilometers. On a phone, two places a few city blocks
 * apart then draw as two dots.
 */
const DEEPEST_KM = 2.5

/**
 * How far in the world zooms. To reach the ground of a city from the world, the
 * map needs a scale of 16,000, and there WebKit does not paint the dots. The way
 * in to a city from the world is through its country.
 */
const WORLD_ZOOM_MAX = 8

/**
 * How far in the map of a view zooms, as a multiple of the whole view.
 *
 * In a country or a state it follows the size of the geography, so each one
 * stops at about the same ground. One multiple for all of them cannot do that:
 * 8 times shows a few towns of Rhode Island, but in Oregon it leaves the places
 * of Portland in one dot.
 *
 * @param geography What the view draws, as `regionFrame` cuts it.
 */
export function viewZoomMax(view: PlaceView, geography: MapFeatureCollection): number {
	if (view.country === null) return WORLD_ZOOM_MAX

	return (viewRegion(view) === null ? UNITED_STATES_KM : geographyKm(geography)) / DEEPEST_KM
}

/**
 * The regions holding these places, named once each and sorted.
 *
 * Read off the places rather than the atlas, so a filter built from it never
 * offers a region that would empty the list it filters: the drawn atlas has
 * many more regions than a reader's places sit in.
 *
 * @param regionByPlace Which region holds each place, by the place's id.
 */
export function regionsHolding(
	places: readonly Located[],
	regionByPlace: ReadonlyMap<string, string>,
): string[] {
	const names = new Set<string>()

	for (const place of places) {
		const name = regionByPlace.get(place.id)

		if (name !== undefined) names.add(name)
	}

	return [...names].sort((a, b) => a.localeCompare(b))
}

/**
 * The regions the filter bar's picker offers: the ones that hold a place, and
 * the one the view is cut to.
 *
 * The cut stays on the list when it holds nothing. That is the case after a
 * reader deletes the last place of the region they stand in, or opens a region
 * through the palette. The picker then names where the reader is, and a
 * delete does not move the map. The cut drops off the list when the reader
 * leaves it.
 *
 * @param holding The regions that hold a place, sorted, as {@link regionsHolding} gives them.
 * @param cut The region the view is cut to, or `null` for the whole atlas.
 */
export function pickerRegions(holding: readonly string[], cut: string | null): string[] {
	if (cut === null || holding.includes(cut)) return [...holding]

	return [...holding, cut].sort((a, b) => a.localeCompare(b))
}

/**
 * The region a panel opens narrowed to: the one the view is cut to, where it
 * holds any of the places on offer, and nothing otherwise.
 *
 * A reader who opened the panel from a region has already made that narrowing,
 * so the panel starts where they were. It declines the ones that would not
 * narrow anything but the list to nothing: the whole atlas is not a region, and
 * a region holding none of these places would open on an empty table.
 *
 * @param region The region the view is cut to, or `null` for the whole atlas.
 * @param regions The regions on offer. See {@link regionsHolding}.
 */
export function openingRegion(region: string | null | undefined, regions: readonly string[]) {
	return region != null && regions.includes(region) ? region : null
}

/**
 * The geocoder's state, which is what answers where the states atlas cannot: a
 * coastal place sits a little outside the generalized outline that plainly holds
 * it. Handed to `groupByRegion`, whose fallback this is.
 *
 * The countries atlas has a better answer than any name. See
 * {@link knownCountry}, which the app hands the countries grouping instead.
 */
export function getState(place: Located): string | undefined {
	return place.state
}

/**
 * A grouping inverted: which region holds each place, by the place's id.
 *
 * The grouping answers "what is in this region" and three readers ask the
 * opposite: which region a picked place stands in, which places another atlas
 * already settled, and what a row's region column says. Each walked the grouping
 * its own way; one inversion answers all three in one pass.
 */
export function buildRegions(
	grouped: ReadonlyMap<string, readonly Located[]>,
): Map<string, string> {
	const regionByPlace = new Map<string, string>()

	for (const [region, list] of grouped) {
		for (const place of list) regionByPlace.set(place.id, region)
	}

	return regionByPlace
}

/**
 * Which state a place is in, as a row that has to print one says it: the drawn
 * geometry's answer first, {@link getState} second, and the empty string where
 * neither answers.
 *
 * The order is the one the whole app trusts. A 10m atlas that holds a point
 * beats a name a geocoder returned, and the name is what carries the question
 * past the atlas's edge. The states are drawn for one country, and outside it
 * the subdivision the geocoder named is the nearest thing to a state there is.
 *
 * Unchecked, unlike the same fallback inside `groupByRegion`, which tests
 * its name against the drawn regions before trusting it. There is nothing to
 * test against here: a subdivision outside the drawn atlas is a name to print
 * and never a region to open.
 *
 * `statesByPlace` is {@link buildRegions} of the grouping against the states atlas.
 * Empty rather than `undefined`, because every reader of this is a cell.
 */
export function stateLabel(statesByPlace: ReadonlyMap<string, string>, place: Located): string {
	return statesByPlace.get(place.id) ?? getState(place) ?? ''
}

/**
 * The geocoder's country, which answers where the world outline cannot.
 * `groupByRegion`'s fallback for the countries atlas.
 */
export function getCountry(place: Located): string | undefined {
	return place.country
}

/**
 * What the states atlas already settled, for the countries grouping to trust
 * ahead of its own geometry: `groupByRegion`'s `known`.
 *
 * A place the states atlas can put in a state is in the United States, whatever
 * the geocoder called its country. That matters because the world is drawn at
 * 110m, where the outline generalizes away exactly the places a travel log is
 * full of: a harbor, a beach, a coastal town all sit a little outside the
 * country that plainly holds them. Under the name alone they fell through to
 * "United States", which Natural Earth does not draw, and read as belonging
 * nowhere.
 *
 * So the two atlases answer together, and the finer one answers first. The app
 * already groups against the states for its own reasons, and {@link buildRegions}
 * of that grouping is the answer, which also makes this the cheap path, since a
 * place it names skips the world's bounds test and ring walk entirely.
 */
export function knownCountry(
	statesByPlace: ReadonlyMap<string, string>,
): (place: Located) => string | undefined {
	return (place) => (statesByPlace.has(place.id) ? UNITED_STATES : undefined)
}

/**
 * The view a click on `region` opens, from wherever the map is now.
 *
 * A country picked on the world map opens that country. A state picked inside
 * the United States opens that state. The United States is the crossing: picked
 * on the world map it opens as a country, and the atlas under it becomes the
 * states.
 */
export function drillInto(view: PlaceView, region: string): PlaceView {
	return viewAtlas(view) === 'states'
		? { country: view.country, state: region }
		: { country: region, state: null }
}

/**
 * A string that names a view, for a React key. Two views with the same fields
 * give the same key. The app keys each map on it, so a map that it rendered for
 * a view stays mounted when the reader goes to that view.
 */
export function viewKey(view: PlaceView): string {
	return JSON.stringify([view.country, view.state])
}

/**
 * What the frame draws, for the readout that names it: the one region a drill
 * cut to, the United States whole, or `null` for the world.
 *
 * It is not {@link viewRegion}. Inside the United States the frame draws every
 * state and is cut to none of them, so the region is `null` while the frame
 * plainly names a country, and a map that called that view "the world" would
 * report the one thing the reader can see it is not.
 */
export function viewFrame(view: PlaceView): string | null {
	return viewRegion(view) ?? view.country
}

/**
 * The region a view stands at, and the scope it is marked under, or `null` at
 * the world, which is not a region and has nothing to designate.
 *
 * It is not {@link viewRegion} either, and the United States is again why. Its
 * own view draws states and is cut to none of them, so the country would be the
 * one region on the map a reader could never mark: they cross into it and it
 * stops being somewhere they are. Read off the fields rather than the drawn
 * atlas, the state answers when there is one and the country answers otherwise.
 */
export function viewMark(view: PlaceView): { scope: PlaceAtlas; region: string } | null {
	if (view.state !== null) return { scope: 'states', region: view.state }

	if (view.country !== null) return { scope: 'countries', region: view.country }

	return null
}

/** One step of the trail: what it is called, and the view it goes back to. */
export type PlaceCrumb = {
	label: string
	view: PlaceView
}

/**
 * The trail from the world down to where the map is pointed. The last crumb is
 * where the reader is; every one before it is a way back.
 *
 * The root is called "Places" rather than "World", because it is the page as
 * well as the level: the whole map is every place there is.
 */
export function viewCrumbs(view: PlaceView): PlaceCrumb[] {
	const crumbs: PlaceCrumb[] = [{ label: 'Places', view: WORLD }]

	if (view.country !== null) {
		crumbs.push({ label: view.country, view: { country: view.country, state: null } })
	}

	if (view.state !== null) crumbs.push({ label: view.state, view })

	return crumbs
}

/**
 * The regions a picked group stands in, from the drawn one down: what the open
 * panel names itself with.
 *
 * A dot on the world map is a country's worth of places, and a summary dot there
 * is often one town's worth: every place it merged sits in the same state, and
 * "United States of America" is a poorer answer than the state the reader can
 * see it stands on. Where the group agrees on a state, the trail says so and the
 * panel lists that state rather than the country.
 *
 * Where it does not agree (a summary spanning two states, or a country this app
 * draws no states for), the trail stops at the drawn region, because a step it
 * cannot name is a step that would list the wrong places.
 *
 * The last step is always the one the panel lists. Nothing is repeated from the
 * page's own trail: inside the United States the drawn region already is the
 * state, so the trail is that state alone.
 */
export function groupTrail(
	drawn: string | null,
	group: readonly Located[],
	statesByPlace: ReadonlyMap<string, string>,
): string[] {
	if (drawn === null) return []

	const states = new Set(group.map((place) => statesByPlace.get(place.id)))

	const [only] = states

	return states.size === 1 && only !== undefined && only !== drawn ? [drawn, only] : [drawn]
}

/**
 * What a summary dot's own places are called, as the step of the panel's trail
 * under the region they stand in.
 *
 * The city where every place of the group shares one, because that is the name
 * the reader already has for a cluster of places in one town. A group that spans
 * cities, or holds a place with no city, gets the count instead: a technical
 * term such as "cluster" names how the map drew the dots, and not where they are.
 * The count is in the locale of `format`.
 */
export function groupName(group: readonly Located[], format: FormatNumber): string {
	const cities = new Set(group.map((place) => place.city))

	const [only] = cities

	return cities.size === 1 && only ? only : `${format(group.length)} nearby`
}

/** The region that holds each record, by its id, in each atlas ({@link buildRegions}). */
type RegionsByRecord = Readonly<Record<PlaceAtlas, ReadonlyMap<string, string>>>

/**
 * The view that a record opens in: the state that holds it, or else the
 * country, or else the world, which shows each record.
 *
 * The country opens only when its box holds the record. The world atlas draws
 * Portugal without Madeira, and the grouping puts a place there in Portugal by
 * the name of the geocoder. A map cut to Portugal cannot show that place.
 *
 * A record in the United States that no state holds opens in the world, because
 * the map of the states can have no position for it.
 *
 * `countries` gives the boxes of the world. It is a function, so a record in a
 * state does not decode that atlas.
 */
export function viewFor(
	regions: RegionsByRecord,
	record: Located,
	countries: () => readonly BoundedRegion[],
): PlaceView {
	const state = regions.states.get(record.id)

	if (state !== undefined) return { country: UNITED_STATES, state }

	const country = regions.countries.get(record.id)

	if (country === undefined || country === UNITED_STATES) return WORLD

	return boxHolds(countries(), country, record) ? { country, state: null } : WORLD
}

/**
 * The view one step out, or `null` where there is nowhere further out to go.
 *
 * It is the trail's second-to-last step, named directly: reading it back out of
 * {@link viewCrumbs} by index worked and said nothing about what it meant.
 */
export function viewUp(view: PlaceView): PlaceView | null {
	if (view.state !== null) return { country: view.country, state: null }

	return view.country === null ? null : WORLD
}

/**
 * The view the app opens on: the smallest geography that holds every place.
 *
 * The question is asked of the geometry and never of a country name. A place
 * the states atlas can put in a state is a place in the United States, whatever
 * the geocoder called its country, so a collection the states atlas accounts
 * for whole opens where this app always opened, and one it cannot opens on the
 * world.
 *
 * It is the smallest of the two geographies this app draws, not of every
 * geography there is: a collection held entirely in Japan opens on the world.
 *
 * `statesByPlace` must be {@link buildRegions} of the grouping against the states
 * atlas, which is what the app holds while this is asked: nothing consults it
 * once the reader has navigated.
 *
 * An empty collection opens on the United States. There is nothing to place, so
 * there is nothing to widen the frame for.
 */
export function initialView(
	statesByPlace: ReadonlyMap<string, string>,
	places: readonly Located[],
): PlaceView {
	return statesByPlace.size === places.length ? UNITED_STATES_VIEW : WORLD
}
