'use client'

import type { CSSProperties, MouseEvent, PointerEvent, ReactNode, RefObject } from 'react'
import { Fragment, memo, useCallback, useId, useMemo } from 'react'
import { cn } from '../../core/cn'
import type { EntryWindow } from '../../hooks/use-entry-window'
import { useEntryWindow } from '../../hooks/use-entry-window'
import type { ChartPress } from '../../plot/press'
import { clickPress } from '../../plot/press'
import type { WashDelay } from '../../plot/use-plot-sweep'
import { usePlotSweep } from '../../plot/use-plot-sweep'
import { k } from '../../recipes/kata/map'
import {
	MapZoomScaleContext,
	useMapHoverActions,
	useMapHoverState,
	useMapPlat,
	useMapPointed,
	useMapZoomScale,
} from './context'
import {
	REGION_CURSOR_STROKE_WIDTH,
	REGION_SELECTED_STROKE_WIDTH,
	REGION_STROKE_WIDTH,
	STRIPE_TILE,
} from './engine/map-constants'
import type { StaticMapGeometry } from './engine/map-geometry/cache'
import { regionIndexAt } from './engine/map-hover/anchor'
import { pixelScale } from './engine/map-projection/frame'
import type { MapCategoryMeta } from './engine/map-region/category'
import type { MapRegionLayer } from './engine/map-region/paint'
import { regionPaint, resolveRegionPaints, stripePatternId } from './engine/map-region/paint'
import type { MapTransform } from './engine/map-zoom/transform'
import { transformAttribute } from './engine/map-zoom/transform'
import { MapRegionLabels } from './map-region-labels'
import { MapRegionsLit } from './map-regions-lit'

/**
 * Props for {@link MapRegions}: what both layers draw from, minus the paint
 * table (this component resolves that itself, from the categories and the
 * toggles below).
 *
 * @internal
 */
