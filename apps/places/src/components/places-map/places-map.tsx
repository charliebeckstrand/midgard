'use client'

import type { RefObject } from 'react'
import { useCallback, useMemo } from 'react'
import type {
	MapCategory,
	MapFeature,
	MapFeatureCollection,
	MapOverlaySelection,
	MapProjection,
} from 'ui/modules/map'
import { MapPlat, MapPoints } from 'ui/modules/map'
import { useIntl } from 'ui/primitives/intl'
import { RECORD_KIND_META, VISITED_COLOR } from '../../constants'
import type { FormatNumber, Place, Trip } from '../../types'
import { countryLabel } from '../../utilities/country-labels'
import type { HeldFocus } from '../../utilities/held-focus'
import { centeredProjection, regionFrame, regionName } from '../../utilities/places-geography'
import type { TripPoint } from '../../utilities/places-trips'
import { drawnRecords, isTrip } from '../../utilities/places-trips'
import type { PlaceSelection } from '../../utilities/places-url'
import { selectedIds } from '../../utilities/places-url'
import type { PlaceView } from '../../utilities/places-view'
import { viewAtlas, viewFrame, viewRegion, viewZoomMax } from '../../utilities/places-view'
import { isSingleTap, recordStops } from './places-map-utilities'
import { useMapFocus } from './use-map-focus'

/** What the readout calls a visited region, which is also the value of its one category. */
const VISITED = 'Visited'

/**
 * The paint of a visited region. It is a tint, so the region reads as tinted
 * ground: at full strength the hue reads as a value on the region, and the dots
 * on it carry the values here.
 */
const VISITED_CATEGORIES: MapCategory[] = [{ value: VISITED, color: VISITED_COLOR, tone: 'tint' }]

/**
 * The groups of the legend of the plat that are off while the map does not tint
 * the visited regions, by the id that `MapPlat` gives a category.
 */
const UNTINTED: ReadonlySet<string> = new Set([`category:${VISITED}`])

/** The groups that are off while the map tints them. */
const TINTED: ReadonlySet<string> = new Set()

/** What the readout calls a region of the atlas. */
function shapeLabel(shape: MapFeature): string {
	return countryLabel(regionName(shape))
}

/** The most names that the readout of a summary gives before it counts the rest. */
const SUMMARY_NAMES = 3

/**
 * The readout of a summary: the names of the records it stands for, up to
 * {@link SUMMARY_NAMES}, then how many more. A summary can hold places and
 * trips together, and its names say what it holds where a count of one kind
 * would not. A trip can have more than one point in a summary, so each name in
 * `repeated` shows one time. Each other name shows for each record that has it.
 * The labels hold no ids, so two records that share a name in `repeated` show it
 * one time. The count of the rest is in the locale of `format`.
 */
function summaryNames(
	labels: readonly string[],
	repeated: ReadonlySet<string>,
	format: FormatNumber,
): string {
	const names = labels.filter(
		(label, index) => !repeated.has(label) || labels.indexOf(label) === index,
	)

	const named = names.slice(0, SUMMARY_NAMES).join(', ')

	const more = names.length - SUMMARY_NAMES

	return more > 0 ? `${named} and ${format(more)} more` : named
}

/** The id of the one mark that draws every record. */
const RECORDS_MARK = 'records'

/**
 * The box the map fills, with the margin that keeps the geography off the chrome.
 * The margin at the foot is the height of `VisitedLegend`, so a zoomed map and
 * its overview stay clear of the entry and of its hit area on a touch screen.
 */
const FRAME_INSET = 'size-full px-6 pt-6 pb-14 sm:px-10 sm:pt-10'

