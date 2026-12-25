import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MapFeature, MapFeatureCollection } from '../../modules/map'
import { MapMarker, MapPlat } from '../../modules/map'
import { k } from '../../recipes/kata/map'
import { textExtent } from '../../utilities/text-extent'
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

/** The scale of the drawn text of a region. */
function textScale(container: HTMLElement, name: string) {
	const texts = getSlot(container, 'map-region-labels').querySelectorAll('text')

	const text = present(
		Array.from(texts).find((node) => node.textContent === name),
		`the text ${name}`,
	)

	return Number(/scale\(([\d.]+)/.exec(text.getAttribute('transform') ?? '')?.[1])
}

function block(id: string, x: number, y: number, width: number, height: number): MapFeature {
	return {
		type: 'Feature',
		id,
		properties: { name: `Region ${id}` },
		geometry: {
			type: 'Polygon',
			coordinates: [
				[
					[x, y],
					[x + width, y],
					[x + width, y + height],
					[x, y + height],
					[x, y],
				],
			],
		},
	}
}

function square(id: string, x: number, y: number, side: number): MapFeature {
	return block(id, x, y, side, side)
}

/** Three wide regions, and a small one on their coast. */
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

	it('draws each text at one size, whatever the room and the zoom', () => {
		const geography = { ...COAST, features: [...COAST.features, square('N', 200, 850, 16)] }

		const { container } = renderUI(coastPlat({ geography, zoom: true }))

		const text = present(getSlot(container, 'map-region-labels').querySelector('text'), 'a text')

		expect(text.getAttribute('class')).toContain('text-2xs')

		const before = textScale(container, 'A')

		// The frame is 1000px wide, so a unit is near one CSS pixel.
		expect(before).toBeCloseTo(1, 1)

		expect(textScale(container, 'N')).toBe(before)

		fireEvent.keyDown(getSlot(container, 'map-plot'), { key: '+' })

		// The group of the regions carries the zoom, so the text scales against it.
		expect(textScale(container, 'A')).toBeLessThan(before)

		expect(textScale(container, 'N')).toBe(textScale(container, 'A'))
	})

	it('keeps a text off the border, with its descenders and its marks', () => {
		const fits = (id: string, side: number) => {
			const geography = { ...COAST, features: [...COAST.features, square(id, 200, 850, side)] }

			const { container } = renderUI(coastPlat({ geography }))

			return drawnTexts(container).includes(id)
		}

		// The capitals and their clear space are 10.7px high.
		expect(fits('L', 10.7)).toBe(false)

		expect(fits('L', 11.1)).toBe(true)

		// A letter that goes below the line needs 4.2px more.
		expect(fits('j', 15)).toBe(false)

		expect(fits('j', 15.4)).toBe(true)

		// So does a mark on a letter.
		expect(fits('É', 15)).toBe(false)

		expect(fits('É', 15.4)).toBe(true)
	})

	it('keeps a text off the borders at its sides', () => {
		const fits = (id: string, width: number) => {
			const geography = { ...COAST, features: [...COAST.features, block(id, 200, 850, width, 100)] }

			const { container } = renderUI(coastPlat({ geography }))

			return drawnTexts(container).includes(id)
		}

		const width = textExtent('Morgan', 'xs-semibold')?.width ?? 0

		// 10px of the 12px of the table, and 1.75px of clear space on each side.
		const box = (width * 10) / 12 + 3.5

		expect(fits('Morgan', box)).toBe(false)

		expect(fits('Morgan', box + 1.5)).toBe(true)
	})

	it('takes new texts on the same map', () => {
		const { container, rerender } = renderUI(coastPlat())

		rerender(coastPlat({ regionText: ({ id }: MapFeature) => `${id}2` }))

		expect(drawnTexts(container)).toEqual(['A2', 'B2', 'Z2'])
	})

	it('draws no text for a region that is too small, until the zoom gives it room', () => {
		const { container } = renderUI(coastPlat({ zoom: true }))

		expect(drawnTexts(container)).toEqual(['A', 'B', 'Z'])

		const plot = getSlot(container, 'map-plot')

		for (let press = 0; press < 5; press++) fireEvent.keyDown(plot, { key: '+' })

		expect(drawnTexts(container)).toEqual(['A', 'B', 'S', 'Z'])
	})

	it('keeps the place of each text through a zoom and a resize', () => {
		const places = (container: HTMLElement) =>
			Array.from(
				getSlot(container, 'map-region-labels').querySelectorAll('text'),
				(text) => /translate\([^)]*\)/.exec(text.getAttribute('transform') ?? '')?.[0],
			)

		const { container, rerender } = renderUI(coastPlat({ zoom: true }))

		const before = places(container)

		expect(before[0]).toBeDefined()

		fireEvent.keyDown(getSlot(container, 'map-plot'), { key: '+' })

		expect(places(container)).toEqual(before)

		rerender(coastPlat({ zoom: true, width: 400 }))

		expect(places(container)).toEqual(before)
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