export type MapRegionsProps = Omit<MapRegionLayer, 'paints'> & {
	categories: MapCategoryMeta[]
	/** Whether the layer's values are still loading (see {@link k.region.loading}). */
	loading?: boolean
	/**
	 * The view transform the paths are drawn under, `null` where they already sit
	 * in the drawn frame. A measured refit carries the canonical paths here, rather
	 * than rewriting every `d`. The group republishes the CSS-pixel scale
	 * beneath it. A spec under it therefore converts by one multiply, and never
	 * asks what either transform is.
	 */
	frame: MapTransform | null
	/**
	 * Whether anything on this map reads what the pointer is on. The rows matched a
	 * region, or a reporter asked to be told, and the caller has not switched the
	 * layer off. Off, the region paths take no pointer handlers at all. The
	 * delegated pick and menu arrive `undefined` beside it, since a switched-off
	 * layer withdraws all three.
	 *
	 * Otherwise a backdrop map commits hover state on every move across every one
	 * of its paths. That re-renders the provider, and a tooltip that resolves
	 * nothing. The pointed-emphasis gate lights no
	 * unmatched region, so the whole cascade ends where it began.
	 *
	 * Whatever feeds this must read the same on the first commit as on the next.
	 * That is why a registered overlay never does, though it counts as a readout
	 * for the table and the tab stop. Overlays register from an effect. If they
	 * fold in, this flips a beat after mount, fails the layer's memo, and re-maps
	 * the whole atlas a second time. A category match and a reporter
	 * prop are both settled before the first paint.
	 *
	 * A clickable map keeps its affordance either way: the pointer cursor and
	 * the hover brightening are classes on the layer and the path, not this.
	 */
	interactive: boolean
	/** Toggled-off legend ids; a hidden category's regions fall back to neutral. */
	hidden: ReadonlySet<string>
	/** The emphasized legend id; regions outside its category recede. */
	emphasis: string | null
	/** Whether the pointed mark and the emphasis recede the layer (`MapPlatProps.recede`). */
	recede: boolean
	animate: boolean
	/**
	 * Each region's position along an `animate="sweep"` reveal, from `0` (east)
	 * to `1` (west), or `null` for no sweep. See {@link usePlotSweep}.
	 */
	sweep: (() => readonly (number | null)[]) | null
	/**
	 * Gets the element that holds the region paths. The plat reads the color wash
	 * of the regions from it (`useMapToggle`), and so does the sweep.
	 */
	layer: RefObject<SVGGElement | null>
	/**
	 * Reports the region under a click, resolved by {@link regionIndexAt}
	 * delegation on the layer group. The memoized per-region paths therefore take
	 * no handler prop. This handler's identity (the one input here a consumer
	 * controls) never reaches the layer the county atlas depends on. When it is
	 * set, each region that `disabled` does not mark takes the pointer cursor and
	 * the hover emphasis, no-data ones included. Under a click each is a target,
	 * not just the matched ones.
	 *
	 * The paths themselves stay presentational. The plot is a `role="img"` leaf
	 * over an `aria-hidden` SVG. A focusable path would therefore be unreachable
	 * to assistive tech, and, at a county atlas's scale, thousands of invisible
	 * stops. The keyboard reaches this click through the plot region instead.
	 * That is one tab stop whose cursor Enter and Space activate
	 * (`use-map-keyboard`). The same report therefore answers both inputs, and the
	 * region values stay in the data table for parity.
	 */
	onRegionClick?: (index: number, press: ChartPress) => void
	/**
	 * Each region that takes no click, by feature index, from `MapPlat`'s
	 * `isRegionDisabled`. A disabled region takes the default cursor, and the
	 * hover emphasis only where it carries data. {@link onRegionClick} arrives
	 * already gated, so the layer reads this for the paint alone. `undefined`
	 * where every region answers.
	 */
	disabled: readonly boolean[] | undefined
	/**
	 * Reports the region under a right-click, resolved by the same
	 * {@link regionIndexAt} delegation {@link onRegionClick} uses. The hover
	 * provider deliberately isolates its state. A context menu wrapping the map
	 * from outside therefore cannot read it, and the clicked region must be
	 * reported outward instead.
	 *
	 * Unlike {@link onRegionClick} this takes no pointer affordance. A right-click
	 * is not advertised by a cursor. The keyboard route is the plot region's: the
	 * ContextMenu key fires at the focused plot, not at a path, and the cursor
	 * reports its region through this same reporter. Never prevents default, so
	 * that menu still opens; this only names WHICH region it opened over.
	 */
	onRegionContextMenu?: (index: number) => void
	/**
	 * The feature indices of the selected regions, empty when nothing is picked:
	 * {@link MapPlat} resolves them from the public identities. They only ring the
	 * regions. The clickability of the layer rides {@link onRegionClick} alone, so
	 * a map that shows a pick made elsewhere takes no pointer affordance that it
	 * cannot honor.
	 */
	selected: readonly number[]
	/** The text of each region, `null` where none draws. */
	texts: readonly (string | null)[] | null
	/** The geometry that the texts find their place on. */
	statics: StaticMapGeometry
}

/**
 * A delegated pointer handler for the region layer. It resolves the region under
 * the event through {@link regionIndexAt}, and reports its index. It reports
 * nothing when the event landed off every region. `undefined` for an absent
 * reporter, so the layer group takes no handler it would only no-op in.
 *
 * One resolver for the click and the right-click, so the two can't drift on what
 * counts as a hit. Delegated here rather than per path, it keeps the handler
 * off `Region`'s memo comparison across thousands of instances.
 *
 * @internal
 */
function regionDelegate(
	report: ((index: number, event: MouseEvent) => void) | undefined,
): ((event: MouseEvent) => void) | undefined {
	if (report === undefined) return undefined

	return (event) => {
		const index = regionIndexAt(event.target)

		if (index !== null) report(index, event)
	}
}

