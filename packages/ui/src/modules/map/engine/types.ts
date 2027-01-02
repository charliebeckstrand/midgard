import type { GeoGeometryObjects, GeoProjection } from 'd3-geo'
import type { ChartLegendPlacement } from '../../../plot/legend/schema'
import type { ReadoutSwatchShape } from '../../../plot/readout-card'
import type { MapSeriesColor } from '../../../recipes/kata/map'

/** `[longitude, latitude]`: GeoJSON order, opposite of the idiomatic "lat / lng". */
export type LngLat = [number, number]

/**
 * A projected frame point: where a {@link LngLat} lands once the fitted
 * projection has drawn it. The engine's other coordinate: geography arrives in
 * lon/lat and every drawn thing is measured here.
 *
 * @internal
 */
export type MapPoint2D = {
	x: number
	y: number
}

/**
 * The live projection of a plat: the frame point of a position, or `null` where
 * the projection has no image of it, such as a point outside the insets of the
 * US composite.
 *
 * @internal
 */
export type MapProjector = (position: LngLat) => MapPoint2D | null

/**
 * Where a keyboard stop of an overlay mark stands: a position, which the plat
 * projects, or a frame point. A mark gives a frame point where it draws on the
 * frame plane and no position is its middle, such as a line ({@link MapProjector}).
 *
 * @internal
 */
export type MapStopPlace = LngLat | MapPoint2D

/**
 * An area of several parts, nested polygon → ring → position, with each
 * polygon's outer ring first and its holes after. GeoJSON `MultiPolygon`
 * coordinates exactly, so a dissolved territory passes straight through.
 *
 * The module's third coordinate word, beside geographic {@link LngLat} and frame
 * {@link MapPoint2D}. Named here rather than spelled inline because the nesting
 * depth is the only thing that parts it from a single ring. Two public surfaces
 * also hand it to each other: `useMapCoverage` returns one and `MapGeofence`
 * takes one. A reader who counts the brackets wrong on either side type-checks
 * and draws nothing.
 */
export type MapPolygons = LngLat[][][]

/** A key of `T` naming the field the map reads from each datum. */
export type DataKey<T> = keyof T & string

/**
 * A swatch shape, mirroring the mark it stands for:
 *
 * - `rect` for the two things that draw an area: a region and a geofence.
 * - `line` for a route and a marker.
 * - `dot` for a point.
 *
 * Module vocabulary rather than an overlay's own, because a region is not an
 * overlay and `rect` is its shape first. One definition, because the legend and
 * the tooltip each key a {@link Swatch} shape off it, and a new mark shape must
 * reach both or neither.
 *
 * A point mark in the `square` shape keys a `rect`, the square swatch.
 *
 * @internal
 */
export type MapSwatchShape = ReadoutSwatchShape

/**
 * One key of a mark, as the legend and the tooltip draw it (`MapSwatch`): the
 * shape of the mark and its color. A striped category adds its stripes.
 *
 * @internal
 */
export type MapSwatchKey = {
	/** The shape of the mark the swatch keys. */
	shape: MapSwatchShape
	/** The currentColor class of the color: a categorical slot or an overlay. */
	className?: string
	/** The inline CSS color in place of the class: a numeric bin, or a raw color. */
	color?: string
	/** The currentColor class of the stripes over the fill: a striped category. */
	stripes?: string
}

/**
 * The shape of a point mark. A `circle` is the default. A `square` is a box
 * with rounded corners, the shape of its square `Swatch` key. It lets two point
 * sets on one map differ in shape as well as in color. Thus a reader with a
 * color vision deficiency can still tell them apart.
 */
export type MapPointShape = 'circle' | 'square'

/**
 * The identity fields a shape carries before it is decoded. A TopoJSON geometry
 * object and a GeoJSON feature both hold an `id` and `properties`. That is what
 * lets one reader name a shape in either form.
 *
 * `MapFeature` satisfies it, so a rule written against this reads a decoded
 * atlas too.
 */
export type MapShape = {
	type?: string
	id?: string | number
	properties?: Record<string, unknown> | null
}

/**
 * A GeoJSON feature, structurally: enough shape for region identity and
 * drawing. Atlas data (`us-atlas`, `world-atlas`) and Photon results satisfy it
 * as-is.
 *
 * @remarks The geometry is `d3-geo`'s own union rather than an opaque `object`,
 * so a reader that walks it narrows on `type` where it used to cast. Holding it
 * opaque was meant to keep `@types/geojson` out of a consumer's graph, which it
 * never did. `@types/d3-geo` declares that package as its own dependency, and
 * `packages/ui` depends on `@types/d3-geo` directly.
 */
export type MapFeature = {
	type: 'Feature'
	id?: string | number
	properties?: Record<string, unknown> | null
	geometry: GeoGeometryObjects | null
}

/** A GeoJSON feature collection of {@link MapFeature}s. */
export type MapFeatureCollection = {
	type: 'FeatureCollection'
	features: MapFeature[]
}

/**
 * A TopoJSON topology, structurally: the shape atlas packages ship. Which of
 * its `objects` draws is chosen by `geographyObject` (defaulting to the first
 * key).
 */
