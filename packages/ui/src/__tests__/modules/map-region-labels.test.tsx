import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MapFeature, MapFeatureCollection } from '../../modules/map'
import { MapMarker, MapPlat } from '../../modules/map'
import { k } from '../../recipes/kata/map'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI } from '../helpers'
import { categoricalPlat } from '../helpers/map-plat'

const regionCode = (feature: MapFeature) => String(feature.id)

/** The texts on the map, in the order of the regions. */
function drawnTexts(container: HTMLElement) {
	return Array.from(
		container.querySelectorAll('[data-slot="map-region-labels"] text'),
		(text) => text.textContent,
	)
}

function square(id: string, x: number, y: number, side: number): MapFeature {
	return {
		type: 'Feature',
		id,
		properties: { name: `Region ${id}` },
		geometry: {
			type: 'Polygon',
			coordinates: [
				[
					[x, y],
					[x + side, y],
					[x + side, y + side],
					[x, y + side],
					[x, y],
				],
			],
		},
	}
}

/** Two wide regions and a small one on their coast, with open ground beside it. */
const COAST: MapFeatureCollection = {
	type: 'FeatureCollection',
	features: [
		square('A', 0, 0, 400),
		square('B', 0, 400, 400),
		square('S', 400, 395, 5),
		square('Z', 700, 0, 300),
	],
}

function coastPlat(extra?: Partial<Parameters<typeof MapPlat>[0]>) {
	return (
		<MapPlat
			{...({
				'aria-label': 'Coast',
				geography: COAST,
				projection: 'identity',
				regionText: regionCode,
				nameRegions: true,
				width: 1000,
				...extra,
			} as Parameters<typeof MapPlat>[0])}
		/>
	)
}

/** The target of the callout of the small region. */
function calloutTarget(container: HTMLElement) {
	return present(
		getSlot(container, 'map-region-callout').querySelector('rect'),
		'the target of the callout',
	)
}

describe('MapPlat regionText', () => {
	it('draws the text of each region that has one', () => {
		const { container } = renderUI(
			categoricalPlat({
				regionText: (feature) => (feature.id === 'B' ? undefined : String(feature.id)),
			}),
		)

		expect(drawnTexts(container)).toEqual(['A', 'C'])
	})

	it('draws no layer without the prop', () => {
		const { container } = renderUI(categoricalPlat())

		expect(bySlot(container, 'map-region-labels')).toBeNull()
	})

	it('leaves the texts out of the server markup of a map that measures its box', () => {
		const html = renderToString(categoricalPlat({ regionText: regionCode, width: undefined }))

		expect(html).toContain('data-region-index')

		expect(html).not.toContain('map-region-labels')
	})

	it('puts the ink that the fill holds on each region', () => {
		const { container } = renderUI(categoricalPlat({ regionText: regionCode }))

		const [east, , none] = Array.from(
			getSlot(container, 'map-region-labels').querySelectorAll('text'),
			(text) => text.getAttribute('class') ?? '',
		)

		expect(east).toContain(k.series.blue.label[0])

		expect(none).toContain(k.region.label.ground[0])
	})

	it('draws the texts a step smaller on a map under 500px wide', () => {
		const sizes = (width: number) => {
			const { container } = renderUI(coastPlat({ width }))

			return Array.from(
				getSlot(container, 'map-region-labels').querySelectorAll('text'),
				(text) => /\btext-(?:2xs|xs)\b/.exec(text.getAttribute('class') ?? '')?.[0],
			)
		}

		expect(new Set(sizes(1000))).toEqual(new Set(['text-xs']))

		expect(new Set(sizes(400))).toEqual(new Set(['text-2xs']))
	})

	it('gives the smaller text room in a region that the full size does not fit', () => {
		// 27 units are 10.8px at a width of 400: over the 9.2px of the small text, under the 11px of the full one.
		const geography = {
			...COAST,
			features: [...COAST.features, square('N', 500, 600, 27)],
		}

		const { container } = renderUI(coastPlat({ geography, width: 400 }))

		expect(
			allBySlot(container, 'map-region-callout').map((callout) => callout.textContent),
		).not.toContain('N')

		expect(drawnTexts(container)).toContain('N')
	})

	it('dims each text but the one of the pointed region', () => {
		const { container } = renderUI(categoricalPlat({ regionText: regionCode }))

		const region = container.querySelector('[data-region-index="0"]')

		fireEvent.pointerEnter(present(region, 'the region'), { clientX: 40, clientY: 20 })

		const dimmed = Array.from(
			getSlot(container, 'map-region-labels').querySelectorAll('text'),
			(text) => (text.getAttribute('class') ?? '').includes('opacity-25'),
		)

		expect(dimmed).toEqual([false, true, true])
	})

	it('dims each text while a marker is pointed', () => {
		const { container } = renderUI(
			categoricalPlat({
				regionText: regionCode,
				children: <MapMarker id="run" label="Run" start={[2, 5]} end={[15, 5]} />,
			}),
		)

		fireEvent.pointerEnter(getSlot(container, 'map-marker-hit'), { clientX: 40, clientY: 20 })

		const dimmed = Array.from(
			getSlot(container, 'map-region-labels').querySelectorAll('text'),
			(text) => (text.getAttribute('class') ?? '').includes('opacity-25'),
		)

		expect(dimmed).toEqual([true, true, true])
	})

	it('dims each text outside the emphasized legend entry', () => {
		const { container } = renderUI(categoricalPlat({ regionText: regionCode }))

		const [, west] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(present(west, 'the entry'))

		const dimmed = Array.from(
			getSlot(container, 'map-region-labels').querySelectorAll('text'),
			(text) => (text.getAttribute('class') ?? '').includes('opacity-25'),
		)

		expect(dimmed).toEqual([true, false, true])
	})
})