/** Props for {@link Region}: one feature's path plus its resolved paint. @internal */
type RegionProps = {
	d: string
	index: number
	className: string
	/** The `fill` attribute color for a numeric bin, `undefined` for a class fill. */
	fillColor: string | undefined
	/** The sweep delay of the wash, `undefined` where the region washes at once. */
	style: CSSProperties | undefined
	onTrack: MapRegionsBaseProps['onTrack']
}

/**
 * One region path. A categorical slot fills by Tailwind class; a numeric bin
 * fills by a `fill` attribute color from the consumer's `colorRange`.
 * No-data takes the neutral class.
 *
 * Memoized on its resolved primitives. A legend toggle re-renders the
 * categories whose paint changed, and every other region holds its last
 * render. The sweep delays are shared objects, so a region outside
 * the change compares equal on its style too, until the sweep retires.
 *
 * @internal
 */
const Region = memo(function Region({
	d,
	index,
	className,
	fillColor,
	style,
	onTrack,
}: RegionProps) {
	return (
		<path
			// The region's DOM anchor: the hover provider's scroll-settle resolve,
			// the shared track handler, and the tests name the region straight off
			// this attribute. It is not a `data-slot` on purpose. The stylesheet
			// carries `[data-slot=…]` attribute selectors for other components. On a
			// county atlas, each of thousands of paths then pays attribute-rule
			// matching at the first style resolution. That is a large share of the
			// mount, for an anchor that no style reads. The layer keeps its
			// `map-regions` slot.
			data-region-index={index}
			d={d}
			// A numeric bin's color rides the `fill` presentation attribute, not
			// an inline style. A CSSOM style declaration on each element is a large
			// share of the choropleth mount. A value paint carries no fill class.
			// Only the `@starting-style` of its wash (`k.entry.region.wash`) sits
			// above the attribute, at the start of the entry.
			fill={fillColor}
			// No width of its own: the seam is inherited from `MapRegionsGroup`, which
			// states why.
			className={className}
			style={style}
			onPointerEnter={onTrack}
			onPointerMove={onTrack}
		/>
	)
})

/**
 * The regions that draw, each with its index. The index is the identity of a
 * region: the features, the categories, the hover target, and the lit layer all
 * name a region by it.
 *
 * @internal
 */
function drawnRegions(paths: (string | null)[]): { index: number; d: string }[] {
	return paths.flatMap((d, index) => (d === null ? [] : [{ index, d }]))
}

/** Props for {@link MapRegionsBase}: the layer's own inputs, none of the shared emphasis. @internal */
type MapRegionsBaseProps = MapRegionLayer & {
	delay: WashDelay
	disabled: readonly boolean[] | undefined
	/** `undefined` on a map with nothing to read out, which answers no pointer. */
	onTrack: ((event: PointerEvent<SVGElement>) => void) | undefined
}

/**
 * Every region path, painted by category. Deliberately blind to the shared
 * emphasis. The pointed mark and the legend focus recede this layer from
 * outside ({@link MapRegions}). On a county atlas the three-thousand-path tree
 * therefore never re-renders while the pointer travels, or a legend chip is
 * held. Only a toggle, the end of a sweep, or new geometry re-maps it. The
 * paint table arrives resolved from the parent, so the memo compares one
 * stable reference where it once compared the four inputs behind it.
 *
 * @internal
 */
const MapRegionsBase = memo(function MapRegionsBase({
	paths,
	regionCategory,
	paints,
	delay,
	disabled,
	onTrack,
}: MapRegionsBaseProps) {
	const drawn = useMemo(() => drawnRegions(paths), [paths])

	return (
		<>
			{drawn.map(({ index, d }) => {
				const paint = regionPaint(paints, regionCategory, index)

				return (
					<Region
						key={index}
						d={d}
						index={index}
						className={disabled?.[index] === true ? paint.disabledClassName : paint.className}
						fillColor={paint.fillColor}
						style={delay(index)}
						onTrack={onTrack}
					/>
				)
			})}
		</>
	)
})