/** Props for {@link PlacesMap}. */
export type PlacesMapProps = {
	/**
	 * The atlas the view draws, decoded, or the one country that the view is cut
	 * to. `null` while the geometry of that country loads: the map keeps its frame
	 * and draws nothing.
	 */
	regions: MapFeatureCollection | null
	/** The places to draw, already filtered, so the map draws what the bar admits. */
	places: readonly Place[]
	/** Where the map is pointed, which decides the frame and the projection. */
	view: PlaceView
	/** The regions of the drawn atlas that hold a visit, by the name that atlas gives them. */
	visited: ReadonlySet<string>
	/** Whether the map tints the visited regions. */
	tinted: boolean
	/** Fires when a region is picked, with the name its atlas gave it. */
	onDrill: (region: string) => void
	/**
	 * Fires when the pointer or the keyboard cursor stays on a region, with the
	 * name that its atlas gave it. The map drills into that region if the reader
	 * picks it, so the caller can render that view first.
	 */
	onPreload?: (region: string) => void
	/** The trips to draw, filtered as the places are. */
	trips: readonly Trip[]
	/** The points of each trip in the drawn atlas, by the id of the trip. */
	tripPoints: ReadonlyMap<string, readonly TripPoint[]>
	/** The records whose panel is open; the map haloes each point that they drew into. */
	selected: PlaceSelection
	/** Fires when a point is picked, with every record it stands for, of both kinds. */
	onSelect: (selection: PlaceSelection) => void
	/** The focus that the map of the last view leaves for this one ({@link useMapFocus}). */
	heldFocusRef: RefObject<HeldFocus | null>
}

/**
 * The map: every trip as a square and every other place as a dot, over the
 * regions that hold them.
 *
 * A trip has a square in each region that holds its places, at the first of
 * those places. The square is the one point for them. While the map draws a
 * trip, it does not draw the places on that trip, so they are neither a count on the square
 * nor dots beside it. The trip panel lists them. With the trips not shown, the
 * places of every trip draw as dots again.
 *
 * One mark for the whole set, so points that land on the same pixels merge
 * whatever their kind or category. Each lone point keeps its own shape and
 * color; a summary keeps the mark's color, because it stands for several. A
 * summary of places alone is a circle, and a summary that holds a trip is a
 * square, the shape of the mark. A pick opens every record of the point, of
 * both kinds. The filter's swatches are the key to the shapes and the colors.
 *
 * A click on any region drills into it, and a drilled region stops answering
 * entirely: only its dots do. On a phone, a region drills on a double tap and a
 * point opens on one tap.
 */