describe('a text beside its region', () => {
	it('draws for the region that is too small, with a line', () => {
		const { container } = renderUI(coastPlat())

		const callouts = allBySlot(container, 'map-region-callout')

		expect(callouts.map((callout) => callout.textContent)).toEqual(['S'])

		expect(callouts[0]?.querySelector('path')?.getAttribute('d')).toMatch(/^M[\d.]+ [\d.]+L/)
	})

	it('takes the same place after a resize as on a map that starts at that width', () => {
		const long = { regionText: ({ id }: MapFeature) => `${id} long name` }

		const { container, rerender } = renderUI(coastPlat({ ...long, width: 1000 }))

		// The narrow map draws its texts in the small size.
		rerender(coastPlat({ ...long, width: 400 }))

		const { container: fresh } = renderUI(coastPlat({ ...long, width: 400 }))

		expect(getSlot(container, 'map-region-callout')).toBeInTheDocument()

		expect(getSlot(container, 'map-region-labels').innerHTML).toBe(
			getSlot(fresh, 'map-region-labels').innerHTML,
		)
	})

	it('reports a click as a click on the region', () => {
		const onRegionClick = vi.fn()

		const { container } = renderUI(coastPlat({ onRegionClick }))

		fireEvent.click(calloutTarget(container))

		expect(onRegionClick).toHaveBeenCalledOnce()

		expect(onRegionClick.mock.calls[0]?.slice(0, 2)).toEqual(['S', 2])
	})

	it('shows the tooltip of the region under a pointer, and not under a touch', () => {
		const { container } = renderUI(coastPlat())

		const target = calloutTarget(container)

		fireEvent.pointerEnter(target, { clientX: 440, clientY: 390, pointerType: 'touch' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerEnter(target, { clientX: 440, clientY: 390, pointerType: 'mouse' })

		expect(getSlot(container, 'tooltip-content').textContent).toContain('Region S')
	})

	it('takes the cursor of a disabled region', () => {
		const { container } = renderUI(
			coastPlat({ onRegionClick: vi.fn(), isRegionDisabled: (id: string) => id === 'S' }),
		)

		expect(calloutTarget(container).getAttribute('class')).toContain(k.region.disabled)
	})

	it('goes into the region once the zoom gives it room', () => {
		const { container } = renderUI(coastPlat({ zoom: true }))

		const plot = getSlot(container, 'map-plot')

		for (let press = 0; press < 5; press++) fireEvent.keyDown(plot, { key: '+' })

		expect(bySlot(container, 'map-region-callout')).toBeNull()

		expect(drawnTexts(container)).toEqual(['A', 'B', 'S', 'Z'])
	})
})