/**
 * The region paths, every feature filled by its category's slot color. The
 * neutral no-data fill stands where nothing matches, or the category is toggled
 * off. A hole in a map reads broken, unlike a missing bar. Regions are their own
 * hit targets: browser SVG hit testing is the point-in-polygon test, so pointing
 * one moves the shared hover target directly.
 *
 * The shared emphasis recedes the layer as one group. The pointed mark isolates
 * itself, else the legend's focused group holds. The emphasized marks redraw lit
 * above it ({@link MapRegionsLit}), and stay lit while a lift fades the layer
 * back up. One element fades in place of thousands of per-path transitions, and
 * the base tree holds its render through the whole interaction.
 *
 * The selected regions ring above both and outside the recede, so the standing
 * picks outlast every passing emphasis. A selection made before the pointer
 * arrived must not vanish under it. The ring marks each region rather than
 * repainting it: `fill="none"` leaves the color of the region, and whatever dim
 * it carries, reading through. All the rings are one path, so a large selection
 * adds one element, not one element for each region.
 *
 * @remarks Under `animate` the geography paints solid at once, and only the
 * category color washes in. A layer that the client mounts opens an entry
 * window ({@link useEntryWindow}), and every region's fill crossfades from the
 * neutral backdrop to its slot color at once. A layer that the server painted
 * opens none, so its first paint shows the colors. It is a CSS color
 * transition on a plain `<path>`, not a motion fade. The geometry itself
 * therefore never fades, a many-region atlas never draws out the reveal, and
 * the region layer carries no motion runtime.
 *
 * `motion-reduce` drops the transition. A later legend toggle crossfades on the
 * same tempo. Under `animate="sweep"` the reveal alone washes
 * across the map from east to west ({@link usePlotSweep}).
 *
 * Memoized so it repaints only when its own geometry, category, or legend
 * state changes. An overlay child registering its legend entry re-renders the
 * plat, but the region layer holds. The pointed mark arrives through its own
 * context, past the memo. It lands on the recede wrapper and the lit overlay
 * only, and on the texts, which dim with the layer. A crossing therefore
 * re-renders one copy path and the texts, while the three-thousand-path base
 * stands.
 * @internal
 */
