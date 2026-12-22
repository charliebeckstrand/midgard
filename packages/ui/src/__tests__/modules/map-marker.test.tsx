import { describe, expect, it } from 'vitest'
import type { LngLat } from '../../modules/map'
import { MapMarker } from '../../modules/map'
import { allBySlot, bySlot, fireEvent, getSlot, renderUI } from '../helpers'
import { overlayPlat } from '../helpers/map-plat'

const START: LngLat = [2, 2]

const END: LngLat = [28, 8]

describe('MapMarker', () => {
	it('lets the map go when the pointed marker loses both pins', () => {
		// Mercator puts the south pole at infinity, so a pin there has no image.
		const plat = (start: [number, number], end: [number, number]) =>
			overlayPlat(<MapMarker label="Run" start={start} end={end} />)

		const { container, rerender } = renderUI(plat([5, 5], [25, 5]))

		fireEvent.pointerEnter(bySlot(container, 'map-marker-hit') as Element, {
			clientX: 200,
			clientY: 30,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Run')

		rerender(plat([0, -90], [0, -90]))

		expect(bySlot(container, 'map-marker')).toBeNull()

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('draws solid origin and destination pins and the connector between them', () => {
		const { container } = renderUI(overlayPlat(<MapMarker label="A → C" start={START} end={END} />))

		const start = bySlot(container, 'map-marker-start')

		const end = bySlot(container, 'map-marker-end')

		// Both pins are solid dots: zero-length round caps in the slot color, sized
		// by the mark rather than by a stroke space the browser resolves.
		expect(start?.getAttribute('class')).toContain('stroke-blue-600')

		expect(start?.getAttribute('vector-effect')).toBeNull()

		expect(end?.getAttribute('class')).toContain('stroke-blue-600')

		expect(end?.getAttribute('vector-effect')).toBeNull()

		const connector = bySlot(container, 'map-marker-path')

		expect(connector?.getAttribute('d')).toMatch(/^M/)

		expect(connector?.getAttribute('class')).toContain('stroke-blue-600')

		// The connector converts its width the same way its pins do.
		expect(connector?.getAttribute('vector-effect')).toBeNull()
	})

	it('follows routed path geometry through intermediate waypoints', () => {
		const straight = renderUI(overlayPlat(<MapMarker label="A → C" start={START} end={END} />))

		const routed = renderUI(
			overlayPlat(<MapMarker label="A → C" start={START} end={END} path={[START, [15, 8], END]} />),
		)

		expect(bySlot(routed.container, 'map-marker-path')?.getAttribute('d')).not.toBe(
			bySlot(straight.container, 'map-marker-path')?.getAttribute('d'),
		)
	})

	it('draws the straight connector when the routed path is empty', () => {
		// A totals-only routed leg (an `overview: 'false'` result) carries an empty
		// path; the connector must still draw start→end, matching the omitted case.
		const empty = renderUI(
			overlayPlat(<MapMarker label="A → C" start={START} end={END} path={[]} />),
		)

		const straight = renderUI(overlayPlat(<MapMarker label="A → C" start={START} end={END} />))

		expect(bySlot(empty.container, 'map-marker-path')?.getAttribute('d')).toBe(
			bySlot(straight.container, 'map-marker-path')?.getAttribute('d'),
		)
	})

	it('registers one legend entry for the pair and answers hover on any part', () => {
		const { container } = renderUI(
			overlayPlat(<MapMarker label="A → C" start={START} end={END} detail="2,015 mi" />),
		)

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'A → C2,015 mi',
		])

		fireEvent.pointerEnter(bySlot(container, 'map-marker-start-hit') as Element, {
			clientX: 30,
			clientY: 60,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('A → C')

		fireEvent.pointerLeave(bySlot(container, 'map-marker') as Element)

		fireEvent.pointerEnter(bySlot(container, 'map-marker-hit') as Element, {
			clientX: 200,
			clientY: 40,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('2,015 mi')
	})

	it('unmounts while toggled off', () => {
		const { container } = renderUI(overlayPlat(<MapMarker label="A → C" start={START} end={END} />))

		fireEvent.click(getSlot<HTMLButtonElement>(container, 'map-legend-item'))

		expect(bySlot(container, 'map-marker')).toBeNull()
	})
})
