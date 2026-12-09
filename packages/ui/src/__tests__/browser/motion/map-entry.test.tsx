import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { MapGeofence, MapMarker, MapPlat, MapPoints, MapRoute } from '../../../modules/map'
import { act, frames, getSlot, present, renderUI, waitFor } from '../../helpers'
import { attach } from '../../helpers/attach'
import { hydrate, hydrateServerRender, serverMarkup } from '../../helpers/hydrate'
import { FIXTURE_GEOJSON } from '../../helpers/map-geography'
import { categoricalPlat } from '../../helpers/map-plat'
import { budget } from '../helpers/wall-clock'

/** Long enough for the entry to end. */
const SETTLE = { timeout: budget(3000) }

/** Three dots apart from one another, so each draws alone. */
const POINTS = [
	{ at: [5, 5] as [number, number], label: 'Depot' },
	{ at: [15, 5] as [number, number], label: 'Yard' },
	{ at: [25, 5] as [number, number], label: 'Site' },
]

/** The CSS transitions that run in the subtree of `root`, by property. */
function entries(root: Element, property: string): CSSTransition[] {
	return root
		.getAnimations({ subtree: true })
		.filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
		.filter((transition) => transition.transitionProperty === property)
}

/** The delay of each transition, in milliseconds. */
function delays(transitions: CSSTransition[]): number[] {
	return transitions.map((transition) => Number(transition.effect?.getTiming().delay ?? 0))
}

/** The group of the drawn shapes of the mark whose shape has the slot `slot`. */
function group(container: HTMLElement, slot: string): Element {
	return present(getSlot(container, slot).closest('g'), `the group of ${slot}`)
}

/**
 * The CSS entry of the marks of an animated map in a real browser. The
 * reduced-motion half is `../reduced-motion/map-entry.test.tsx`.
 */
