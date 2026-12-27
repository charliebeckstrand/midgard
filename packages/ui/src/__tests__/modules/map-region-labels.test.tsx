import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MapFeature, MapFeatureCollection } from '../../modules/map'
import { MapMarker, MapPlat } from '../../modules/map'
import { k } from '../../recipes/kata/map'
import { textExtent } from '../../utilities/text-extent'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI } from '../helpers'
import { attach } from '../helpers/attach'
import { hydrate, serverMarkup } from '../helpers/hydrate'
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

/** The coast with more wide regions, so that one more text can stand beside its region. */
const ROOMY = [...COAST.features, ...[0, 1, 2].map((row) => square('W', 700, 310 + row * 160, 150))]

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
			const geography = { ...COAST, features: [...ROOMY, square(id, 200, 850, side)] }

			const { container } = renderUI(coastPlat({ geography }))

			const callouts = allBySlot(container, 'map-region-callout')

			return !callouts.some((callout) => callout.textContent === id)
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
			const geography = { ...COAST, features: [...ROOMY, block(id, 200, 850, width, 100)] }

			const { container } = renderUI(coastPlat({ geography }))

			const callouts = allBySlot(container, 'map-region-callout')

			return !callouts.some((callout) => callout.textContent === id)
		}

		const width = textExtent('Morgan', 'xs-semibold')?.width ?? 0

		// 10px of the 12px of the table, and 1.75px of clear space on each side.
		const box = (width * 10) / 12 + 3.5

		expect(fits('Morgan', box)).toBe(false)

		expect(fits('Morgan', box + 1.5)).toBe(true)
	})

	it.each([
		['a full-width character', '北海道東北', 50],
		['a full-width character of two code units', '𠮷野', 20],
		['a full-width form of ASCII', '（１）', 30],
		['an emoji', '🌵🌵', 26.7],
		['a character of another script', 'Москва', 40],
	])('keeps a text with %s off the borders at its sides', (_, id, glyphs) => {
		const fits = (width: number) => {
			const geography = { ...COAST, features: [...ROOMY, block(id, 200, 850, width, 100)] }

			const { container } = renderUI(coastPlat({ geography }))

			const callouts = allBySlot(container, 'map-region-callout')

			return !callouts.some((callout) => callout.textContent === id)
		}

		// The table does not hold these characters. The clear space is 1.75px on each side.
		expect(fits(glyphs + 3.5)).toBe(false)

		expect(fits(glyphs + 5)).toBe(true)
	})

	it('places new texts as on a map that starts with them', () => {
		const long = coastPlat({ regionText: ({ id }: MapFeature) => `${id} long name` })

		const { container, rerender } = renderUI(coastPlat())

		rerender(long)

		const { container: fresh } = renderUI(long)

		expect(drawnTexts(container)).toContain('S long name')

		expect(getSlot(container, 'map-region-labels').innerHTML).toBe(
			getSlot(fresh, 'map-region-labels').innerHTML,
		)
	})

	it('draws no text where one region has no place for its own', () => {
		// The small region is between two others, with no open ground in reach.
		const geography: MapFeatureCollection = {
			type: 'FeatureCollection',
			features: [
				block('A', 0, 0, 1000, 295),
				block('B', 0, 305, 1000, 295),
				block('C', 0, 295, 495, 10),
				block('D', 505, 295, 495, 10),
				block('S', 495, 295, 10, 10),
			],
		}

		const { container } = renderUI(coastPlat({ geography, zoom: true }))

		expect(getSlot(container, 'map-region-labels')).toBeInTheDocument()

		expect(drawnTexts(container)).toEqual([])

		fireEvent.keyDown(getSlot(container, 'map-plot'), { key: '+' })

		expect(drawnTexts(container)).toEqual([])
	})

	it('keeps the place of each text inside its region through a zoom', () => {
		const places = (container: HTMLElement) =>
			Array.from(
				getSlot(container, 'map-region-labels').querySelectorAll('text'),
				(text) => /translate\([^)]*\)/.exec(text.getAttribute('transform') ?? '')?.[0],
			)

		const { container } = renderUI(coastPlat({ zoom: true }))

		const before = places(container)

		expect(before[0]).toBeDefined()

		fireEvent.keyDown(getSlot(container, 'map-plot'), { key: '+' })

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

describe('a text beside its region', () => {
	it('draws for the region that is too small, with a line', () => {
		const { container } = renderUI(coastPlat())

		const callouts = allBySlot(container, 'map-region-callout')

		expect(callouts.map((callout) => callout.textContent)).toEqual(['S'])

		expect(callouts[0]?.querySelector('path')?.getAttribute('d')).toMatch(/^M[\d.]+ [\d.]+L/)
	})

	it('hydrates where the last digits of the projection differ from the server', () => {
		// The same coast, as another JavaScript engine projects it.
		const other = {
			...COAST,
			features: [
				...COAST.features.slice(0, 2),
				square('S', 400.0000000000003, 395.0000000000003, 5),
				...COAST.features.slice(3),
			],
		}

		const container = attach(serverMarkup(coastPlat()))

		const { consoleError } = hydrate(container, coastPlat({ geography: other }))

		expect(getSlot(container, 'map-region-callout')).toBeInTheDocument()

		expect(consoleError).not.toHaveBeenCalled()
	})

	it('takes the ink of open ground there, and not of its region', () => {
		const { container } = renderUI(
			coastPlat({
				data: [{ id: 'S', party: 'East' }],
				regionKey: 'id',
				categoryKey: 'party',
				categories: [{ value: 'East', color: 'blue' }],
			} as unknown as Partial<Parameters<typeof MapPlat>[0]>),
		)

		const text = getSlot(container, 'map-region-callout').querySelector('text')

		expect(text).toHaveClass(...k.region.label.ground)
	})

	it('takes the ink of the region that it stands on, with no open ground in reach', () => {
		// The small region is in the middle of the first one.
		const inland: MapFeatureCollection = {
			type: 'FeatureCollection',
			features: [
				square('A', 0, 0, 600),
				square('S', 300, 200, 5),
				...[0, 1, 2].map((row) => square('W', 700, row * 200, 190)),
			],
		}

		const { container } = renderUI(
			coastPlat({
				geography: inland,
				data: [
					{ id: 'A', party: 'East' },
					{ id: 'S', party: 'West' },
				],
				regionKey: 'id',
				categoryKey: 'party',
				categories: [
					{ value: 'East', color: 'blue' },
					// The one hue whose text is not white in both modes.
					{ value: 'West', color: 'zinc' },
				],
			} as unknown as Partial<Parameters<typeof MapPlat>[0]>),
		)

		const text = getSlot(container, 'map-region-callout').querySelector('text')

		expect(text?.textContent).toBe('S')

		expect(text).toHaveClass(...k.series.blue.label)

		// The two inks can share the class of one mode.
		expect(k.series.blue.label).not.toEqual(k.region.label.ground)

		// The pointer on the small region dims the one under the text.
		fireEvent.pointerEnter(calloutTarget(container), { clientX: 300, clientY: 200 })

		expect(text).toHaveClass(...k.region.label.ground)
	})

	it('takes the same place after a resize as on a map that starts at that width', () => {
		const long = { regionText: ({ id }: MapFeature) => `${id} long name` }

		const { container, rerender } = renderUI(coastPlat({ ...long, width: 1000 }))

		rerender(coastPlat({ ...long, width: 700 }))

		const { container: fresh } = renderUI(coastPlat({ ...long, width: 700 }))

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