export const MapRegions = memo(function MapRegions({
	paths,
	frame,
	regionCategory,
	categories,
	interactive,
	hidden,
	emphasis,
	recede,
	animate,
	sweep,
	layer,
	onRegionClick,
	disabled,
	onRegionContextMenu,
	selected,
	loading,
	texts,
	statics,
}: MapRegionsProps) {
	const { set } = useMapHoverActions()

	// One stable handler for every region, reading the pointed index off the
	// mark's own anchor attribute: a layer re-render allocates no per-region
	// closures, and the memoized Region's props hold their identity. A text beside
	// its region carries the same anchor, and takes the same handler.
	const track = useCallback(
		(event: PointerEvent<SVGElement>) => {
			// A touch reads nothing from the map. See `useMapTouchTap`.
			if (event.pointerType === 'touch') return

			set(
				{ kind: 'region', index: Number(event.currentTarget.getAttribute('data-region-index')) },
				{ x: event.clientX, y: event.clientY },
			)
		},
		[set],
	)

	// Fixed across the pass, so it is resolved once rather than per region.
	const handleTrack = interactive ? track : undefined

	// A plat that does not recede reads no pointed mark here, so a crossing
	// renders nothing in this layer.
	const pointed = useMapPointed(({ target }) => (recede ? target : null))

	// The color reveal. The regions take their colors on the first render, so a
	// map that the server painted shows its final frame. A layer that the client
	// mounts opens an entry window, and the regions wash in from the neutral
	// (`k.entry.region.wash`). The window opens once, so a resize never replays
	// the wash.
	const { open, props: entry } = useEntryWindow(animate)

	const delay = usePlotSweep(sweep, open, layer)

	const clickable = onRegionClick !== undefined

	// One paint table for both layers: the memo's identity holds across the
	// pointed-mark re-renders this component takes per crossing, so the base
	// layer's memo still compares equal, and the lit overlay, which mounts and
	// unmounts with the emphasis, reads the cached table instead of resolving
	// its own from cold on every hover-in.
	const patternBase = `map-${useId()}`

	const paints = useMemo(
		() => resolveRegionPaints(categories, patternBase, hidden, animate, clickable),
		[categories, patternBase, hidden, animate, clickable],
	)

	// With no recede, the layer never dims, and no lit copy renders.
	const receded = recede && (pointed !== null || emphasis !== null)

	const lit = receded ? { pointed, emphasis } : { pointed: null, emphasis: null }

	// One path for every ring: the ring takes no fill, so the outlines of two
	// neighbors stroke their shared border twice in one ink, which does not show.
	// A region that the geometry dropped has a `null` path, and rings nothing.
	const selectedPath = useMemo(() => {
		const drawn = selected.flatMap((index) => paths[index] ?? [])

		return drawn.length === 0 ? null : drawn.join('')
	}, [selected, paths])

	const labels =
		texts === null || frame === null ? null : (
			<MapRegionLabels
				texts={texts}
				statics={statics}
				fit={1 / frame.k}
				regionCategory={regionCategory}
				paints={paints}
				{...lit}
				disabled={disabled}
				onTrack={handleTrack}
			/>
		)

	return (
		<MapRegionsGroup
			frame={frame}
			entry={entry}
			// The cursor rides the group and inherits down, so thousands of paths carry
			// no per-region class.
			className={cn(clickable && k.clickable, ...(loading ? k.region.loading : []))}
			onPointerLeave={() => set(null, null)}
			// Delegated, so the click handler stays off `Region`'s memo comparison:
			// a prop across thousands of instances, and the one input here whose
			// identity a consumer controls.
			onClick={regionDelegate(
				onRegionClick && ((index, event) => onRegionClick(index, clickPress(event))),
			)}
			// Same delegation, for the region a right-click landed on. Bubbles: a
			// wrapping menu's own capture-phase reset runs first, so an off-region
			// right-click leaves its target cleared and this only fires to overwrite it.
			onContextMenu={regionDelegate(onRegionContextMenu && ((index) => onRegionContextMenu(index)))}
		>
			<MapRegionStripes categories={categories} base={patternBase} />

			<g ref={layer} data-slot="map-regions-recede" className={cn(...k.group(receded))}>
				<MapRegionsBase
					paths={paths}
					regionCategory={regionCategory}
					paints={paints}
					delay={delay}
					disabled={disabled}
					onTrack={handleTrack}
				/>
			</g>

			<MapRegionsLit {...lit} paths={paths} regionCategory={regionCategory} paints={paints} />

			{labels}

			{selectedPath !== null && <MapRegionSelected d={selectedPath} />}
			<MapRegionCursor paths={paths} />
		</MapRegionsGroup>
	)
})

/** What {@link MapRegionsGroup} carries: the layer's own group props, and its layers. @internal */
type MapRegionsGroupProps = {
	/** The view transform the paths are drawn under, `null` where they already sit in the drawn frame. */
	frame: MapTransform | null
	/** The props of the entry window of the layer ({@link useEntryWindow}). */
	entry: EntryWindow['props']
	className: string
	onPointerLeave: () => void
	/** `regionDelegate`'s return: the delegated reporters, which resolve the region from the event target. */
	onClick: ((event: MouseEvent) => void) | undefined
	onContextMenu: ((event: MouseEvent) => void) | undefined
	children: ReactNode
}

