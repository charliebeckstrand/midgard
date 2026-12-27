import { describe, expect, it } from 'vitest'
import { MapPlat, MapPoint } from '../../modules/map'
import { POINT_HIT_RADIUS, POINT_RADIUS } from '../../modules/map/engine/map-constants'
import { allBySlot, allRegions, bySlot, fireEvent, present, renderUI } from '../helpers'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../helpers/map-geography'
import { overlayPlat } from '../helpers/map-plat'
import { MAP_RECEDE } from '../helpers/recede'

describe('MapPoint', () => {
	it('draws a solid dot at the projected position with a wide hit circle', () => {
		const { container } = renderUI(overlayPlat(<MapPoint label="Depot" at={[15, 5]} />))

		const dot = bySlot(container, 'map-point')

		// A solid dot: a zero-length round cap in the slot color, whose width is the
		// dot's own diameter converted to frame units, one to one at the fit.
		expect(dot?.getAttribute('class')).toContain('stroke-blue-600')

		expect(dot?.getAttribute('stroke-width')).toBe(String(POINT_RADIUS * 2))

		expect(dot?.getAttribute('stroke-linecap')).toBe('round')

		// The mark sizes itself and asks the browser for no stroke space of its own:
		// a `vector-effect` here would put the drawn size back on a transform the
		// module does not control.
		expect(dot?.getAttribute('vector-effect')).toBeNull()

		const at = dot?.getAttribute('d')?.match(/^M([\d.]+),([\d.]+)l0,0$/)

		const cx = Number(at?.[1])

		expect(cx).toBeGreaterThan(0)

		expect(cx).toBeLessThan(400)

		const hit = bySlot(container, 'map-point-hit')

		expect(hit?.getAttribute('r')).toBe(String(POINT_HIT_RADIUS))

		expect(Number(hit?.getAttribute('cx'))).toBeCloseTo(cx, 1)
	})

	it('scales its dot about the projected position while the box is not measured', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON}>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		const dot = present(bySlot(container, 'map-point'), 'dot')

		const [, x, y] = dot.getAttribute('d')?.match(/^M([\d.]+),([\d.]+)l0,0$/) ?? []

		const [originX, originY] = present(dot.closest('g'), 'band').style.transformOrigin.split(' ')

		expect(x).not.toBe(y)

		expect(Number.parseFloat(originX ?? '')).toBeCloseTo(Number(x), 1)

		expect(Number.parseFloat(originY ?? '')).toBeCloseTo(Number(y), 1)
	})

	it('registers a legend entry and answers hover with the tooltip', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoint label="Depot" at={[15, 5]} detail="18 loads" />),
		)

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'Depot18 loads',
		])

		fireEvent.pointerEnter(bySlot(container, 'map-point-hit') as Element, {
			clientX: 200,
			clientY: 30,
		})

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Depot')

		expect(tooltip?.textContent).toContain('18 loads')
	})

	it('unmounts while toggled off and keeps its slot color beside siblings', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[5, 5]} />

					<MapPoint label="Yard" at={[25, 5]} color="amber" />
				</>,
			),
		)

		const dots = allBySlot(container, 'map-point')

		expect(dots[0]?.getAttribute('class')).toContain('stroke-blue-600')

		expect(dots[1]?.getAttribute('class')).toContain('stroke-amber-600')

		fireEvent.click(allBySlot(container, 'map-legend-item')[0] as HTMLButtonElement)

		const remaining = allBySlot(container, 'map-point')

		expect(remaining).toHaveLength(1)

		expect(remaining[0]?.getAttribute('class')).toContain('stroke-amber-600')
	})

	it('lets the map go when the pointed mark unmounts under the pointer', () => {
		const plat = (depot: boolean) => (
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={400}
			>
				{depot && <MapPoint id="depot" label="Depot" at={[15, 5]} />}

				<MapPoint id="yard" label="Yard" at={[25, 5]} />
			</MapPlat>
		)

		const { container, rerender } = renderUI(plat(true))

		const receded = () =>
			(bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? '').includes(MAP_RECEDE)

		fireEvent.pointerEnter(allBySlot(container, 'map-point-hit')[0] as Element, {
			clientX: 200,
			clientY: 30,
		})

		expect(receded()).toBe(true)

		// The removed hit shape fires no leave, so the mark clears its own target.
		rerender(plat(false))

		expect(receded()).toBe(false)

		expect(bySlot(container, 'map-point')?.parentElement?.getAttribute('class')).not.toContain(
			MAP_RECEDE,
		)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('lets the map go when the legend puts the pointed mark away', () => {
		const plat = (hiddenItems: ReadonlySet<string>) => (
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				width={400}
				hiddenItems={hiddenItems}
				onHiddenItemsChange={() => {}}
			>
				<MapPoint id="depot" label="Depot" at={[15, 5]} />

				<MapPoint id="yard" label="Yard" at={[25, 5]} />
			</MapPlat>
		)

		const { container, rerender } = renderUI(plat(new Set()))

		fireEvent.pointerEnter(allBySlot(container, 'map-point-hit')[0] as Element, {
			clientX: 200,
			clientY: 30,
		})

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()

		rerender(plat(new Set(['depot'])))

		expect(allBySlot(container, 'map-point')).toHaveLength(1)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(bySlot(container, 'map-point')?.parentElement).not.toHaveClass(MAP_RECEDE)
	})

	it('lets the map go when the pointed mark moves to a position with no image', () => {
		// Mercator puts the south pole at infinity.
		const plat = (at: [number, number]) => overlayPlat(<MapPoint label="Depot" at={at} />)

		const { container, rerender } = renderUI(plat([15, 5]))

		fireEvent.pointerEnter(bySlot(container, 'map-point-hit') as Element, {
			clientX: 200,
			clientY: 30,
		})

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()

		rerender(plat([0, -90]))

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('keeps the hover when a pointed mark registers again under a new label', () => {
		const plat = (label: string) => overlayPlat(<MapPoint id="depot" label={label} at={[15, 5]} />)

		const { container, rerender } = renderUI(plat('Depot'))

		fireEvent.pointerEnter(bySlot(container, 'map-point-hit') as Element, {
			clientX: 200,
			clientY: 30,
		})

		rerender(plat('Main depot'))

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Main depot')
	})

	it('trades the pointed-mark recede with the regions', () => {
		const { container } = renderUI(
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={400}
			>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		const dotGroup = () => bySlot(container, 'map-point')?.parentElement?.getAttribute('class')

		// The region layer recedes as one group; the pointed region redraws lit.
		const receded = () =>
			(bySlot(container, 'map-regions-recede')?.getAttribute('class') ?? '').includes(MAP_RECEDE)

		// Pointing the dot isolates it: every region recedes behind it.
		fireEvent.pointerEnter(bySlot(container, 'map-point-hit') as Element, {
			clientX: 200,
			clientY: 30,
		})

		expect(dotGroup()).not.toContain(MAP_RECEDE)

		expect(receded()).toBe(true)

		expect(bySlot(container, 'map-regions-lit')).toBeNull()

		// Pointing a matched region isolates it the other way: the dot recedes.
		const [alpha] = allRegions(container)

		fireEvent.pointerEnter(alpha as Element, { clientX: 40, clientY: 20 })

		expect(bySlot(container, 'map-regions-lit')?.querySelector('path')?.getAttribute('d')).toBe(
			alpha?.getAttribute('d'),
		)

		expect(dotGroup()).toContain(MAP_RECEDE)

		fireEvent.pointerLeave(bySlot(container, 'map-regions') as Element)

		expect(dotGroup()).not.toContain(MAP_RECEDE)

		expect(receded()).toBe(false)
	})
})
