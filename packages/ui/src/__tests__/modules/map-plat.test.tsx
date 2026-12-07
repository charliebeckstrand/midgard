import { renderToString } from 'react-dom/server'
import { describe, expect, vi } from 'vitest'
import { MapGeofence, MapPlat, MapPoint, MapPoints } from '../../modules/map'
import { ALBERS_USA_ASPECT, REGION_STROKE_WIDTH } from '../../modules/map/engine/map-constants'
import { REGION_FADE } from '../../modules/map/engine/map-motion'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import {
	act,
	allBySlot,
	allRegions,
	bySlot,
	fireEvent,
	firstRegion,
	getSlot,
	layerScale,
	present,
	renderUI,
	stubMatchMedia,
	tableRows,
	within,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { FIXTURE_GEOJSON, FIXTURE_TOPOLOGY } from '../helpers/map-geography'
import { categoricalPlat } from '../helpers/map-plat'
import { CLICK } from '../helpers/press'
import { MAP_RECEDE } from '../helpers/recede'
import { stubRunningTransitions } from '../helpers/running-transitions'

describe('MapPlat', () => {
	it('draws one region per feature under a labeled role="img" plot', () => {
		const { container } = renderUI(categoricalPlat())

		expect(allRegions(container)).toHaveLength(3)

		expect(bySlot(container, 'map-plot')).toHaveRole('img')

		expect(bySlot(container, 'map-plot')).toHaveAttribute('aria-label', 'Zones')

		expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
	})

	it('keeps a long press on the plot from starting a text selection', () => {
		const { container } = renderUI(categoricalPlat())

		// iOS Safari can select text in a descendant of a `select-none` box, so every
		// descendant also sets it, as on the chart roots.
		expect(bySlot(container, 'map-plot')).toHaveClass(
			'select-none',
			'**:select-none',
			'[-webkit-touch-callout:none]',
		)
	})

	it('decodes a TopoJSON topology to the same regions', () => {
		const { container } = renderUI(categoricalPlat({ geography: FIXTURE_TOPOLOGY }))

		expect(allRegions(container)).toHaveLength(3)
	})

	it('paints the neutral geography before the container is measured', () => {
		// No width and an unmeasured container (jsdom reports 0): the map must
		// still draw the geography from the canonical fit on the first commit;
		// the SVG appears with its region paths rather than waiting on a measure.
		const { container } = renderUI(<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} />)

		const svg = container.querySelector('svg')

		expect(svg).toBeInTheDocument()

		expect(svg?.getAttribute('viewBox')).toMatch(/^0 0 \d/)

		expect(allRegions(container)).toHaveLength(3)
	})

	it('paints the canonical frame before it is measured under a fixed aspect', () => {
		// jsdom never measures, so this is the frame that the server draws. The
		// canonical frame scales to meet the box, and its strokes keep their width
		// in px until the measured frame replaces it.
		const { container } = renderUI(
			<MapPlat aria-label="Tile" geography={FIXTURE_GEOJSON} aspectRatio="16/9" />,
		)

		const svg = container.querySelector('svg')

		expect(svg?.getAttribute('viewBox')).toMatch(/^0 0 1000 /)

		expect(svg).toHaveClass('[&_*]:[vector-effect:non-scaling-stroke]')

		expect(allRegions(container)).toHaveLength(3)
	})

	it('paints immediately under a fixed aspect when an explicit width fixes the frame', () => {
		// An explicit width is already "measured" (the SSR / test path), so the map
		// draws the measured frame on the first commit, with strokes in frame units.
		const { container } = renderUI(categoricalPlat({ aspectRatio: '16/9' }))

		expect(container.querySelector('svg')).not.toHaveClass(
			'[&_*]:[vector-effect:non-scaling-stroke]',
		)

		expect(allRegions(container)).toHaveLength(3)
	})

	it('carries the canonical paths onto a measured frame, for a geography that holds a point also', () => {
		/** The largest x of a region path, in the units of the path. */
		const reach = (region: Element | undefined) =>
			Math.max(
				...Array.from((region?.getAttribute('d') ?? '').matchAll(/[ML](-?[\d.]+),/g), (match) =>
					Number(match[1]),
				),
			)

		const areas = renderUI(<MapPlat aria-label="Areas" geography={FIXTURE_GEOJSON} width={400} />)

		// The paths stay in the canonical frame, 1000 wide, and the layer moves them
		// onto the frame of 400 with one transform.
		expect(reach(allRegions(areas.container)[2])).toBeGreaterThan(400)

		expect(layerScale(bySlot(areas.container, 'map-regions'))).toBeLessThan(1)

		const pinned = renderUI(
			<MapPlat
				aria-label="Pinned"
				geography={{
					type: 'FeatureCollection',
					features: [
						...FIXTURE_GEOJSON.features,
						{
							type: 'Feature',
							id: 'P',
							properties: { name: 'Pin' },
							geometry: { type: 'Point', coordinates: [15, 5] },
						},
					],
				}}
				width={400}
			/>,
		)

		// The buffer declines a geography that holds a point, so its paths come from
		// the direct walk. They take the same route: the canonical frame, under the
		// transform of the layer. d3 draws the point at a radius in the units of
		// the path, so the point scales with the frame.
		expect(reach(allRegions(pinned.container)[2])).toBeGreaterThan(400)

		expect(layerScale(bySlot(pinned.container, 'map-regions'))).toBeLessThan(1)
	})

	it('reserves the frame without geography and paints it once provided', () => {
		// A lazily fetched atlas passes through as null: no guard at the call
		// site, no crash; the plot box holds the space, then the geography
		// draws in when it lands.
		const { container, rerender } = renderUI(
			<MapPlat aria-label="Backdrop" geography={null} width={400} />,
		)

		// The reserved plot box holds the space; nothing is drawn yet.
		expect(bySlot(container, 'map-plot')).toBeInTheDocument()

		expect(allRegions(container)).toHaveLength(0)

		rerender(<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} width={400} />)

		expect(allRegions(container)).toHaveLength(3)
	})

	it('reserves the US ratio for an albers-usa plat awaiting its geography', () => {
		// Without geography the frame would fall back to 16/9 and then jump when
		// the atlas lands; albers-usa is the US, so it holds the US ratio through
		// the load: no height shift.
		const { container } = renderUI(
			<MapPlat aria-label="US" geography={null} projection="albers-usa" />,
		)

		const box = bySlot(container, 'map-plot')?.querySelector('[data-slot="aspect-ratio"]')

		expect(box).toHaveStyle({ aspectRatio: String(ALBERS_USA_ASPECT) })
	})

	it('washes color in over solid geography under animate, never fading the paths', () => {
		const { container } = renderUI(categoricalPlat({ animate: true }))

		const [alpha] = allRegions(container)

		// A plain <path> carrying the color transition (not a motion opacity
		// fade) so the geometry is legible at once and only the fill animates on.
		expect(alpha?.tagName.toLowerCase()).toBe('path')

		expect(alpha?.getAttribute('class')).toContain('transition-colors')

		expect(alpha?.getAttribute('style') ?? '').not.toContain('opacity')

		// The category color resolves once the reveal flag flips post-mount.
		expect(alpha?.getAttribute('class')).toContain('fill-blue-600')
	})

	it('sweeps the reveal from east to west, then washes a later toggle at once', async () => {
		const wash = stubRunningTransitions('fill')

		const { container } = renderUI(categoricalPlat({ animate: 'sweep' }))

		const delays = () => allRegions(container).map((region) => region.style.transitionDelay)

		// Alpha is the most western region and Gamma the most eastern, so the
		// wave starts at Gamma and ends at Alpha.
		expect(delays()).toEqual(['300ms', '160ms', '0ms'])

		await wash.land()

		// The delays belong to the reveal. Left in place, they would hold back each
		// later legend toggle by the place of the region.
		expect(delays()).toEqual(['', '', ''])
	})

	it('washes every region in at once, on the fade the legend hold waits out', () => {
		const { container } = renderUI(categoricalPlat({ animate: true }))

		for (const region of allRegions(container)) {
			// One tempo for the whole layer, held by class: no region carries a
			// delay of its own, so a later legend toggle repaints on the same beat.
			expect(region.getAttribute('class')).toContain(`duration-${REGION_FADE.duration * 1000}`)

			expect(region.getAttribute('style')).toBeNull()
		}
	})

	it('colors matched regions by category slot and leaves the rest neutral', () => {
		const { container } = renderUI(categoricalPlat())

		const [alpha, beta, gamma] = allRegions(container)

		// First-appearance order: East takes the first slot, West the second.
		expect(alpha?.getAttribute('class')).toContain('fill-blue-600')

		expect(beta?.getAttribute('class')).toContain('fill-orange-600')

		expect(gamma?.getAttribute('class')).toContain('fill-zinc-200')
	})

	it('honors explicit category order, color, and label', () => {
		const { container } = renderUI(
			categoricalPlat({
				categories: [{ value: 'West', label: 'Western zone', color: 'rose' }, { value: 'East' }],
			}),
		)

		const [alpha, beta] = allRegions(container)

		expect(beta?.getAttribute('class')).toContain('fill-rose-600')

		// East falls to the second slot under the explicit order.
		expect(alpha?.getAttribute('class')).toContain('fill-orange-600')

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'Western zone',
			'East',
		])
	})

	it('paints a soft category in the soft step and a striped one from its pattern', () => {
		const { container } = renderUI(
			categoricalPlat({
				categories: [
					{ value: 'East', color: 'blue', tone: 'soft' },
					{ value: 'West', color: 'blue', stripes: 'red' },
				],
			}),
		)

		const [alpha, beta] = allRegions(container)

		expect(alpha?.getAttribute('class')).toContain('fill-blue-300')

		// The striped region names its pattern, and takes no fill class over it.
		const fill = beta?.getAttribute('fill') ?? ''

		expect(fill).toMatch(/^url\(#.+\)$/)

		expect(beta?.getAttribute('class')).not.toContain('fill-blue-600')

		const pattern = present(
			container.querySelector(`pattern[id="${fill.slice(5, -1)}"]`),
			'the stripe pattern',
		)

		expect([...pattern.querySelectorAll('rect')].map((rect) => rect.getAttribute('class'))).toEqual(
			[expect.stringContaining('fill-blue-600'), expect.stringContaining('fill-red-600')],
		)

		// The legend swatch lays the second color over the first.
		const [, striped] = allBySlot(container, 'map-legend-item')

		const swatch = present(striped?.querySelector('[data-slot="swatch"]'), 'the striped swatch')

		expect(swatch.getAttribute('class')).toContain('text-blue-600')

		expect(bySlot(swatch, 'map-swatch-stripes')?.getAttribute('class')).toContain('text-red-600')

		// The tooltip swatch shows the same stripes.
		fireEvent.pointerEnter(beta as Element, { clientX: 200, clientY: 20 })

		const tooltip = present(bySlot(container, 'tooltip-content'), 'the tooltip')

		expect(bySlot(tooltip, 'map-swatch-stripes')?.getAttribute('class')).toContain('text-red-600')
	})

	it('shows the legend for two categories and drops it without data', () => {
		const withData = renderUI(categoricalPlat())

		expect(allBySlot(withData.container, 'map-legend-item')).toHaveLength(2)

		const bare = renderUI(<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} width={400} />)

		expect(bySlot(bare.container, 'map-legend')).toBeNull()

		expect(bySlot(bare.container, 'map-legend-box')).toBeNull()

		expect(bySlot(bare.container, 'map-table')).toBeNull()
	})

	it('reserves the legend box ahead of overlay registration, and not under legend={false}', () => {
		// Children that never register stand in for overlays whose entries land
		// late: the box must hold the space before any button exists.
		const pending = renderUI(
			<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} width={400}>
				<circle r={1} />

				<circle r={2} />
			</MapPlat>,
		)

		expect(bySlot(pending.container, 'map-legend-box')).toBeInTheDocument()

		expect(bySlot(pending.container, 'map-legend')).toBeNull()

		const off = renderUI(categoricalPlat({ legend: false }))

		expect(bySlot(off.container, 'map-legend-box')).toBeNull()
	})

	it('hides the legend of one entry, a category or an overlay, unless forced', () => {
		const category = renderUI(categoricalPlat({ data: [{ state: 'A', zone: 'East' }] }))

		expect(bySlot(category.container, 'map-legend-box')).toBeNull()

		const overlay = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400}>
				<MapPoint label="Depot" at={[5, 5]} />
			</MapPlat>,
		)

		expect(bySlot(overlay.container, 'map-legend-box')).toBeNull()

		// `true` and a placement force the legend, as on a chart.
		for (const legend of [true, 'right'] as const) {
			const { container, unmount } = renderUI(
				<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} legend={legend}>
					<MapPoint label="Depot" at={[5, 5]} />
				</MapPlat>,
			)

			expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual(['Depot'])

			unmount()
		}
	})

	it('counts one category and one overlay as two entries', () => {
		const { container } = renderUI(
			categoricalPlat({
				data: [{ state: 'A', zone: 'East' }],
				children: <MapPoint label="Depot" at={[5, 5]} />,
			}),
		)

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'East',
			'Depot',
		])
	})

	it('counts the members of one group as one entry before and after they register', () => {
		const plat = (
			<MapPlat aria-label="Depot" geography={FIXTURE_GEOJSON} width={400}>
				<MapGeofence group="north" label="Catchment" at={[8, 5]} radius={200_000} />

				<MapPoint group="north" label="Depot" at={[8, 5]} />
			</MapPlat>
		)

		// The server markup decides the box before any member registers.
		expect(renderToString(plat)).not.toContain('data-slot="map-legend-box"')

		const { container } = renderUI(plat)

		expect(bySlot(container, 'map-legend-box')).toBeNull()
	})

	it('lets the registered entries decide once one registers', () => {
		// Two elements predict two entries, but the wrapper draws no mark. The one
		// registered entry then hides the legend.
		function Empty() {
			return null
		}

		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400}>
				<MapPoint label="Depot" at={[5, 5]} />

				<Empty />
			</MapPlat>,
		)

		expect(bySlot(container, 'map-legend-box')).toBeNull()
	})

	it('keeps the legend of a switched-off entry when the other entry unmounts', () => {
		function plat(withYard: boolean) {
			return (
				<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400}>
					<MapPoint label="Depot" at={[5, 5]} />

					{withYard && <MapPoint label="Yard" at={[25, 5]} />}
				</MapPlat>
			)
		}

		const { container, rerender } = renderUI(plat(true))

		const [depot] = allBySlot(container, 'map-legend-item')

		fireEvent.click(present(depot, 'the Depot entry'))

		rerender(plat(false))

		// The one entry left is off, so its switch stays to bring the marks back.
		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual(['Depot'])
	})

	it('shows the legend once a component that draws two marks registers them', () => {
		// One child element counts as one entry before it registers. Its two
		// entries then show the legend, which the TSDoc of `legend` states.
		function Fleet() {
			return (
				<>
					<MapPoint label="Depot" at={[5, 5]} />

					<MapPoint label="Yard" at={[25, 5]} />
				</>
			)
		}

		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400}>
				<Fleet />
			</MapPlat>,
		)

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'Depot',
			'Yard',
		])
	})

	it('reserves no legend box for children that render nothing', () => {
		// `{shown && <MapPoint />}` and a map over an empty array are no children at
		// all, so no overlay can register and the box would stay empty.
		for (const children of [false, []]) {
			const { container, unmount } = renderUI(
				<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} width={400}>
					{children}
				</MapPlat>,
			)

			expect(bySlot(container, 'map-legend-box')).toBeNull()

			unmount()
		}
	})

	it('reserves a fixed-width column for the side panel placements', () => {
		const { container } = renderUI(categoricalPlat({ legend: 'left' }))

		// The frame's grid holds the 12rem column, not the box, so the plot has its
		// width before the box is in the DOM.
		const band = bySlot(container, 'map-legend-box')?.parentElement

		expect(band).toHaveClass('[--map-rail:12rem]')

		expect(band?.getAttribute('class')).toContain(
			'@lg:grid-cols-[var(--map-rail)_[plot]_minmax(0,1fr)]',
		)

		// The side panel spans the reserved column beside the map from the map's own `@lg`.
		expect(bySlot(container, 'map-legend')?.getAttribute('class')).toContain('@lg:w-full')

		// Each placement reserves one item-row of height: the 32px of a `sm` LegendSwitch.
		for (const legend of ['left', 'top'] as const) {
			const { container: row } = renderUI(categoricalPlat({ legend }))

			expect(bySlot(row, 'map-legend-box')?.getAttribute('class')).toContain('min-h-8')
		}
	})

	it('stacks a side panel under the map below its own @lg width and beside it from there', () => {
		for (const [legend, columns] of [
			['right', '@lg:grid-cols-[[plot]_minmax(0,1fr)_var(--map-rail)]'],
			['left', '@lg:grid-cols-[var(--map-rail)_[plot]_minmax(0,1fr)]'],
		] as const) {
			const { container } = renderUI(categoricalPlat({ legend }))

			const stack = bySlot(container, 'map-legend-box')?.parentElement

			// A flex column below `@lg`, not a grid of one column: a WebKit grid row
			// keeps the height of a legend from before it wraps (`k.legend.rail`).
			expect(stack).toHaveClass('flex', 'flex-col', '@lg:grid')

			expect(stack?.getAttribute('class')).toContain(columns)

			// The legend follows the plot in the DOM, so the column puts it under the map.
			expect(stack?.lastElementChild).toBe(bySlot(container, 'map-legend-box'))
		}
	})

	it('lays the under-map legend out as a centered wrap row', () => {
		const { container } = renderUI(categoricalPlat())

		const legend = bySlot(container, 'map-legend')

		// A centered wrap row under the map, like the chart legend.
		expect(legend?.getAttribute('class')).toContain('flex-wrap')

		expect(legend?.getAttribute('class')).toContain('justify-center')

		expect(legend).toHaveAttribute('aria-orientation', 'horizontal')
	})

	it('lays a side panel out as the wrap row under the map below the frame @lg', () => {
		// Under 32rem the frame stacks the panel under the map. The panel takes the
		// centered wrap row there, and the arrows rove across it.
		const { container } = renderUI(categoricalPlat({ legend: 'right', width: 400 }))

		const legend = bySlot(container, 'map-legend')

		expect(legend).toHaveClass('flex', 'flex-wrap', 'justify-center', '@lg:grid', '@lg:grid-cols-1')

		expect(legend).toHaveAttribute('aria-orientation', 'horizontal')

		// Each entry keeps its own width in the row, and stretches to the column beside the map.
		const [entry] = allBySlot(container, 'map-legend-item')

		expect(entry).toHaveClass('@lg:w-full')

		expect(entry).not.toHaveClass('w-full')
	})

	it('toggles a category off: neutral fill, pressed off', () => {
		const { container } = renderUI(categoricalPlat())

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.click(east as HTMLButtonElement)

		expect(east).toBeUnpressed()

		const [alpha] = allRegions(container)

		expect(alpha?.getAttribute('class')).toContain('fill-zinc-200')
	})

	it('keeps a toggled-off category tied to its value when the data reorders', () => {
		const readLabel = (el: Element) =>
			bySlot(el as HTMLElement, 'map-legend-label')?.textContent ?? ''

		const pressedByLabel = (root: HTMLElement) =>
			Object.fromEntries(
				allBySlot(root, 'map-legend-item').map((el) => [
					readLabel(el),
					el.getAttribute('aria-pressed'),
				]),
			)

		// First-appearance order: East, then West.
		const { container, rerender } = renderUI(
			categoricalPlat({
				data: [
					{ state: 'A', zone: 'East' },
					{ state: 'B', zone: 'West' },
				],
			}),
		)

		const west = allBySlot(container, 'map-legend-item').find((el) => readLabel(el) === 'West')

		fireEvent.click(west as HTMLButtonElement)

		expect(pressedByLabel(container)).toEqual({ East: 'true', West: 'false' })

		// A data update flips first-appearance order to West, then East. An
		// index-keyed toggle would now strike East: the token `category:1` moved to
		// it; the value key keeps West hidden.
		rerender(
			categoricalPlat({
				data: [
					{ state: 'B', zone: 'West' },
					{ state: 'A', zone: 'East' },
				],
			}),
		)

		expect(pressedByLabel(container)).toEqual({ West: 'false', East: 'true' })
	})

	it('dims everything outside the focused legend group', () => {
		const { container } = renderUI(categoricalPlat())

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(east as HTMLButtonElement)

		// The layer recedes as one group and the focused category redraws lit
		// above it: the chart marks' isolation pattern.
		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).toContain(MAP_RECEDE)

		const lit = bySlot(container, 'map-regions-lit')

		expect(lit?.querySelectorAll('path')).toHaveLength(1)

		expect(lit?.querySelector('path')?.getAttribute('class')).toContain('fill-blue-600')

		fireEvent.pointerLeave(east as HTMLButtonElement)

		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).not.toContain(MAP_RECEDE)

		// The layer is at full strength at once (CONVENTIONS §5.14), so no lit copy stays.
		expect(bySlot(container, 'map-regions-lit')).toBeNull()
	})

	describe('with recede={false}', () => {
		/** The classes of each recede wrapper: the region layer and each overlay group. */
		const recedeClasses = (container: HTMLElement) =>
			[bySlot(container, 'map-regions-recede'), ...allBySlot(container, 'map-points')].map(
				(group) => group?.getAttribute('class') ?? '',
			)

		const pointRegion = (container: HTMLElement) => {
			const region = present(bySlot(container, 'map-regions')?.querySelector('path'), 'region path')

			fireEvent.pointerEnter(region, { clientX: 40, clientY: 20 })
		}

		const platWithDots = (recede?: boolean) =>
			categoricalPlat({
				recede,
				children: (
					<MapPoints id="places" label="Places" points={[{ label: 'Depot', at: [8, 5] }]} />
				),
			})

		it('recedes nothing under a pointed region, and draws no lit copy', () => {
			const { container } = renderUI(platWithDots(false))

			pointRegion(container)

			// The pointer still reads the region.
			expect(bySlot(container, 'tooltip-content')).not.toBeNull()

			for (const classes of recedeClasses(container)) expect(classes).not.toContain(MAP_RECEDE)

			expect(bySlot(container, 'map-regions-lit')).toBeNull()
		})

		it('recedes nothing under a legend emphasis', () => {
			const { container } = renderUI(categoricalPlat({ recede: false }))

			const [east] = allBySlot(container, 'map-legend-item')

			fireEvent.pointerEnter(east as HTMLButtonElement)

			expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).not.toContain(
				MAP_RECEDE,
			)

			expect(bySlot(container, 'map-regions-lit')).toBeNull()
		})

		it('draws no lit copy for a controlled emphasis at mount', () => {
			const { container, rerender } = renderUI(
				categoricalPlat({ recede: false, emphasis: 'category:East' }),
			)

			expect(bySlot(container, 'map-regions-lit')).toBeNull()

			rerender(categoricalPlat({ recede: false, emphasis: 'category:West' }))

			expect(bySlot(container, 'map-regions-lit')).toBeNull()

			expect(bySlot(container, 'map-regions-emphasized')).toBeNull()
		})

		it('recedes the dots under a pointed region by default', () => {
			const { container } = renderUI(platWithDots())

			pointRegion(container)

			expect(recedeClasses(container).some((classes) => classes.includes(MAP_RECEDE))).toBe(true)
		})
	})

	it('emphasizes a legend entry on a visible keyboard focus only', () => {
		const { container } = renderUI(categoricalPlat())

		const [east] = allBySlot(container, 'map-legend-item') as HTMLButtonElement[]

		const recede = () => bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? ''

		// The test sets `:focus-visible` itself. jsdom matches it after any key
		// press in the document, and an earlier test in the worker can press one.
		let keyboard = false

		const matches = Element.prototype.matches

		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
			this: Element,
			selector: string,
		) {
			return selector === ':focus-visible'
				? keyboard && this === document.activeElement
				: matches.call(this, selector)
		})

		// A click focuses the entry without a ring, so it emphasizes nothing.
		act(() => east?.focus())

		expect(recede()).not.toContain(MAP_RECEDE)

		act(() => east?.blur())

		// A keyboard focus shows the ring, so it emphasizes the entry.
		keyboard = true

		act(() => east?.focus())

		expect(recede()).toContain(MAP_RECEDE)

		// The pointer leaves another entry, and the emphasis goes back to the focused one.
		const west = allBySlot(container, 'map-legend-item')[1] as HTMLButtonElement

		fireEvent.pointerEnter(west)

		fireEvent.pointerLeave(west)

		expect(recede()).toContain(MAP_RECEDE)

		// Escape drops the focus, and the emphasis with it.
		fireEvent.keyDown(east as HTMLButtonElement, { key: 'Escape' })

		expect(document.activeElement).not.toBe(east)

		expect(recede()).not.toContain(MAP_RECEDE)
	})

	it('names the legend toolbar', () => {
		const { container } = renderUI(categoricalPlat())

		expect(bySlot(container, 'map-legend')).toHaveAttribute('aria-label', 'Legend')
	})

	it('holds the emphasis off while a toggled-on category washes back in', async () => {
		const { container } = renderUI(categoricalPlat({ animate: true }))

		const lit = () => bySlot(container, 'map-regions-lit')

		const recede = () => bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? ''

		const [east] = allBySlot(container, 'map-legend-item')

		// The click that toggles an entry is also what puts the pointer on it, so
		// the emphasis is live across both halves of the round trip.
		fireEvent.pointerEnter(east as HTMLButtonElement)

		fireEvent.click(east as HTMLButtonElement)

		// Hiding drops the emphasis outright (a hidden item can't hold one) so
		// the wash out has always played in the open.
		expect(lit()).toBeNull()

		const wash = stubRunningTransitions('fill')

		fireEvent.click(east as HTMLButtonElement)

		// The color is restored and washing back in. The emphasis waits it out:
		// a lit copy mounted now would paint the category's landed color over the
		// very wash bringing it there, and the reader would never see it move.
		expect(allRegions(container)[0]?.getAttribute('class')).toContain('fill-blue-600')

		expect(bySlot(container, 'map-regions-lit')).toBeNull()

		expect(recede()).not.toContain(MAP_RECEDE)

		await wash.land()

		// The wash has landed, so the emphasis takes over: the map dims around a
		// category that has finished arriving.
		expect(lit()?.querySelectorAll('path')).toHaveLength(1)

		expect(recede()).toContain(MAP_RECEDE)
	})

	it('holds the emphasis from the commit that restores a controlled category', async () => {
		const onHiddenItemsChange = vi.fn()

		const plat = (hiddenItems: ReadonlySet<string>) =>
			categoricalPlat({ animate: true, hiddenItems, onHiddenItemsChange })

		const { container, rerender } = renderUI(plat(new Set(['category:East'])))

		const recede = () => bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? ''

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(east as HTMLButtonElement)

		// The parent holds the change back, as a transition of its own does. The
		// commit of the click starts no wash, so the hold must not end there.
		fireEvent.click(east as HTMLButtonElement)

		expect(onHiddenItemsChange).toHaveBeenCalledOnce()

		const wash = stubRunningTransitions('fill')

		rerender(plat(new Set()))

		expect(allRegions(container)[0]?.getAttribute('class')).toContain('fill-blue-600')

		expect(recede()).not.toContain(MAP_RECEDE)

		await wash.land()

		expect(recede()).toContain(MAP_RECEDE)
	})

	/** Toggles a category off and straight back on with the pointer held on its chip. */
	function roundTrip(container: HTMLElement) {
		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(east as HTMLButtonElement)

		fireEvent.click(east as HTMLButtonElement)

		fireEvent.click(east as HTMLButtonElement)
	}

	it('emphasizes a toggled-on category at once on a static map', () => {
		// `animate` is what arms the transition, so a static map paints the color
		// outright and the hold above would be dead time.
		const { container } = renderUI(categoricalPlat())

		roundTrip(container)

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path')).toHaveLength(1)
	})

	it('emphasizes a toggled-on category at once for a reduced-motion reader', () => {
		// `motion-reduce` drops the transition, so an animated plat has no wash to
		// protect either. The preference is read live, so a session that turns it on
		// mid-flight takes it on the next toggle.
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const { container } = renderUI(categoricalPlat({ animate: true }))

		roundTrip(container)

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path')).toHaveLength(1)
	})

	it('keeps the readout closed after Escape until the pointer reads another region', () => {
		const { container } = renderUI(categoricalPlat())

		const [alpha, beta] = allRegions(container)

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()

		// Escape closes the readout wherever the focus is (WCAG 1.4.13).
		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// Each move builds a new target. The readout stays closed while it names the same region.
		fireEvent.pointerMove(alpha as Element, { clientX: 44, clientY: 22 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerEnter(beta as Element, { clientX: 150, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()
	})

	it('isolates the pointed region, dimming every other region', () => {
		const { container } = renderUI(categoricalPlat())

		const [alpha] = allRegions(container)

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		// The layer recedes behind the pointed region's lit copy: identical
		// geometry, so the opaque copy covers its dimmed original exactly.
		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).toContain(MAP_RECEDE)

		const copy = bySlot(container, 'map-regions-lit')?.querySelector('path')

		expect(copy?.getAttribute('d')).toBe(alpha?.getAttribute('d'))

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path')).toHaveLength(1)

		fireEvent.pointerLeave(bySlot(container, 'map-regions') as Element)

		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).not.toContain(MAP_RECEDE)

		expect(bySlot(container, 'map-regions-lit')).toBeNull()
	})

	it('lets the pointed region win over a still-held legend emphasis', () => {
		const { container } = renderUI(categoricalPlat())

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(east as HTMLButtonElement)

		// East's region lights under the legend focus...
		expect(
			bySlot(container, 'map-regions-lit')?.querySelector('path')?.getAttribute('class'),
		).toContain('fill-blue-600')

		// ...and a categorical slot's outline takes the selection ink of the mode.
		const outline = bySlot(container, 'map-regions-emphasized')?.querySelector('path')

		expect(outline?.getAttribute('class')).toContain('stroke-zinc-900')

		expect(outline?.getAttribute('class')).toContain('dark:stroke-white')

		const [, beta] = allRegions(container)

		fireEvent.pointerEnter(beta as Element, { clientX: 150, clientY: 20 })

		// ...until pointed: the pointer's mark takes the emphasis, its copy
		// (carrying the static hover brightness) receding even the focused group.
		const copy = bySlot(container, 'map-regions-lit')?.querySelector('path')

		expect(copy?.getAttribute('class')).toContain('fill-orange-600')

		expect(copy?.getAttribute('class')).toContain('brightness-90')

		expect(copy?.getAttribute('class')).toContain('dark:brightness-110')

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path')).toHaveLength(1)

		// The hover brightness marks a pointed region, so it takes no legend outline.
		expect(bySlot(container, 'map-regions-emphasized')).toBeNull()
	})

	it('keeps the map lit while the pointer sits on a no-data or toggled-off region', () => {
		const { container } = renderUI(categoricalPlat())

		const lit = () =>
			!(bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? '').includes(
				MAP_RECEDE,
			) && bySlot(container, 'map-regions-lit') === null

		const [alpha, , gamma] = allRegions(container)

		// Gamma matches no row: the neutral fill takes no emphasis; isolating
		// nothing would read as a broken map.
		fireEvent.pointerEnter(gamma as Element, { clientX: 300, clientY: 20 })

		expect(lit()).toBe(true)

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.click(east as HTMLButtonElement)

		// Alpha's category is toggled off, so its region reads neutral and inert.
		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(lit()).toBe(true)
	})

	it('names an unmatched region under `nameRegions`, where it otherwise stays silent', () => {
		const { container } = renderUI(categoricalPlat({ nameRegions: true }))

		const [alpha, , gamma] = allRegions(container)

		// The matched region is unaffected: it still reads its category out.
		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('East')

		// The unmatched one now answers with the name the geography carries, which
		// is the whole readout a navigation map has.
		fireEvent.pointerEnter(gamma as Element, { clientX: 300, clientY: 20 })

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Gamma')

		// A name and nothing else: there is no category to draw a swatch for.
		expect(tooltip?.querySelector('[data-slot="swatch"]')).toBeNull()
	})

	it('names every region under `nameRegions` even with no data at all', () => {
		// The bit that earns the region layer its pointer tracking: without it a
		// map carrying the prop and no rows would answer nothing.
		const { container } = renderUI(
			<MapPlat aria-label="Zones" geography={FIXTURE_GEOJSON} width={400} nameRegions />,
		)

		fireEvent.pointerEnter(allRegions(container)[0] as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Alpha')
	})

	it('raises the Tooltip readout over a matched region and stays silent off data', () => {
		const { container } = renderUI(categoricalPlat())

		const [alpha, , gamma] = allRegions(container)

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip).toBeInTheDocument()

		expect(tooltip?.textContent).toContain('Alpha')

		expect(tooltip?.textContent).toContain('East')

		// The unmatched region reads nothing: off-the-marks silence.
		fireEvent.pointerEnter(gamma as Element, { clientX: 300, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		fireEvent.pointerLeave(bySlot(container, 'map-regions') as Element)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('answers no pointer until something on the map can read out', () => {
		// A backdrop map (geography, no rows, no overlays) takes the pointer
		// channel away from its regions entirely, the way it already goes without
		// a tab stop and without a table. Every one of those three reads the join
		// rather than the prop that asked.
		const { container, rerender } = renderUI(
			<MapPlat aria-label="Zones" geography={FIXTURE_GEOJSON} width={400} />,
		)

		const [backdrop] = allRegions(container)

		fireEvent.pointerEnter(backdrop as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// Rows landing after the mount re-arm it: the gate is a derivation of the
		// join, so the layer re-renders and the handlers arrive with the data.
		rerender(categoricalPlat())

		const [matched] = allRegions(container)

		fireEvent.pointerEnter(matched as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Alpha')
	})

	it('suppresses the tooltip for a toggled-off category and under tooltip={false}', () => {
		const { container } = renderUI(categoricalPlat())

		const [east] = allBySlot(container, 'map-legend-item')

		fireEvent.click(east as HTMLButtonElement)

		const [alpha] = allRegions(container)

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		const silent = renderUI(categoricalPlat({ tooltip: false }))

		const [first] = allRegions(silent.container)

		fireEvent.pointerEnter(first as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(silent.container, 'tooltip-content')).toBeNull()
	})

	it('ships every region × category in the visually-hidden table', () => {
		const { container } = renderUI(categoricalPlat())

		const table = bySlot(container, 'map-table')

		// The wrapper carries the hiding: `sr-only` sizing on the table itself
		// wouldn't collapse it (table width/height are minimums).
		expect(table?.parentElement).toHaveClass('sr-only')

		const rows = Array.from(table?.querySelectorAll('tbody tr') ?? []).map((row) =>
			Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent),
		)

		expect(rows).toEqual([
			['Alpha', 'East'],
			['Beta', 'West'],
			['Gamma', '—'],
		])

		// A data key is never a header: with no `colorName`, the header is the localized "Detail".
		expect(table?.querySelector('thead th')?.textContent).toBe('Detail')

		const named = renderUI(categoricalPlat({ colorName: 'Time zone' }))

		expect(bySlot(named.container, 'map-table')?.querySelector('thead th')?.textContent).toBe(
			'Time zone',
		)
	})

	it('gives a region with no name a row header that is not empty', () => {
		const { container } = renderUI(categoricalPlat({ regionLabel: () => '' }))

		const headers = Array.from(
			bySlot(container, 'map-table')?.querySelectorAll('tbody th') ?? [],
		).map((cell) => cell.textContent)

		expect(headers).toEqual(['—', '—', '—'])
	})

	// A user who moves from table to table knows which map a table is for.
	it('names the visually-hidden table by the name of the map', () => {
		const labelled = renderUI(categoricalPlat())

		expect(within(labelled.container).getByRole('table', { name: 'Zones' })).toHaveAttribute(
			'data-slot',
			'map-table',
		)

		labelled.unmount()

		const { container } = renderUI(
			<>
				<h2 id="map-name">Delivery zones</h2>
				{categoricalPlat({ 'aria-label': undefined, 'aria-labelledby': 'map-name' })}
			</>,
		)

		expect(within(container).getByRole('table', { name: 'Delivery zones' })).toHaveAttribute(
			'data-slot',
			'map-table',
		)
	})

	it('resolves region identity and names through the accessors', () => {
		const byName = [
			{ state: 'Alpha', zone: 'East' },
			{ state: 'Beta', zone: 'West' },
		]

		const { container } = renderUI(
			categoricalPlat({
				data: byName,
				regionId: (feature) => String(feature.properties?.name),
				regionLabel: (feature) => String(feature.id),
			}),
		)

		const [alpha] = allRegions(container)

		expect(alpha?.getAttribute('class')).toContain('fill-blue-600')

		const firstRow = bySlot(container, 'map-table')?.querySelector('tbody th')

		expect(firstRow?.textContent).toBe('A')
	})
})

describe('MapPlat root ref', () => {
	it('hands its root frame to a ref', () => {
		// A host that captures the whole map reads the frame, as the choropleth's
		// image export does. Before, the root ref was private, and a host wrapped
		// the map in an element sized like the frame.
		const ref = { current: null as HTMLDivElement | null }

		const { container } = renderUI(
			<MapPlat aria-label="Backdrop" geography={FIXTURE_GEOJSON} width={400} ref={ref} />,
		)

		expect(ref.current).toBe(container.querySelector('[data-slot="map"]'))
	})
})

describe('MapPlat choropleth mode', () => {
	const NUMERIC = [
		{ state: 'A', value: 0 },
		{ state: 'B', value: 50 },
		{ state: 'C', value: 100 },
	]

	// A three-stop scale, pale → deep; bins default to one per stop.
	const RANGE = ['#dbeafe', '#3b82f6', '#1e3a8a']

	const readFill = (el?: Element) => el?.getAttribute('fill')

	function choropleth(extra?: Partial<Parameters<typeof MapPlat<(typeof NUMERIC)[number]>>[0]>) {
		const props = {
			'aria-label': 'Density',
			geography: FIXTURE_GEOJSON,
			data: NUMERIC,
			regionKey: 'state',
			valueKey: 'value',
			colorRange: RANGE,
			colorName: 'Density',
			width: 400,
			...extra,
		} as Parameters<typeof MapPlat<(typeof NUMERIC)[number]>>[0]

		return <MapPlat {...props} />
	}

	it('states the region seam once on the layer, for every path to inherit', () => {
		const { container } = renderUI(choropleth())

		// Thousands of paths carry no width of their own, so a zoom can move the
		// seam with one attribute instead of re-rendering the atlas. The layer
		// states it even unzoomed, where the scale is 1: the constant governs both
		// views from the one expression, rather than an unzoomed map falling through
		// to the SVG's initial width and agreeing by coincidence.
		const region = firstRegion(container)

		expect(region?.getAttribute('stroke-width')).toBeNull()

		expect(region?.getAttribute('vector-effect')).toBeNull()

		// The width is stated against the layer's own frame, which a measured refit
		// carries onto the drawn one by a scale, so what the browser draws is this
		// width times that scale, and the rule is the product, not the figure. To
		// three places, because that is where `transformAttribute` rounds the scale
		// the width is read back against.
		const layer = bySlot(container, 'map-regions')

		expect(Number(layer?.getAttribute('stroke-width')) * layerScale(layer)).toBeCloseTo(
			REGION_STROKE_WIDTH,
			3,
		)
	})

	it('fills regions with the colorRange color for their bin, as a fill attribute', () => {
		const { container } = renderUI(choropleth())

		const [alpha, , gamma] = allRegions(container)

		// A=0 lands in the first (pale) bin, C=100 in the last (deep) one: distinct
		// inline fills (the exact color → bin mapping is unit-tested in map-value-scale).
		expect(readFill(alpha)).toBeTruthy()

		expect(readFill(gamma)).toBeTruthy()

		expect(readFill(alpha)).not.toBe(readFill(gamma))
	})

	it('leaves an unmatched region on the neutral no-data fill class', () => {
		const { container } = renderUI(
			choropleth({
				data: [
					{ state: 'A', value: 0 },
					{ state: 'C', value: 100 },
				],
			}),
		)

		const [, beta] = allRegions(container)

		expect(beta?.getAttribute('class')).toContain('fill-zinc-200')

		expect(readFill(beta)).toBeNull()
	})

	it('shows one legend entry per bin, largest first, labeled by value range', () => {
		const { container } = renderUI(choropleth())

		const items = allBySlot(container, 'map-legend-item')

		expect(items).toHaveLength(3)

		// Descending: the top of the extent (100) leads, the bottom (0) trails.
		expect(items[0]?.textContent).toContain('100')

		expect(items.at(-1)?.textContent).toContain('0')
	})

	it('heads the data table with the value name', () => {
		const { container } = renderUI(choropleth())

		const header = bySlot(container, 'map-table')?.querySelector('thead th')

		expect(header?.textContent).toBe('Density')
	})

	it('writes a fine value as a chart does, where no formatValue is given', () => {
		// Two fraction digits alone would write `0` and `0.01`. The map takes the readout format of
		// the charts, so a bare map and a `ChoroplethChart` read the same rows alike.
		const { container } = renderUI(
			choropleth({
				data: [
					{ state: 'A', value: 0.004 },
					{ state: 'B', value: 0.0072 },
				],
			}),
		)

		const cells = Array.from(
			bySlot(container, 'map-table')?.querySelectorAll('tbody td') ?? [],
		).map((cell) => cell.textContent)

		expect(cells).toEqual(['0.004', '0.0072', '—'])
	})

	it('defaults the legend to the right (aside layout)', () => {
		const { container } = renderUI(choropleth())

		// The numeric mode reads its legend beside the plot: the reserved side-panel
		// column, not the bottom row.
		const band = bySlot(container, 'map-legend-box')?.parentElement

		expect(band).toHaveClass('[--map-rail:12rem]')

		expect(band?.getAttribute('class')).toContain(
			'@lg:grid-cols-[[plot]_minmax(0,1fr)_var(--map-rail)]',
		)
	})

	it('paints a continuous scale bar under legend="range" instead of the switchboard', () => {
		const { container } = renderUI(choropleth({ legend: 'range' }))

		const bar = bySlot(container, 'map-range-legend')

		expect(bar).not.toBeNull()

		// The bar is in the same grid as a panel. It has the width of its labels,
		// so its column has no fixed width.
		expect(bySlot(container, 'map-plot')?.parentElement).toHaveClass(
			'@lg:grid',
			'[--map-rail:auto]',
		)

		// The gradient bar paints the colorRange stops.
		expect(bySlot(container, 'map-range-track')?.getAttribute('style')).toContain('--range-ramp')

		// No discrete switchboard items in range mode.
		expect(allBySlot(container, 'map-legend-item')).toHaveLength(0)

		// The extent endpoints label the bar.
		expect(bar?.textContent).toContain('0')

		expect(bar?.textContent).toContain('100')
	})

	it('reads one number for a class on a flat domain, as the binned legend does', () => {
		const { container } = renderUI(
			choropleth({ legend: 'range', data: NUMERIC.map((row) => ({ ...row, value: 5 })) }),
		)

		expect(getSlot(container, 'map-range-track')).toHaveAttribute('aria-valuetext', '5')
	})

	it('emphasizes the pointed bin on range-legend hover, dimming the rest', () => {
		const { container } = renderUI(choropleth({ legend: 'range' }))

		const track = bySlot(container, 'map-range-track')

		expect(track).not.toBeNull()

		// The layer recedes as one group; the snapped bin's regions redraw lit.
		const receded = () =>
			(bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? '').includes(MAP_RECEDE)

		// Nothing dims until the bar is pointed.
		expect(receded()).toBe(false)

		fireEvent.pointerMove(track as Element, { clientY: 10 })

		// Regions outside the snapped bin recede: the switchboard's hover filter.
		expect(receded()).toBe(true)

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path').length).toBeGreaterThan(0)

		fireEvent.pointerLeave(track as Element)

		expect(receded()).toBe(false)

		expect(bySlot(container, 'map-regions-lit')).toBeNull()
	})

	it('keeps the hover arrow on the bar for a value outside a narrower colorDomain', () => {
		const { container } = renderUI(choropleth({ legend: 'range', colorDomain: [25, 75] }))

		const arrowTop = () => {
			const style =
				container
					.querySelector('[data-slot="map-range-arrow"][data-orientation="vertical"]')
					?.getAttribute('style') ?? ''

			return Number(style.match(/top:\s*(-?[\d.]+)%/)?.[1] ?? Number.NaN)
		}

		const [alpha, , gamma] = allRegions(container)

		// A = 0 sits below the domain floor, and C = 100 above its ceiling. Each pins
		// to its end of the bar, not past it.
		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(arrowTop()).toBe(100)

		fireEvent.pointerEnter(gamma as Element, { clientX: 300, clientY: 20 })

		expect(arrowTop()).toBe(0)
	})

	it('marks the hovered region at its exact value on the range bar, not its bin center', () => {
		const { container } = renderUI(choropleth({ legend: 'range' }))

		const arrowTop = () => {
			const style =
				container
					.querySelector('[data-slot="map-range-arrow"][data-orientation="vertical"]')
					?.getAttribute('style') ?? ''

			return Number(style.match(/top:\s*([\d.]+)%/)?.[1] ?? Number.NaN)
		}

		const [alpha, beta, gamma] = allRegions(container)

		// A = 0, the domain floor: the arrow reads the value itself, flush to the
		// bottom (100% from the top), not seated at the lowest bin's band center.
		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(arrowTop()).toBe(100)

		// B = 50 sits mid-bar; C = 100 tops it.
		fireEvent.pointerEnter(beta as Element, { clientX: 150, clientY: 20 })

		expect(arrowTop()).toBe(50)

		fireEvent.pointerEnter(gamma as Element, { clientX: 300, clientY: 20 })

		expect(arrowTop()).toBe(0)
	})

	it('stands the range bar vertical on the right by default', () => {
		const { container } = renderUI(choropleth({ legend: 'range', width: 600 }))

		const track = bySlot(container, 'map-range-track')

		expect(track?.getAttribute('aria-orientation')).toBe('vertical')

		// Low at the bottom, high at the top: from the map frame's `@lg`, where the
		// frame puts the bar beside the map, the gradient runs upward.
		expect(track?.getAttribute('class')).toContain(
			'@lg:bg-[linear-gradient(to_top,var(--range-ramp))]',
		)
	})

	it('lays the range bar horizontal under the { type, placement } object form', () => {
		const { container } = renderUI(choropleth({ legend: { placement: 'bottom' } }))

		const track = bySlot(container, 'map-range-track')

		expect(track?.getAttribute('aria-orientation')).toBe('horizontal')

		// Low at the left, high at the right: the gradient runs rightward at every width.
		expect(track?.getAttribute('class')).toContain(
			'bg-[linear-gradient(to_right,var(--range-ramp))]',
		)

		expect(track?.getAttribute('class')).not.toContain('to_top')
	})

	it('lays a side range bar flat under the map below the frame @lg', () => {
		// Under 32rem the frame stacks the bar under the map, so it lies flat, as
		// it announces. The placement stays a side placement: CSS draws the change.
		for (const width of [300, 450]) {
			const { container } = renderUI(choropleth({ legend: 'range', width }))

			const track = bySlot(container, 'map-range-track')

			expect(track?.getAttribute('aria-orientation')).toBe('horizontal')

			expect(track?.getAttribute('class')).toContain('@lg:w-5')
		}
	})

	it('sheds the range bar at the spark size', () => {
		const { container } = renderUI(choropleth({ legend: 'range', width: 120 }))

		expect(bySlot(container, 'map-range-legend')).toBeNull()
	})
})

describe('MapPlat legend orientation', () => {
	it('roves vertically for a side panel and horizontally under the map', () => {
		const aside = renderUI(categoricalPlat({ legend: 'left', width: 600 }))

		expect(bySlot(aside.container, 'map-legend')?.getAttribute('aria-orientation')).toBe('vertical')

		const below = renderUI(categoricalPlat({ legend: 'bottom' }))

		expect(bySlot(below.container, 'map-legend')?.getAttribute('aria-orientation')).toBe(
			'horizontal',
		)
	})
})

describe('MapPlat region click', () => {
	it('reports the clicked region by identity and feature index, matched or not', () => {
		const onRegionClick = vi.fn()

		const { container } = renderUI(categoricalPlat({ onRegionClick }))

		const [, beta, gamma] = allRegions(container)

		fireEvent.click(beta as Element)

		expect(onRegionClick).toHaveBeenLastCalledWith('B', 1, CLICK)

		// Gamma matches no row: an unmatched region is still a target, so selection
		// can reach a state with nothing to show rather than reading as inert.
		fireEvent.click(gamma as Element)

		expect(onRegionClick).toHaveBeenLastCalledWith('C', 2, CLICK)

		expect(onRegionClick).toHaveBeenCalledTimes(2)
	})

	it('reports identity through a regionId accessor, so a click keys the caller data', () => {
		const onRegionClick = vi.fn()

		// The id a TopoJSON consumer would otherwise re-decode the topology to
		// recover: here the feature's name rather than its id.
		const { container } = renderUI(
			categoricalPlat({
				geography: FIXTURE_TOPOLOGY,
				regionId: (feature) => String(feature.properties?.name),
				onRegionClick,
			}),
		)

		fireEvent.click(allRegions(container)[0] as Element)

		expect(onRegionClick).toHaveBeenCalledWith('Alpha', 0, CLICK)
	})

	it('ignores a click that lands on the layer but outside every region', () => {
		const onRegionClick = vi.fn()

		const { container } = renderUI(categoricalPlat({ onRegionClick }))

		// The gap between regions carries no `data-region-index` anchor. A miss must
		// report nothing: never coerce the absent attribute to region 0.
		fireEvent.click(bySlot(container, 'map-regions') as Element)

		expect(onRegionClick).not.toHaveBeenCalled()
	})

	it('takes the pointer cursor and hovers every region only when clickable', () => {
		const plain = renderUI(categoricalPlat())

		expect(bySlot(plain.container, 'map-regions')?.getAttribute('class')).not.toContain(
			'cursor-pointer',
		)

		// Gamma is unmatched, so on a non-clickable layer it carries no hover emphasis.
		expect(allRegions(plain.container)[2]?.getAttribute('class')).not.toContain('hover:')

		const clickable = renderUI(categoricalPlat({ onRegionClick: () => {} }))

		expect(bySlot(clickable.container, 'map-regions')?.getAttribute('class')).toContain(
			'cursor-pointer',
		)

		const gamma = allRegions(clickable.container)[2]?.getAttribute('class')

		expect(gamma).toContain('hover:brightness-90')

		expect(gamma).toContain('dark:hover:brightness-110')
	})

	it('gives a disabled region no click, no pointer cursor, and no click hover', () => {
		const onRegionClick = vi.fn()

		const { container } = renderUI(
			categoricalPlat({ onRegionClick, isRegionDisabled: (id) => id !== 'B' }),
		)

		const [alpha, beta, gamma] = allRegions(container)

		fireEvent.click(alpha as Element)

		fireEvent.click(beta as Element)

		fireEvent.click(gamma as Element)

		expect(onRegionClick).toHaveBeenCalledTimes(1)

		expect(onRegionClick).toHaveBeenCalledWith('B', 1, CLICK)

		expect(beta?.getAttribute('class')).not.toContain('cursor-default')

		// Gamma matches no row, so a disabled Gamma has no hover at all.
		expect(gamma?.getAttribute('class')).toContain('cursor-default')

		expect(gamma?.getAttribute('class')).not.toContain('hover:')

		// Alpha matches a row, so its readout keeps the hover.
		expect(alpha?.getAttribute('class')).toContain('cursor-default')

		expect(alpha?.getAttribute('class')).toContain('hover:brightness-90')
	})

	it('reports the right-clicked region, and nothing when the right-click misses one', () => {
		const onRegionContextMenu = vi.fn()

		const { container } = renderUI(categoricalPlat({ onRegionContextMenu }))

		fireEvent.contextMenu(allRegions(container)[1] as Element)

		expect(onRegionContextMenu).toHaveBeenLastCalledWith('B', 1)

		// The gap between regions carries no `data-region-index` anchor: a wrapping
		// menu still opens, but over no region in particular.
		fireEvent.contextMenu(bySlot(container, 'map-regions') as Element)

		expect(onRegionContextMenu).toHaveBeenCalledTimes(1)
	})

	it('takes no pointer affordance for a right-click alone', () => {
		// A right-click is not advertised by a cursor; only `onRegionClick` earns
		// one, so a map that merely names its right-clicked region reads as inert.
		const { container } = renderUI(categoricalPlat({ onRegionContextMenu: () => {} }))

		expect(bySlot(container, 'map-regions')?.getAttribute('class')).not.toContain('cursor-pointer')
	})

	it('leaves the plot a role="img" leaf, because the click is a pointer enhancement', () => {
		const { container } = renderUI(categoricalPlat({ onRegionClick: () => {} }))

		// The keyboard and assistive path is a control the consumer supplies beside
		// the map; the paths stay presentational, so nothing focusable hides in the
		// sr-only readout.
		expect(bySlot(container, 'map-plot')).toHaveRole('img')

		expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

		expect(container.querySelector('[data-region-index][tabindex]')).toBeNull()
	})
})

describe('MapPlat selected region', () => {
	it('rings the selected region by the identity a click reports', () => {
		const { container, rerender } = renderUI(categoricalPlat({ selectedRegions: ['B'] }))

		const ring = bySlot(container, 'map-region-selected')

		// The ring traces the selected region's own geometry, so the two can never
		// name different regions.
		expect(ring?.getAttribute('d')).toBe(allRegions(container)[1]?.getAttribute('d'))

		// It marks the region rather than repainting it: the fill reads through, so
		// a selected region still shows its category color.
		expect(ring).toHaveAttribute('fill', 'none')

		rerender(categoricalPlat({ selectedRegions: ['C'] }))

		expect(bySlot(container, 'map-region-selected')?.getAttribute('d')).toBe(
			allRegions(container)[2]?.getAttribute('d'),
		)
	})

	it('rings every selected region in one path, whatever order the ids come in', () => {
		const { container } = renderUI(categoricalPlat({ selectedRegions: ['C', 'A', 'Z', 'A'] }))

		const rings = allBySlot(container, 'map-region-selected')

		// One element for the whole set, so a large selection adds one path, not
		// one path for each region. An id that names no region adds nothing, and a
		// repeated id rings its region one time.
		expect(rings).toHaveLength(1)

		const regions = allRegions(container)

		expect(rings[0]?.getAttribute('d')).toBe(
			`${regions[0]?.getAttribute('d')}${regions[2]?.getAttribute('d')}`,
		)
	})

	it('reads each selected region as selected in the visually-hidden table', () => {
		const { container } = renderUI(categoricalPlat({ selectedRegions: ['A', 'C'] }))

		expect(tableRows(container)).toEqual(['Alpha, selected', 'Beta', 'Gamma, selected'])
	})

	it('rings the region a regionId accessor names, not the atlas id', () => {
		const { container } = renderUI(
			categoricalPlat({
				geography: FIXTURE_TOPOLOGY,
				regionId: (feature) => String(feature.properties?.name),
				selectedRegions: ['Alpha'],
			}),
		)

		expect(bySlot(container, 'map-region-selected')?.getAttribute('d')).toBe(
			allRegions(container)[0]?.getAttribute('d'),
		)
	})

	it('rings nothing unset, cleared, or named by an id no region carries', () => {
		const { container, rerender } = renderUI(categoricalPlat())

		expect(bySlot(container, 'map-region-selected')).toBeNull()

		// A stale id (a pick outliving the geography it was made against) must
		// ring nothing rather than falling to region 0, the miss `indexOf` reports
		// as -1.
		rerender(categoricalPlat({ selectedRegions: ['Z'] }))

		expect(bySlot(container, 'map-region-selected')).toBeNull()

		rerender(categoricalPlat({ selectedRegions: ['A'] }))

		expect(bySlot(container, 'map-region-selected')).toBeInTheDocument()

		rerender(categoricalPlat({ selectedRegions: [] }))

		expect(bySlot(container, 'map-region-selected')).toBeNull()
	})

	it('stands the ring above the layer, outside the recede and off the hit path', () => {
		const { container } = renderUI(categoricalPlat({ selectedRegions: ['B'] }))

		const ring = bySlot(container, 'map-region-selected')

		// Outside the recede group, so a pointed mark elsewhere dims the region
		// under the ring but never the ring: a standing pick outlasts a passing
		// hover.
		expect(bySlot(container, 'map-regions-recede')?.contains(ring)).toBe(false)

		expect(ring).toHaveClass('pointer-events-none')

		// No region anchor on the copy: the base path stays the sole hit target, so
		// the hover resolve never reads the same region twice.
		expect(ring).not.toHaveAttribute('data-region-index')

		expect(allRegions(container)).toHaveLength(3)
	})

	it('takes no pointer affordance from a selection alone', () => {
		// A map showing a pick made elsewhere (a Select, a route parameter) is a
		// readout, not a picker: without `onRegionClick` there is no click to
		// promise.
		const { container } = renderUI(categoricalPlat({ selectedRegions: ['B'] }))

		expect(bySlot(container, 'map-regions')?.getAttribute('class')).not.toContain('cursor-pointer')
	})

	it('reads the selected region as selected in the visually-hidden table', () => {
		const { container, rerender } = renderUI(categoricalPlat({ selectedRegions: ['B'] }))

		// Value parity for the pick: assistive tech reads the selection off the
		// table, never off the ring alone.
		expect(tableRows(container)).toEqual(['Alpha', 'Beta, selected', 'Gamma'])

		rerender(categoricalPlat({ selectedRegions: [] }))

		expect(tableRows(container)).toEqual(['Alpha', 'Beta', 'Gamma'])
	})

	it('reads the selected region as selected on a picker with no rows', () => {
		// No data, so no readout of its own: the selection alone mounts the table,
		// or the pick would be in the ring and nowhere a screen reader can find it.
		const { container } = renderUI(
			<MapPlat
				aria-label="Pick a region"
				geography={FIXTURE_GEOJSON}
				width={400}
				onRegionClick={vi.fn()}
				selectedRegions={['B']}
			/>,
		)

		expect(tableRows(container)).toEqual(['Alpha', 'Beta, selected', 'Gamma'])
	})

	it('names a selected region on a map with no rows and no handler', () => {
		// A map that shows a selection from elsewhere, such as a dashboard
		// cross-filter or a chat citation, has no reader that asks for names. The
		// row of the pick must still name the region.
		const { container } = renderUI(
			<MapPlat
				aria-label="Cited regions"
				geography={FIXTURE_GEOJSON}
				width={400}
				selectedRegions={['B']}
			/>,
		)

		expect(tableRows(container)).toEqual(['Alpha', 'Beta, selected', 'Gamma'])
	})
})

describe('MapPlat controlled emphasis', () => {
	it('dims every group outside a controlled emphasis, with no legend of its own', () => {
		// One legend outside several plats drives them all through this prop, so the
		// emphasis has to land without the plat's own legend being involved.
		const { container } = renderUI(categoricalPlat({ legend: false, emphasis: 'category:East' }))

		expect(bySlot(container, 'map-legend')).toBeNull()

		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).toContain(MAP_RECEDE)

		// Alpha is the East region: its lit copy holds at full strength above the
		// receded layer.
		const lit = bySlot(container, 'map-regions-lit')

		expect(lit?.querySelectorAll('path')).toHaveLength(1)

		expect(lit?.querySelector('path')?.getAttribute('d')).toBe(
			allRegions(container)[0]?.getAttribute('d'),
		)
	})

	it('treats a controlled null as "no emphasis", not as uncontrolled', () => {
		const { container } = renderUI(categoricalPlat({ legend: false, emphasis: null }))

		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).not.toContain(MAP_RECEDE)

		expect(bySlot(container, 'map-regions-lit')).toBeNull()
	})

	it('ignores an emphasis naming a group this plat has no marks for', () => {
		// Sharing one legend across plats means an id can arrive that this plat's data
		// never produced; dimming the whole map against nothing would read as broken.
		const { container } = renderUI(categoricalPlat({ legend: false, emphasis: 'category:Nowhere' }))

		expect(bySlot(container, 'map-regions-recede')?.getAttribute('class')).not.toContain(MAP_RECEDE)
	})
})

describe('MapPlat legend reporting', () => {
	const entries = (container: HTMLElement) =>
		allBySlot(container, 'map-legend-item') as HTMLButtonElement[]

	const readLabel = (el: Element) =>
		bySlot(el as HTMLElement, 'map-legend-label')?.textContent ?? ''

	it('reports the ids a legend switch turns off, and the set it restores', () => {
		const onHiddenItemsChange = vi.fn()

		const { container } = renderUI(categoricalPlat({ onHiddenItemsChange }))

		// Every entry shows on mount; the empty set is the rest state.
		expect(onHiddenItemsChange).not.toHaveBeenCalled()

		const [first] = entries(container)

		fireEvent.click(first as HTMLButtonElement)

		expect(onHiddenItemsChange).toHaveBeenCalledExactlyOnceWith(new Set(['category:East']))

		fireEvent.click(first as HTMLButtonElement)

		expect(onHiddenItemsChange).toHaveBeenLastCalledWith(new Set())
	})

	it('carries every id switched off, not only the last', () => {
		const onHiddenItemsChange = vi.fn()

		const { container } = renderUI(categoricalPlat({ onHiddenItemsChange }))

		const [first, second] = entries(container)

		fireEvent.click(first as HTMLButtonElement)

		fireEvent.click(second as HTMLButtonElement)

		const hidden = onHiddenItemsChange.mock.calls.at(-1)?.[0] as ReadonlySet<string>

		expect(hidden.size).toBe(2)
	})

	it('hides the groups of a controlled set, and holds them until the owner changes it', () => {
		const onHiddenItemsChange = vi.fn()

		const pressedByLabel = (root: HTMLElement) =>
			Object.fromEntries(
				entries(root).map((el) => [readLabel(el), el.getAttribute('aria-pressed')]),
			)

		const { container, rerender } = renderUI(
			categoricalPlat({ hiddenItems: new Set(['category:West']), onHiddenItemsChange }),
		)

		expect(pressedByLabel(container)).toEqual({ East: 'true', West: 'false' })

		const [east] = entries(container)

		fireEvent.click(east as HTMLButtonElement)

		expect(onHiddenItemsChange).toHaveBeenLastCalledWith(
			new Set(['category:West', 'category:East']),
		)

		expect(pressedByLabel(container)).toEqual({ East: 'true', West: 'false' })

		rerender(categoricalPlat({ hiddenItems: new Set(), onHiddenItemsChange }))

		expect(pressedByLabel(container)).toEqual({ East: 'true', West: 'true' })
	})

	it('starts from defaultHiddenItems and then owns the set', () => {
		const { container } = renderUI(
			categoricalPlat({ defaultHiddenItems: new Set(['category:East']) }),
		)

		const [east] = entries(container)

		expect(east).toBeUnpressed()

		fireEvent.click(east as HTMLButtonElement)

		expect(east).toBePressed()
	})

	it('hides the same groups on a second plat that takes the reported set', () => {
		const onHiddenItemsChange = vi.fn()

		const source = renderUI(categoricalPlat({ onHiddenItemsChange }))

		const [, west] = entries(source.container)

		fireEvent.click(west as HTMLButtonElement)

		const reported = onHiddenItemsChange.mock.calls.at(-1)?.[0] as ReadonlySet<string>

		const mirror = renderUI(categoricalPlat({ hiddenItems: reported }))

		expect(entries(mirror.container).map((el) => el.getAttribute('aria-pressed'))).toEqual(
			entries(source.container).map((el) => el.getAttribute('aria-pressed')),
		)
	})

	it('reports the id the legend emphasizes, and null when it clears', () => {
		const onEmphasisChange = vi.fn()

		const { container } = renderUI(categoricalPlat({ onEmphasisChange }))

		expect(onEmphasisChange).not.toHaveBeenCalled()

		const [first] = entries(container)

		fireEvent.pointerEnter(first as HTMLButtonElement)

		expect(onEmphasisChange).toHaveBeenCalledExactlyOnceWith('category:East')

		fireEvent.pointerLeave(first as HTMLButtonElement)

		expect(onEmphasisChange).toHaveBeenLastCalledWith(null)
	})

	// The triad's whole point: a controlled `emphasis` used to take the plat's own
	// legend out of the decision with no way to hear what it wanted.
	it('reports the legend intent even while emphasis is controlled', () => {
		const onEmphasisChange = vi.fn()

		const { container } = renderUI(categoricalPlat({ emphasis: null, onEmphasisChange }))

		const [first] = entries(container)

		fireEvent.pointerEnter(first as HTMLButtonElement)

		expect(onEmphasisChange).toHaveBeenCalledExactlyOnceWith('category:East')
	})

	// A hidden item cannot hold the emphasis, so switching one off while it is
	// emphasized clears the emphasis too.
	it('clears the emphasis when the emphasized entry is switched off', () => {
		const onEmphasisChange = vi.fn()

		const { container } = renderUI(categoricalPlat({ onEmphasisChange }))

		const [first] = entries(container)

		expect(readLabel(first as HTMLButtonElement)).not.toBe('')

		fireEvent.pointerEnter(first as HTMLButtonElement)

		onEmphasisChange.mockClear()

		fireEvent.click(first as HTMLButtonElement)

		expect(onEmphasisChange).toHaveBeenLastCalledWith(null)
	})
})