/**
 * The region layer's own group, and the one place its seam width is stated:
 * {@link REGION_STROKE_WIDTH} in frame units, which every path beneath inherits.
 *
 * The width lives on a group rather than on each path, because the layer draws
 * one path per region. That is thousands, on a ZIP or county atlas. A width
 * restated per path would put all of them through React on every notch of a
 * gesture. That is the work {@link MapRegions}' memoization prevents.
 *
 * It lives on *this* group rather than on the zoom layer above it, so the
 * constant governs an unzoomed map too. That map mounts no zoom group at all. The style
 * the browser recomputes when it changes is also bounded by the layer that owns
 * the seam.
 *
 * Its own component, so that a read of the scale re-renders this one fiber and
 * not the atlas under it. `children` are elements {@link MapRegions} already
 * built, so they bail. That is the discipline {@link MapRegionSelected} keeps
 * for the same reason.
 *
 * What the browser still does per notch is not nothing. `stroke-width`
 * inherits, so a change re-resolves style for every path beneath, and
 * re-measures each stroke's bounds. That is the cost of a hairline that holds.
 * It is less than a non-scaling stroke spends, because that stroke rebuilds a
 * transformed copy of the geometry of each path on the same notch.
 *
 * @internal
 */
function MapRegionsGroup({
	frame,
	entry,
	className,
	onPointerLeave,
	onClick,
	onContextMenu,
	children,
}: MapRegionsGroupProps) {
	// This group cannot consume its own provider, so it divides for its own
	// inherited seam and hands the same figure to everything under it.
	const beneath = useMapZoomScale() / (frame?.k ?? 1)

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a pointer delegation surface, not an interactive control. The SVG is aria-hidden under the plot's role="img". That role is itself the tab stop carrying the click's keyboard counterpart (see use-map-keyboard).
		<g
			{...entry}
			data-slot="map-regions"
			className={className}
			transform={frame === null ? undefined : transformAttribute(frame)}
			strokeWidth={REGION_STROKE_WIDTH * beneath}
			onPointerLeave={onPointerLeave}
			onClick={onClick}
			onContextMenu={onContextMenu}
		>
			{/* Republished rather than passed down, because this group applies a
			    transform. Every layer here keeps one rule: the group that transforms
			    states what a CSS pixel is beneath it. A spec added later is therefore
			    correct by construction, instead of by remembering a divisor. */}
			<MapZoomScaleContext value={beneath}>{children}</MapZoomScaleContext>
		</g>
	)
}

/**
 * The stripe patterns of the striped categories, one per category, which the
 * region fills name by {@link stripePatternId}. A tile holds one band of each
 * color and turns 45 degrees, so the bands run on the diagonal of the swatch
 * stripes (`k.stripes`).
 *
 * The tile is in the user space of the paths, which the frame and the zoom
 * scale. The tile therefore scales by the units of one CSS pixel, and a
 * band keeps its width at every zoom. It is its own component for the reason
 * {@link MapRegionSelected} gives: a read of the zoom scale re-renders these few
 * patterns, and not the atlas.
 *
 * Before the box is measured, as on the server, the canonical frame scales to
 * meet a box that no render knows, so no number gives the units of one pixel.
 * The fill is then an outer pattern over the whole canonical frame. It holds a
 * group that a rule scales to one pixel for each unit ({@link pixelScale}), and
 * a rect in that group paints the tile. The first paint therefore draws the
 * bands at their width in pixels, as the measured frame draws them. The scale
 * is on the group and not on the tile, because WebKit ignores a CSS transform
 * on a pattern.
 *
 * @internal
 */
