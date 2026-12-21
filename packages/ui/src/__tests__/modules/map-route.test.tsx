import { describe, expect, it } from 'vitest'
import type { LngLat } from '../../modules/map'
import { MapRoute } from '../../modules/map'
import { ROUTE_HIT_WIDTH, ROUTE_STROKE_WIDTH } from '../../modules/map/engine/map-constants'
import { allBySlot, bySlot, fireEvent, getSlot, renderUI } from '../helpers'
import { overlayPlat } from '../helpers/map-plat'
import { MAP_RECEDE } from '../helpers/recede'

const STOPS: LngLat[] = [
	[2, 2],
	[15, 5],
	[28, 8],
]

describe('MapRoute', () => {
	it('lets the map go when the pointed route loses its stops', () => {
		const plat = (stops: LngLat[]) => overlayPlat(<MapRoute label="M6" stops={stops} />)

		const { container, rerender } = renderUI(plat(STOPS))

		fireEvent.pointerEnter(getSlot(container, 'map-route-hit'), { clientX: 200, clientY: 30 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('M6')

		rerender(plat([]))

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('draws the polyline with a wide invisible hit stroke', () => {
		const { container } = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} />))

		const route = bySlot(container, 'map-route')

		expect(route?.getAttribute('d')).toMatch(/^M/)

		expect(route?.getAttribute('class')).toContain('stroke-blue-600')

		// The line's width is stated in CSS pixels and converted to frame units by
		// the mark, not by a `vector-effect`, which also draws the whole polyline
		// under a zoom, where a dashed `pathLength` reveal in stroke space would not.
		expect(route?.getAttribute('stroke-width')).toBe(String(ROUTE_STROKE_WIDTH))

		expect(route?.getAttribute('vector-effect')).toBeNull()

		const hit = bySlot(container, 'map-route-hit')

		expect(hit?.getAttribute('stroke-width')).toBe(String(ROUTE_HIT_WIDTH))

		expect(hit?.getAttribute('d')).toBe(route?.getAttribute('d'))
	})

	it('registers a legend entry carrying its label and detail', () => {
		const { container } = renderUI(
			overlayPlat(<MapRoute label="M6" stops={STOPS} detail="230 mi" />),
		)

		const items = allBySlot(container, 'map-legend-item')

		expect(items.map((el) => el.textContent)).toEqual(['M6230 mi'])
	})

	it('prefers street-following path geometry over the straight stops', () => {
		const straight = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} />))

		const routed = renderUI(
			overlayPlat(
				<MapRoute label="M6" stops={[STOPS[0] as LngLat, STOPS[2] as LngLat]} path={STOPS} />,
			),
		)

		expect(bySlot(routed.container, 'map-route')?.getAttribute('d')).toBe(
			bySlot(straight.container, 'map-route')?.getAttribute('d'),
		)
	})

	it('falls back to the straight stops when the routed path is empty', () => {
		// A totals-only routed leg (an `overview: 'false'` result) carries an empty
		// path; the line must still draw from the stops, not vanish.
		const empty = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} path={[]} />))

		const straight = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} />))

		expect(bySlot(empty.container, 'map-route')?.getAttribute('d')).toBe(
			bySlot(straight.container, 'map-route')?.getAttribute('d'),
		)
	})

	it('takes an explicit color over its slot', () => {
		const { container } = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} color="rose" />))

		expect(bySlot(container, 'map-route')?.getAttribute('class')).toContain('stroke-rose-600')
	})

	it('raises the tooltip with its name and detail from the hit stroke', () => {
		const { container } = renderUI(
			overlayPlat(<MapRoute label="M6" stops={STOPS} detail="230 mi" />),
		)

		fireEvent.pointerEnter(bySlot(container, 'map-route-hit') as Element, {
			clientX: 100,
			clientY: 40,
		})

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('M6')

		expect(tooltip?.textContent).toContain('230 mi')
	})

	it('unmounts its marks while toggled off', () => {
		const { container } = renderUI(overlayPlat(<MapRoute label="M6" stops={STOPS} />))

		fireEvent.click(getSlot<HTMLButtonElement>(container, 'map-legend-item'))

		expect(bySlot(container, 'map-route')).toBeNull()

		fireEvent.click(getSlot<HTMLButtonElement>(container, 'map-legend-item'))

		expect(bySlot(container, 'map-route')).not.toBeNull()
	})

	it('dims against a focused sibling entry', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapRoute label="M6" stops={STOPS} />

					<MapRoute label="M1" stops={[STOPS[0] as LngLat, STOPS[1] as LngLat]} />
				</>,
			),
		)

		const [m6Item] = allBySlot(container, 'map-legend-item')

		fireEvent.pointerEnter(m6Item as HTMLButtonElement)

		const groups = allBySlot(container, 'map-route').map(
			(el) => el.parentElement?.getAttribute('class') ?? '',
		)

		expect(groups[0]).not.toContain(MAP_RECEDE)

		expect(groups[1]).toContain(MAP_RECEDE)
	})

	it('clears emphasis when a focused route unmounts, so the map does not stay dimmed', () => {
		const view = (show: boolean) => overlayPlat(show ? <MapRoute label="M6" stops={STOPS} /> : null)

		const { container, rerender } = renderUI(view(true))

		// The region layer recedes as one group.
		const anyDimmed = () =>
			(bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? '').includes(MAP_RECEDE)

		fireEvent.pointerEnter(getSlot<HTMLButtonElement>(container, 'map-legend-item'))

		// The route is emphasized, so the regions dim against it.
		expect(anyDimmed()).toBe(true)

		// Unmount the route while its legend button is still focused: no leave or
		// blur fires, so the focus id lingers. Emphasis must clear against the live
		// legend ids rather than dimming the whole map against a group that is gone.
		rerender(view(false))

		expect(anyDimmed()).toBe(false)
	})
})
