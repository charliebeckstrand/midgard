import { geoMercator } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { MapPlat } from '../../../modules/map'
import { firstRegion, getSlot, present, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL, LAYOUT_UNIT } from '../../helpers/geometry/tolerance'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../../helpers/map-geography'
import { plotViewBox } from '../helpers/plot-view-box'

/**
 * A passed d3 projection instance belongs to the consumer, so the plat keeps its
 * canonical fit and carries the canonical paths onto each box by the region
 * group's transform. A resize must move that transform with the viewBox, rather
 * than freeze the geometry at the first fit while the viewBox moves on. That is
 * the regression these lock.
 *
 * It rides the real browser because the subject is a measurement. Under jsdom
 * the same cases stubbed `ResizeObserver`, wrote `clientWidth` onto the plot by
 * hand, and fired the observer themselves, so they asserted that the viewBox
 * echoed a number the test had just invented. Here the box is a real box: the
 * frame below is resized, the engine's own observer reports it, and the
 * assertions read the size the plot actually took.
 */

/** The first region's path `d`, or `null` before any region is drawn. */
function firstRegionPath(container: HTMLElement): string | null {
	return firstRegion(container)?.getAttribute('d') ?? null
}

/** The region group's transform, or `null` where the group carries none. */
function regionTransform(container: HTMLElement): string | null {
	return getSlot(container, 'map-regions').getAttribute('transform')
}

describe('MapPlat resize with a passed projection instance (real browser)', () => {
	it('carries the region geometry onto every resize, not just the first', async () => {
		const { container } = renderUI(
			<div style={{ width: 300 }}>
				<MapPlat
					aria-label="Zones"
					geography={FIXTURE_GEOJSON}
					data={FIXTURE_ROWS}
					regionKey="state"
					categoryKey="zone"
					projection={geoMercator()}
				/>
			</div>,
		)

		const frame = present(container.firstElementChild as HTMLElement | null, 'the sizing frame')

		const plot = getSlot(container, 'map-plot')

		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBeGreaterThan(0))

		const atFirst = firstRegionPath(container)

		expect(atFirst).toBeTruthy()

		// The viewBox follows the box the plot was actually given, not a figure the
		// test supplied, which is the half jsdom could not assert.
		expect(plotViewBox(container, 'map-plot').width).toBeNear(plot.clientWidth, HALF_PIXEL)

		const firstWidth = plotViewBox(container, 'map-plot').width

		const firstTransform = regionTransform(container)

		expect(firstTransform).toBeTruthy()

		frame.style.width = '600px'

		await waitFor(() =>
			expect(plotViewBox(container, 'map-plot').width).toBeGreaterThan(firstWidth),
		)

		expect(plotViewBox(container, 'map-plot').width).toBeNear(plot.clientWidth, HALF_PIXEL)

		// The paths stay the canonical ones, and the group transform moves them onto
		// the new box, as it does for a named projection.
		expect(firstRegionPath(container)).toBe(atFirst)

		expect(regionTransform(container)).not.toBe(firstTransform)
	})
})

describe('MapPlat free-form fill sizing, aspectRatio={false} (real browser)', () => {
	it('fills its container height instead of collapsing to a reserved zero', async () => {
		const { container } = renderUI(
			<div style={{ width: 480, height: 300 }}>
				<MapPlat aria-label="Fill" geography={FIXTURE_GEOJSON} aspectRatio={false} />
			</div>,
		)

		const plot = getSlot(container, 'map-plot')

		await waitFor(() => expect(plotViewBox(container, 'map-plot').height).toBeGreaterThan(0))

		// The frame takes the container's height and the plot grows into it, rather
		// than reserving a height from its own width and feeding back the zero that
		// reserve measures. jsdom read this off `flex-1` / `min-h-0` / `size-full`
		// class strings, which are present whether or not the box resolves.
		const box = plot.getBoundingClientRect()

		expect(box.height).toBeGreaterThan(200)

		expect(plotViewBox(container, 'map-plot').width).toBeNear(plot.clientWidth, HALF_PIXEL)

		expect(plotViewBox(container, 'map-plot').height).toBeNear(plot.clientHeight, HALF_PIXEL)
	})
})

describe('MapPlat free-form fill sizing in a grid cell (real browser)', () => {
	it('returns to the height of its cell after the width shrinks and grows again', async () => {
		// A `1fr` grid row keeps the automatic minimum of its item, so the row is as
		// tall as the content of its cell. `Reveal` is such a grid. An SVG in
		// flow gave the cell a height from its `viewBox` ratio: a narrow frame made
		// the plot square, and a wide frame then kept the square height and made the
		// plot taller than its cell.
		const { container } = renderUI(
			<div style={{ display: 'grid', gridTemplate: '1fr / 1fr', width: 600, height: 300 }}>
				<MapPlat
					aria-label="Fill"
					geography={FIXTURE_GEOJSON}
					aspectRatio={false}
					className="size-full"
				/>
			</div>,
		)

		const frame = present(container.firstElementChild as HTMLElement | null, 'the sizing frame')

		const plot = getSlot(container, 'map-plot')

		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBeNear(600, HALF_PIXEL))

		expect(plot.clientHeight).toBe(300)

		frame.style.width = '200px'

		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBeNear(200, HALF_PIXEL))

		frame.style.width = '600px'

		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBeNear(600, HALF_PIXEL))

		expect(plot.clientHeight).toBe(300)

		expect(plotViewBox(container, 'map-plot').height).toBeNear(300, HALF_PIXEL)
	})
})