function MapRegionStripes({ categories, base }: { categories: MapCategoryMeta[]; base: string }) {
	const unitsPerPixel = useMapZoomScale()

	const { unmeasured } = useMapPlat()

	const striped = categories.flatMap((meta, index) =>
		meta.paint.kind === 'stripes' ? [{ index, paint: meta.paint }] : [],
	)

	if (striped.length === 0) return null

	const band = STRIPE_TILE / 2

	const scope = `${base}-pixel`

	const rule =
		unmeasured === null
			? null
			: `[data-map-stripes="${scope}"]{${pixelScale(unmeasured.width, unmeasured.width / unmeasured.height)}}`

	return (
		<defs data-slot="map-region-stripes">
			{rule !== null && <style suppressHydrationWarning>{rule}</style>}

			{striped.map(({ index, paint }) => {
				const id = stripePatternId(base, index)

				const tile = unmeasured === null ? id : `${id}-tile`

				return (
					<Fragment key={index}>
						<pattern
							id={tile}
							patternUnits="userSpaceOnUse"
							width={STRIPE_TILE}
							height={STRIPE_TILE}
							patternTransform={`rotate(45) scale(${unitsPerPixel})`}
						>
							<rect width={band} height={STRIPE_TILE} className={cn(...paint.first.fill)} />

							<rect
								x={band}
								width={band}
								height={STRIPE_TILE}
								className={cn(...paint.second.fill)}
							/>
						</pattern>

						{unmeasured !== null && (
							<pattern
								id={id}
								patternUnits="userSpaceOnUse"
								width={unmeasured.width}
								height={unmeasured.height}
							>
								<g data-map-stripes={scope}>
									{/* The plot box in pixels, which holds the drawn frame. */}
									<rect style={PLOT_BOX} fill={`url(#${tile})`} />
								</g>
							</pattern>
						)}
					</Fragment>
				)
			})}
		</defs>
	)
}

/** The size of the plot box, for a rect in a group at one unit for each pixel. @internal */
const PLOT_BOX = { width: '100cqw', height: '100cqh' } satisfies CSSProperties

/**
 * The ring on the picked region, a step over the seam. It therefore reads as a
 * mark on the region, rather than a heavier shared border.
 *
 * Its own component because its width is not the inherited hairline, so it
 * reads the zoom scale. Reading it here confines the per-notch re-render to this
 * one path; read in {@link MapRegions} it would take the whole atlas with it.
 *
 * @internal
 */
function MapRegionSelected({ d }: { d: string }) {
	const unitsPerPixel = useMapZoomScale()

	return (
		<path
			data-slot="map-region-selected"
			d={d}
			fill="none"
			strokeWidth={REGION_SELECTED_STROKE_WIDTH * unitsPerPixel}
			// No region anchor and no pointer events: the base path stays the
			// sole hit target, the discipline the lit copies keep.
			className={cn('pointer-events-none', ...k.selected)}
		/>
	)
}

/**
 * The outline of the region under the keyboard cursor. The class keeps it
 * invisible until the plot has the keyboard focus ({@link k.region.cursor}).
 *
 * It reads the hover target, not the gated pointed mark. A region with no
 * data takes no emphasis, but the cursor can stop on it, and the user must see
 * where the cursor is (WCAG 2.2 SC 2.4.7). Its own component, like
 * {@link MapRegionSelected}: the hover state and the zoom scale change often,
 * and here a change re-renders two paths, not the atlas.
 *
 * @internal
 */
function MapRegionCursor({ paths }: { paths: readonly (string | null)[] }) {
	const { target } = useMapHoverState()

	const unitsPerPixel = useMapZoomScale()

	const d = target?.kind === 'region' ? paths[target.index] : null

	if (!d) return null

	return (
		<g data-slot="map-region-cursor" fill="none" className="pointer-events-none">
			<path
				d={d}
				strokeWidth={REGION_CURSOR_STROKE_WIDTH.halo * unitsPerPixel}
				className={cn(...k.region.cursor.halo)}
			/>
			<path
				d={d}
				strokeWidth={REGION_CURSOR_STROKE_WIDTH.ring * unitsPerPixel}
				className={cn(...k.region.cursor.ring)}
			/>
		</g>
	)
}
