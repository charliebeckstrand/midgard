import { describe, expect, it } from 'vitest'
import { MapGeofence, MapMarker, MapPlat, MapPoints, MapRoute } from '../../../modules/map'
import { renderUI, waitFor } from '../../helpers'
import { FIXTURE_GEOJSON } from '../../helpers/map-geography'
import { budget } from '../helpers/wall-clock'

/**
 * The CSS entry of the marks of an animated map, for a reader who asks for
 * reduced motion: no entry runs, so each mark lands at once, and each window
 * closes. The motion half is `../motion/map-entry.test.tsx`.
 */
describe('map entry under reduced motion (real browser)', () => {
	it('runs no CSS entry, and closes each window at once', async () => {
		const { container } = renderUI(
			<MapPlat aria-label="Fleet" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapPoints label="Stops" points={[{ at: [5, 5] }, { at: [25, 5] }]} />
				<MapRoute
					label="Leg"
					stops={[
						[5, 5],
						[25, 5],
					]}
				/>
				<MapGeofence label="Catchment" at={[15, 5]} radius={300_000} />
				<MapMarker label="Haul" start={[2, 2]} end={[28, 8]} />
			</MapPlat>,
		)

		const transitions = container
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSTransition)

		expect(transitions).toEqual([])

		await waitFor(() => expect(container.querySelector('[data-entry]')).toBeNull(), {
			timeout: budget(1000),
		})
	})
})