describe('MapPlat free-form fill sizing in a box of auto height (real browser)', () => {
	it('takes the ratio of the geography and not a height of 0', async () => {
		// A dashboard tile with `fitContent` gives its content an auto height on a
		// narrow board. A plot of `flex-1` then had no basis and drew 0 px high.
		const { container } = renderUI(
			<div style={{ width: 480 }}>
				<MapPlat aria-label="Fill" geography={FIXTURE_GEOJSON} aspectRatio={false} />
			</div>,
		)

		const plot = getSlot(container, 'map-plot')

		await waitFor(() => expect(plotViewBox(container, 'map-plot').height).toBeGreaterThan(0))

		const ratio = Number.parseFloat(plot.style.aspectRatio)

		expect(ratio).toBeGreaterThan(0)

		const { height } = plot.getBoundingClientRect()

		expect(height).toBeNear(480 / ratio, HALF_PIXEL)

		// The view takes the box in whole px, rounded down.
		expect(plotViewBox(container, 'map-plot').height).toBe(Math.floor(height))
	})

	it('keeps a legend of two rows in a box that is shorter than the ratio of the plot', async () => {
		// The plot shrinks to fit the box. The legend row does not shrink with it,
		// so the legend stays inside the frame. Long names wrap the legend to two
		// rows, so the legend is taller than the `min-h-8` of its row.
		const rows = [
			{ state: 'A', zone: 'The eastern zone of the fixture' },
			{ state: 'B', zone: 'The western zone of the fixture' },
		]

		const { container } = renderUI(
			<div style={{ width: 240, height: 120 }}>
				<MapPlat
					aria-label="Fill"
					geography={FIXTURE_GEOJSON}
					data={rows}
					regionKey="state"
					categoryKey="zone"
					aspectRatio={false}
				/>
			</div>,
		)

		const frame = present(container.firstElementChild as HTMLElement | null, 'the sizing frame')

		const items = () => getSlot(container, 'map-legend').querySelectorAll('button')

		await waitFor(() => expect(items().length).toBe(2))

		const [first, second] = [...items()]

		// The two entries are on two rows.
		expect(present(second, 'the second entry').offsetTop).toBeGreaterThan(
			present(first, 'the first entry').offsetTop,
		)

		const plot = getSlot(container, 'map-plot')

		expect(plot.getBoundingClientRect().height).toBeLessThan(
			240 / Number.parseFloat(plot.style.aspectRatio),
		)

		expect(getSlot(container, 'map-legend').getBoundingClientRect().bottom).toBeLessThanOrEqual(
			frame.getBoundingClientRect().bottom + HALF_PIXEL,
		)
	})
})

describe('MapPlat edge of the plot SVG (real browser)', () => {
	// WebKit can repaint a box that clips only to its size rounded down to whole
	// px. An SVG that paints past that size leaves a line of old colors in a pan.
	it.each([
		['the ratio of the geography', { width: 392.6 }, undefined, 'ltr'],
		['a right-to-left page', { width: 392.6 }, undefined, 'rtl'],
		['a filled box', { width: 392.6, height: 245.3 }, false, 'ltr'],
	] as const)('is on whole px inside the box, for %s', async (_, style, aspectRatio, dir) => {
		const { container } = renderUI(
			<div dir={dir} style={style}>
				<MapPlat aria-label="Zones" geography={FIXTURE_GEOJSON} aspectRatio={aspectRatio} zoom />
			</div>,
		)

		const plot = getSlot(container, 'map-plot')

		const svg = present(plot.querySelector('svg'), 'the plot svg')

		// The canonical frame is 1000 units wide until the measurement.
		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBeLessThan(1000))

		const box = plot.getBoundingClientRect()

		const drawn = svg.getBoundingClientRect()

		expect(Number.isInteger(box.width) && Number.isInteger(box.height)).toBe(false)

		expect(drawn.width).toBeNear(Math.floor(box.width), LAYOUT_UNIT)

		expect(drawn.height).toBeNear(Math.floor(box.height), LAYOUT_UNIT)

		expect(drawn.left).toBeNear(box.left, LAYOUT_UNIT)

		expect(drawn.top).toBeNear(box.top, LAYOUT_UNIT)

		// One frame unit is one px, so the SVG does not scale the geography.
		const view = plotViewBox(container, 'map-plot')

		expect(view.width).toBe(Math.floor(box.width))

		expect(view.height).toBe(Math.floor(box.height))
	})

	it('keeps the last px of a height that the ratio leaves a part under a whole px', async () => {
		// 390 / (975 / 610) is 243.99999999999997, and the box is 244 px high.
		const { container } = renderUI(
			<div style={{ width: 390 }}>
				<MapPlat aria-label="Zones" geography={FIXTURE_GEOJSON} aspectRatio={975 / 610} />
			</div>,
		)

		await waitFor(() => expect(plotViewBox(container, 'map-plot').width).toBe(390))

		const svg = present(getSlot(container, 'map-plot').querySelector('svg'), 'the plot svg')

		expect(plotViewBox(container, 'map-plot').height).toBe(244)

		expect(svg.getBoundingClientRect().height).toBeNear(244, LAYOUT_UNIT)
	})
})