describe('map entry window (real browser)', () => {
	it('pops the dots of a set in sequence, and closes the window when they land', async () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapPoints label="Stops" points={POINTS} />
			</MapPlat>,
		)

		const set = present(container.querySelector('[data-entry]'), 'the window of the set')

		const pops = entries(set, 'scale')

		expect(pops).toHaveLength(POINTS.length)

		const waits = delays(pops)

		expect(waits).toEqual(waits.toSorted((a, b) => a - b))

		expect(Math.max(...waits)).toBeGreaterThan(0)

		await waitFor(() => expect(set).not.toHaveAttribute('data-entry'), SETTLE)

		expect(set.getAnimations({ subtree: true })).toEqual([])
	})

	it('draws a route from no length, with no cap at its far end', async () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapRoute label="Leg" stops={[POINTS[0]?.at ?? [0, 0], POINTS[2]?.at ?? [0, 0]]} />
			</MapPlat>,
		)

		const route = group(container, 'map-route')

		const [draw] = entries(route, 'stroke-dasharray')

		const from = String(
			draw?.effect instanceof KeyframeEffect && draw.effect.getKeyframes()[0]?.strokeDasharray,
		)

		expect(from.split(/[\s,]+/).map(Number.parseFloat)).toEqual([0, 2])

		await waitFor(() => expect(route).not.toHaveAttribute('data-entry'), SETTLE)
	})

	it('draws the boundary of a geofence, then washes its fill in', async () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapGeofence label="Catchment" at={[15, 5]} radius={300_000} />
			</MapPlat>,
		)

		const zone = group(container, 'map-geofence')

		expect(entries(zone, 'stroke-dasharray')).toHaveLength(1)

		const [wash] = entries(zone, 'opacity')

		// The wash waits for the boundary to draw.
		expect(delays(wash ? [wash] : [])).toEqual([700])

		await waitFor(() => expect(zone).not.toHaveAttribute('data-entry'), SETTLE)
	})

	it('plays a marker in travel order: the start pin, the leg, then the end pin', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapMarker label="Haul" start={[2, 2]} end={[28, 8]} />
			</MapPlat>,
		)

		const marker = getSlot(container, 'map-marker')

		const [start, end] = entries(marker, 'scale')

		const [leg] = entries(marker, 'stroke-dasharray')

		expect(delays([start, leg, end].filter((entry) => entry !== undefined))).toEqual([0, 250, 950])
	})

	it('draws a dot that a zoom splits from a summary at once after the window closes', async () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} zoom animate>
				<MapPoints
					label="Stops"
					points={[
						{ at: [5, 5], label: 'Depot' },
						{ at: [5.3, 5], label: 'Annex' },
					]}
				/>
			</MapPlat>,
		)

		const set = present(container.querySelector('[data-entry]'), 'the window of the set')

		await waitFor(() => expect(set).not.toHaveAttribute('data-entry'), SETTLE)

		const plot = getSlot(container, 'map-plot')

		plot.focus()

		for (let step = 0; step < 4; step++) await userEvent.keyboard('+')

		await waitFor(() =>
			expect(container.querySelectorAll('[data-slot="map-points-dot"]')).toHaveLength(2),
		)

		expect(entries(set, 'scale')).toEqual([])
	})

	it('washes the colors of the regions in from the neutral, from east to west under sweep', async () => {
		const { container } = renderUI(categoricalPlat({ animate: 'sweep' }))

		const layer = getSlot(container, 'map-regions')

		const washes = entries(layer, 'fill')

		const region = (transition: CSSTransition) =>
			transition.effect instanceof KeyframeEffect
				? transition.effect.target?.getAttribute('data-region-index')
				: null

		// The matched regions wash; the no-data one is neutral from the start.
		// Alpha is the most western region, so it washes last.
		expect(washes.map(region).toSorted()).toEqual(['0', '1'])

		const alpha = washes.find((transition) => region(transition) === '0')

		const beta = washes.find((transition) => region(transition) === '1')

		expect(delays(alpha ? [alpha] : [])).toEqual([300])

		expect(delays(beta ? [beta] : [])).toEqual([160])

		await waitFor(() => expect(layer).not.toHaveAttribute('data-entry'), SETTLE)

		// The delays belong to the reveal. Left in place, they would hold back each
		// later legend toggle by the place of the region.
		const paths = [...layer.querySelectorAll<SVGPathElement>('[data-region-index]')]

		expect(paths.map((path) => path.style.transitionDelay)).toEqual(['', '', ''])
	})

	it('paints the final colors of the regions on the server, and runs no wash after hydration', async () => {
		const plat = categoricalPlat({ animate: 'sweep' })

		const container = attach(serverMarkup(plat))

		const alpha = present(container.querySelector('[data-region-index="0"]'), 'the Alpha region')

		// The style of the server paint, before the client runs.
		const painted = getComputedStyle(alpha).fill

		hydrate(container, plat)

		await frames()

		expect(container.querySelector('[data-entry]')).toBeNull()

		expect(entries(container, 'fill')).toEqual([])

		expect(getComputedStyle(alpha).fill).toBe(painted)
	})

	it('shows the marks at rest in a browser with no @starting-style', () => {
		vi.stubGlobal('CSSStartingStyleRule', undefined)

		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapPoints label="Stops" points={POINTS} />
			</MapPlat>,
		)

		expect(container.querySelector('[data-entry]')).toBeNull()

		expect(container.getAnimations({ subtree: true })).toEqual([])
	})

	it('runs no entry on the dots that the server painted', async () => {
		const { container } = hydrateServerRender(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} animate>
				<MapPoints label="Stops" color="blue" points={POINTS} />
			</MapPlat>,
		)

		await frames()

		await waitFor(() =>
			expect(container.querySelectorAll('[data-slot="map-points-dot"]')).toHaveLength(3),
		)

		expect(container.querySelector('[data-entry]')).toBeNull()

		expect(entries(container, 'scale')).toEqual([])
	})

	it('pops the dots of a set that the server painted empty, when they fill', async () => {
		const plat = (points: typeof POINTS) => (
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} animate>
				<MapPoints label="Stops" color="blue" points={points} />
			</MapPlat>
		)

		const { container, root } = hydrateServerRender(plat([]))

		await frames()

		act(() => root.render(plat(POINTS)))

		await waitFor(() => expect(entries(container, 'scale')).toHaveLength(POINTS.length))
	})

	it('pops the dots of a set that the server painted, when a legend toggle shows them again', async () => {
		const plat = (hidden: ReadonlySet<string>): ReactNode => (
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} animate hiddenItems={hidden}>
				<MapPoints id="stops" label="Stops" color="blue" points={POINTS} />
			</MapPlat>
		)

		const { container, root } = hydrateServerRender(plat(new Set()))

		await frames()

		act(() => root.render(plat(new Set(['stops']))))

		expect(container.querySelector('[data-slot="map-points-dot"]')).toBeNull()

		act(() => root.render(plat(new Set())))

		await waitFor(() => expect(entries(container, 'scale')).toHaveLength(POINTS.length))
	})

	it('draws the dots of a set that empties and fills again after the window closes at once', async () => {
		const plat = (points: typeof POINTS) => (
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapPoints label="Stops" points={points} />
			</MapPlat>
		)

		const { container, rerender } = renderUI(plat(POINTS))

		const set = present(container.querySelector('[data-entry]'), 'the window of the set')

		await waitFor(() => expect(set).not.toHaveAttribute('data-entry'), SETTLE)

		rerender(plat([]))

		rerender(plat(POINTS))

		await frames()

		expect(container.querySelectorAll('[data-slot="map-points-dot"]')).toHaveLength(POINTS.length)

		expect(container.querySelector('[data-entry]')).toBeNull()

		expect(entries(container, 'scale')).toEqual([])
	})
})