export type MapTopology = {
	/**
	 * `'Topology'`. The type is `string`, because an atlas imported as JSON
	 * gets `type: string`, and it must assign with no cast.
	 */
	type: string
	objects: Record<string, object>
	arcs: unknown[]
}

/**
 * Prop-supplied map geometry: a TopoJSON topology or a ready GeoJSON feature
 * collection. The package ships no atlas data: pass `us-atlas`,
 * `world-atlas`, or any equivalent source.
 */
export type MapGeography = MapTopology | MapFeatureCollection

/**
 * One region category: the data value it matches, with optional legend text,
 * a color override, a soft or tinted tone, and stripes of a second color. Omitted
 * entirely, categories derive from the data in first-appearance order.
 */
export type MapCategory = {
	/** The value of `categoryKey` this category collects. */
	value: string
	/** Legend and tooltip text; defaults to `value`. */
	label?: string
} & (
	| {
			/**
			 * The color of the category: a palette slot, or a raw CSS color such as
			 * the hex of a party. Give `light-dark(…)` for a raw color with a step for
			 * each mode. Defaults to the categorical slot palette in fixed order, so a
			 * category keeps its color when siblings toggle. A raw color opts the
			 * category out of that palette, so keep it apart from its neighbors. The
			 * text on a region contrasts with a raw color in hex, `rgb(…)`, or
			 * `oklch(…)`, alone or in `light-dark(…)`. On another form it takes the
			 * ink of the surface.
			 */
			color?: MapSeriesColor | (string & {})
			/**
			 * The step of the color. `'soft'` paints the region and its swatch in a
			 * lighter step of the same hue, so a category can stand beside its full
			 * tone: a lead that is not called yet beside a win, for example. `'tint'`
			 * paints the region and its swatch in the full step at 35% alpha, so the
			 * region reads as tinted ground under the marks that stand on it, such as
			 * the dots of a `MapPoints`. The seams between the regions keep their full
			 * ink. A `zinc` tint has no hue, and it is near the fill of a region with
			 * no data, so do not use it beside regions with no data.
			 *
			 * @defaultValue 'solid'
			 */
			tone?: 'solid' | 'soft' | 'tint'
			stripes?: undefined
	  }
	| {
			/** The first color of the stripes: a palette slot. */
			color?: MapSeriesColor
			/**
			 * The step of both colors of the stripes. A tint takes no stripes: the
			 * swatch lays the second color over the first, and two inks at 35% alpha
			 * blend into a color that no region shows.
			 *
			 * @defaultValue 'solid'
			 */
			tone?: 'solid' | 'soft'
			/**
			 * A second color. The region then draws in diagonal stripes of `color` and
			 * this color, and its legend and tooltip swatches show the same stripes:
			 * a state whose seats split between two parties, for example.
			 */
			stripes: MapSeriesColor
	  }
)

/**
 * A picked overlay mark, in the pair its reporters hand back: the mark's `id`,
 * and which of its stops. The stop is a `MapPoints` dot's index in the points
 * the caller passed. Omitting the index names the mark's first stop, which is
 * the whole of a singular mark. An index the mark has no stop for picks
 * nothing, the same silence an id naming no mark keeps.
 */
export type MapOverlaySelection = {
	id: string
	index?: number
}

/**
 * A built-in projection name; the US composite places Alaska and Hawaii as
 * insets. `'identity'` draws a geography that is already projected, such as the
 * `us-atlas` `*-albers-10m` files. Its coordinates are frame units with `y`
 * down, so the map scales and moves them to the frame and does no spherical
 * math. A projected atlas costs a small part of the walk that `'albers-usa'`
 * makes through every coordinate.
 *
 * Marks, coverage, and the graticule read longitude and latitude, so they do
 * not apply under `'identity'`. The map draws no sphere outline there.
 */
export type MapNamedProjection = 'mercator' | 'albers-usa' | 'equal-earth' | 'identity'

/**
 * How the map projects the globe onto the frame: a built-in name, or any
 * `d3-geo` projection instance as the escape hatch. The map fits a projection to
 * the drawn geography one time, and a frame transform carries its output onto
 * the measured frame at each size. A passed instance keeps that fit. Thus a
 * point that the consumer projects through the instance lands in the units of
 * the canonical frame. Two maps can take one instance, and each draws at its own
 * fit. The instance then holds the fit of the map that read it last, so give
 * each map its own instance where you project through it.
 */
export type MapProjection = MapNamedProjection | GeoProjection

/**
 * The map frame's aspect ratio:
 *
 * - `'auto'` takes the fitted geography's own projected proportions.
 * - A `width / height` number or `"4/3"` string fixes one.
 * - `false` leaves the frame free-form to fill its container.
 */
export type MapAspectRatio = number | `${number}/${number}` | 'auto' | false

/**
 * Where the map's legend sits around the plot: a centered row above or below
 * it, or a column panel beside it. The panel sits side by side once the map's
 * own width reaches `@lg` (32rem), and under the map below that. The viewport
 * does not decide it.
 */
export type MapLegendPlacement = ChartLegendPlacement

/**
 * Where the zoom buttons of a zooming map sit around the plot: a row centered
 * above or below it, or a stack centered beside it. The sides are physical, as
 * the sides of {@link MapLegendPlacement} are.
 */
export type MapZoomControlsPlacement = 'top' | 'right' | 'bottom' | 'left'
