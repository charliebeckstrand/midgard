// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import { CountyMap } from '../components/race-detail/county-map'
import { countyShapes } from '../server/county-shapes'

vi.mock('../api/county-api', () => ({ fetchCountyShapes: vi.fn(() => new Promise(() => {})) }))

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(countyShapes('13')) as MapFeatureCollection

describe('CountyMap', () => {
	it('stops the pulse of the shapes when the race does not load', () => {
		/** The regions of a map with no counties yet draw, and pulse. */
		const pulses = (failed: boolean) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(CountyMap, {
						label: 'Georgia Senate',
						state: 'ga',
						statewide: true,
						counties: undefined,
						failed,
						shapes,
					}),
				}),
			)

			// The class of the busy state of `ui` pulses the group of the regions.
			const pulse =
				document.querySelector('path[data-region-index]') !== null &&
				document.querySelector('[class~="motion-safe:animate-pulse"]') !== null

			view.unmount()

			return pulse
		}

		expect(pulses(false)).toBe(true)

		expect(pulses(true)).toBe(false)
	})
})