export function PlacesMap({
	regions,
	places,
	trips,
	tripPoints,
	view,
	visited,
	tinted,
	onDrill,
	onPreload,
	selected,
	onSelect,
	heldFocusRef,
}: PlacesMapProps) {
	const intl = useIntl()

	const rootRef = useMapFocus(heldFocusRef)

	// The one region the view is cut to, or `null` for the whole atlas.
	const cut = viewRegion(view)

	// What the frame draws, which is what the readout names. Not the same as the
	// cut: inside the United States the frame draws every state and is cut to none
	// of them, and a map that called that "the world" would say the one thing the
	// reader can see it is not.
	const framed = viewFrame(view)

	// The geography to draw: the whole atlas, or the one region a drill opened.
	// Memoized on the cut, because the map keys its decode, its fit, and its paths
	// on the geography's identity: a fresh collection each render would refit the
	// map on every pointer move.
	const geography = useMemo(
		() => (regions === null ? null : regionFrame(regions, cut)),
		[regions, cut],
	)

	// What the whole atlas draws under: Mercator for the world, the composite for
	// the United States.
	//
	// Albers USA is a conic composed of one country, so it draws that country and
	// nothing else: a point outside it projects to nothing at all, which is why it
	// is the right frame for the states and the wrong one for the world.
	//
	// Mercator for the world, over the equal-area projection this drew before it.
	// Equal Earth holds area true by widening the high latitudes, and it charges
	// that where this map spends most of its time: Greenland comes out 2.67 times
	// wider than tall, and Canada and Russia smear into a band across the top of
	// the frame. Area is not what a map of places you have been is for (the dots
	// are the reading, and the land is where they sit), so the trade is worth
	// undoing. Mercator holds shape instead, which is the thing a reader checks a
	// coastline against, and it is the projection every slippy map has taught them
	// to expect. It fits this frame better too: 1.55 to Equal Earth's 2.28, on a
	// screen nearer 1.8, so it letterboxes far less and the dots are larger.
	//
	// It also settles the map into one family. A drilled region already draws under
	// a centered mercator, so the frame no longer changes its kind on the way in.
	const atlasProjection: MapProjection = viewAtlas(view) === 'states' ? 'albers-usa' : 'mercator'

	// The whole atlas draws under its own projection; one region cut out of it
	// draws under a mercator centered on itself.
	//
	// Centered rather than plain, because a plain mercator sits on the prime
	// meridian: Alaska's Aleutians cross the antimeridian, so its bounds read as
	// most of the globe and the region fitted to a fraction of the frame.
	//
	// Held rather than rebuilt, because the plat fits a passed instance directly
	// and keys that fit on the projection's identity.
	const projection = useMemo<MapProjection>(
		() => (cut === null ? atlasProjection : (centeredProjection(geography) ?? 'mercator')),
		[geography, cut, atlasProjection],
	)

	// Held, because it measures the outline of a cut region.
	const maxZoom = useMemo(() => viewZoomMax(view, geography), [view, geography])

	// One row per visited region, on a whole atlas alone. The tint tells the
	// visited regions from the others, and a view cut to one region has no others.
	const rows = useMemo(
		() => (cut === null ? [...visited].map((name) => ({ region: name, visited: VISITED })) : []),
		[visited, cut],
	)

	// Every record in one mark, so two points that land on the same pixels merge
	// into one summary whatever their kind or category. Clustering is per mark: a
	// mark drawn per category left a dot of one category sitting on top of another
	// category's summary badge, and a mark per kind left a trip square under the
	// dots of the places near it. Both read as a bug and are unpickable besides.
	// The trips go first, so a summary's readout names them first. A place on a
	// drawn trip is in the point of the trip (`drawnRecords`).
	const { records, drawnAt } = useMemo(
		() => drawnRecords(places, trips, tripPoints, cut),
		[places, trips, tripPoints, cut],
	)

	// The names of the trips with more than one point, which can repeat in a summary.
	const repeated = useMemo(
		() =>
			new Set(
				trips.filter((trip) => (drawnAt.get(trip.id) ?? []).length > 1).map((trip) => trip.name),
			),
		[trips, drawnAt],
	)

	// Held, because `MapPoints` keys its readout rows on this identity.
	const clusterDetail = useCallback(
		(_count: number, _span: number, labels: string[]) =>
			summaryNames(labels, repeated, intl.formatNumber),
		[repeated, intl.formatNumber],
	)

	// A point keeps its own shape and color through it: the mark's slot is what a
	// summary wears, since a merged point stands for several categories and any
	// one of theirs would name it wrongly.
	//
	// Built here rather than in the JSX because `MapPoints` keys its whole
	// pipeline on the identity of `points`: the clustering, the crowding, the
	// readout rows, and the memoized dot layer that exists to stop hundreds of
	// dots rebuilding. A fresh array per render would redo all of it on every
	// click, drawer, and filter change, to produce what it already had.
	const stops = useMemo(() => recordStops(records), [records])

	// The picked points, as the pairs the map haloes by: the mark, and the point
	// of each record of the selection that the map shows. A summary haloes
	// wherever a pick merged into.
	const selectedOverlays = useMemo<readonly MapOverlaySelection[]>(
		() =>
			selectedIds(selected).flatMap((id) =>
				(drawnAt.get(id) ?? []).map((index) => ({ id: RECORDS_MARK, index })),
			),
		[selected, drawnAt],
	)

	return (
		// The fit takes every edge of the box it is handed, so without an inset
		// the geography meets the chrome and a coastal dot sits half off the
		// screen. The plat fits whatever box it gets, so the margin is the box.
		<div ref={rootRef} className={FRAME_INSET}>
			<MapPlat
				aria-label={
					framed === null ? 'Places across the world' : `Places in ${countryLabel(framed)}`
				}
				geography={geography}
				projection={projection}
				aspectRatio={false}
				className="size-full"
				// The default identity is id-first, so a state would answer as "41" where
				// every row here says "Oregon".
				regionId={regionName}
				regionLabel={shapeLabel}
				data={rows}
				regionKey="region"
				categoryKey="visited"
				categories={VISITED_CATEGORIES}
				// Nothing on this map recedes. The plat's emphasis reads a region and the
				// dots on it as separate marks, so pointing one dimmed the other, and
				// crossing between them cross-faded the two, which is the flicker a
				// reader sees moving from a region onto a place standing on it. A region
				// and its places are one thing here, so both stay forward and the
				// pointer changes nothing but the readout.
				recede={false}
				// `VisitedLegend` is the key to the tint and its switch, through
				// `hiddenItems`, and the swatches of the filter bar are the key to the dots.
				legend={false}
				hiddenItems={tinted ? TINTED : UNTINTED}
				// `modifier: false` is the rare form, and this is the case it is for:
				// the map is the screen. The page behind it does not scroll (the
				// layout gives the map the leftover height and nothing overflows), so
				// there is no scroll for a plain wheel to swallow, and arming the wheel
				// outright costs the reader nothing. Under the default, every zoom on a
				// full-screen map would need a held shift key for a page that cannot
				// move.
				//
				// It earns more than it looks. The dots merge by pixel distance, so the
				// summaries a world frame draws separate into their own places as the
				// view closes on them. That is the same question the summary drawer
				// answers, asked on the map instead. The limit is deep enough that the
				// places of one city separate too (`viewZoomMax`).
				zoom={{ modifier: false, max: maxZoom }}
				// The map is navigated, not read: a region with no places still opens
				// into somewhere, so the pointer names every one of them rather than
				// only the regions a row painted.
				nameRegions
				// Inside a drill the layer answers nothing: there is one region on
				// screen and the reader just picked it, so it has nothing left to say,
				// and a readout under every dot they reach for is in the way. The drill
				// is stated here alone: the prop withdraws the readout, the pick, and
				// the pointer cursor together.
				regionPointer={cut === null}
				selectedOverlays={selectedOverlays}
				// Every region opens, whether or not it holds places: an empty one is a
				// place to look, and a reader who has just added somewhere new must not
				// have to find out from a dead click that the map disagreed. The paint
				// says which regions hold a visit, and it does not gate the click.
				onRegionClick={(region, _index, press) => {
					if (!isSingleTap(press)) onDrill(region)
				}}
				// The same regions that a click drills into. Inside a drill the layer
				// answers nothing, so nothing preloads there either.
				onRegionPreload={cut === null ? onPreload : undefined}
			>
				<MapPoints
					id={RECORDS_MARK}
					label={trips.length > 0 ? 'Places and trips' : RECORD_KIND_META.places.label}
					shape={RECORD_KIND_META.trips.shape}
					color={RECORD_KIND_META.places.color}
					detail={intl.formatNumber(records.length)}
					points={stops}
					cluster={{ detail: clusterDetail }}
					// One tap opens a point. A point is a small target that the reader aims
					// at, so a tap on it is not a stray tap while they pan, as a tap on a
					// region can be.
					onClick={(_id, _index, merged) => {
						// Two points of one trip can merge.
						const picked = [...new Set(merged.flatMap((index) => records[index]?.record ?? []))]

						onSelect({
							places: picked.filter((record) => !isTrip(record)).map((record) => record.id),
							trips: picked.filter(isTrip).map((record) => record.id),
						})
					}}
				/>
			</MapPlat>
		</div>
	)
}
