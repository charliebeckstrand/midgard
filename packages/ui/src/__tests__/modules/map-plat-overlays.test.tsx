import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { LngLat, MapPointProps } from '../../modules/map'
import { MapGeofence, MapMarker, MapPlat, MapPoint, MapPoints, MapRoute } from '../../modules/map'
import { allBySlot, renderUI } from '../helpers'
import { hydrateServerRender } from '../helpers/hydrate'
import { FIXTURE_GEOJSON } from '../helpers/map-geography'

/**
 * The overlays of a plat take their place and their slot color from the order
 * of the children, in the first render. The server therefore draws each mark
 * and its legend row, and the marks keep the colors when they register.
 */

const ZONE: LngLat[] = [
	[2, 2],
	[2, 8],
	[14, 8],
	[14, 2],
]

/** A plat with no width, so its first render is the canonical frame of the server. */
function plat(children: ReactNode, props: { hidden?: ReadonlySet<string> } = {}) {
	return (
		<MapPlat
			aria-label="Test map"
			geography={FIXTURE_GEOJSON}
			legend="right"
			animate
			defaultHiddenItems={props.hidden}
		>
			{children}
		</MapPlat>
	)
}

/** One mark of each kind, none with a color of its own. */
const KINDS = (
	<>
		<MapGeofence id="zone" label="Zone" boundary={ZONE} />

		<MapRoute
			id="leg"
			label="Leg"
			stops={[
				[2, 2],
				[28, 8],
			]}
		/>

		<MapMarker id="trip" label="Trip" start={[3, 3]} end={[20, 6]} />

		<MapPoint id="depot" label="Depot" at={[5, 5]} />

		<MapPoints id="stops" label="Stops" points={[{ at: [25, 5] }]} />
	</>
)

/** The class of the first element of `slot` in `html`. */
function readClass(html: string, slot: string): string {
	return new RegExp(`data-slot="${slot}"[^>]*class="([^"]*)"`).exec(html)?.[1] ?? ''
}

describe('MapPlat overlays in the server markup', () => {
	it('draws each kind of mark in the slot color of its place', () => {
		const html = renderToString(plat(KINDS))

		expect(readClass(html, 'map-geofence')).toContain('stroke-blue-600')

		expect(readClass(html, 'map-route')).toContain('stroke-orange-600')

		expect(readClass(html, 'map-marker-path')).toContain('stroke-violet-600')

		expect(readClass(html, 'map-point')).toContain('stroke-green-600')

		expect(readClass(html, 'map-points-dot')).toContain('stroke-red-600')
	})

	it('draws the legend rows of the marks', () => {
		const html = renderToString(plat(KINDS))

		for (const label of ['Zone', 'Leg', 'Trip', 'Depot', 'Stops']) expect(html).toContain(label)
	})

	it('gives a group the color of its first member, and one slot', () => {
		const html = renderToString(
			plat(
				<>
					<MapGeofence label="Yard" group="yard" boundary={ZONE} color="rose" />

					<MapPoint label="Yard gate" group="yard" at={[5, 5]} />

					<MapPoint id="depot" label="Depot" at={[25, 5]} />
				</>,
			),
		)

		expect(readClass(html, 'map-point')).toContain('stroke-rose-600')

		// The group takes one slot, so the next mark takes the second.
		expect(html).toMatch(/data-slot="map-point"[^>]*class="[^"]*stroke-orange-/)
	})

	it('draws each line whole, with no dash of the draw', () => {
		// The canonical frame scales to meet the box and its strokes do not scale,
		// so a dash there would cover only a part of the line.
		const html = renderToString(plat(KINDS))

		expect(html).not.toContain('stroke-dasharray')

		expect(html).not.toContain('pathLength')
	})

	it('draws a dot at the scale of one pixel around its point', () => {
		const html = renderToString(plat(<MapPoint label="Depot" shape="square" at={[5, 5]} />))

		expect(html).toMatch(
			/<g data-map-band="[^"]+" style="transform-origin:[^"]+"><style>[^<]+<\/style><path data-slot="map-point"/,
		)
	})

	it('keeps the own color of a mark inside a component of the caller', () => {
		function Yard() {
			return (
				<>
					<MapGeofence label="Yard" group="yard" color="rose" boundary={ZONE} />

					<MapPoint id="gate" label="Gate" color="amber" at={[5, 5]} />
				</>
			)
		}

		const html = renderToString(plat(<Yard />))

		expect(readClass(html, 'map-geofence')).toContain('stroke-rose-600')

		expect(readClass(html, 'map-point')).toContain('stroke-amber-600')
	})

	it('gives a member inside a component the color of its group', () => {
		function Depots() {
			return <MapPoint label="Gate" group="yard" at={[5, 5]} />
		}

		const html = renderToString(
			plat(
				<>
					<MapGeofence label="Yard" group="yard" color="rose" boundary={ZONE} />

					<Depots />
				</>,
			),
		)

		expect(readClass(html, 'map-point')).toContain('stroke-rose-600')
	})

	it('draws nothing for a mark that a default hides', () => {
		const html = renderToString(
			plat(
				<>
					<MapPoint id="depot" label="Depot" at={[5, 5]} />

					<MapPoint label="Gate" group="yard" at={[25, 5]} />

					<MapRoute
						label="Leg"
						stops={[
							[2, 2],
							[28, 8],
						]}
					/>
				</>,
				{ hidden: new Set(['depot', 'group:yard']) },
			),
		)

		expect(html).not.toContain('data-slot="map-point"')

		expect(html).toContain('data-slot="map-route"')
	})
})

describe('MapPlat overlays at hydration', () => {
	it('keeps the server marks, their colors, and their rest', () => {
		const { container, onRecoverableError } = hydrateServerRender(plat(KINDS))

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(allBySlot(container, 'map-route')[0]?.getAttribute('class')).toContain(
			'stroke-orange-600',
		)

		expect(allBySlot(container, 'map-point')[0]?.getAttribute('class')).toContain(
			'stroke-green-600',
		)

		// A mark that the server drew does not enter again.
		expect(container.querySelector('[data-entry]')).toBeNull()
	})
})

describe('MapPlat overlays that the client mounts', () => {
	it('draw their lines in, as the server lines do not', () => {
		const { container } = renderUI(plat(KINDS))

		expect(allBySlot(container, 'map-route')[0]?.getAttribute('stroke-dasharray')).toBe('1 1')
	})
})

describe('MapPlat overlays that mount late', () => {
	/** A point that mounts after the plat, as a mark whose data loads does. */
	function Late(props: MapPointProps) {
		const [ready, setReady] = useState(false)

		useEffect(() => setReady(true), [])

		return ready ? <MapPoint {...props} /> : null
	}

	it('takes the color and the legend row of its place', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} legend>
				<Late label="Depot" at={[5, 5]} />

				<MapPoint label="Yard" at={[25, 5]} />
			</MapPlat>,
		)

		act(() => {})

		expect(allBySlot(container, 'map-legend-item').map((el) => el.textContent)).toEqual([
			'Depot',
			'Yard',
		])

		const dots = allBySlot(container, 'map-point')

		expect(dots[0]?.getAttribute('class')).toContain('stroke-blue-600')

		expect(dots[1]?.getAttribute('class')).toContain('stroke-orange-600')
	})
})
