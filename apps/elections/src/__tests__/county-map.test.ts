// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CountyMap } from '../components/race-detail/county-map'
import { countyShapes } from '../server/county-shapes'
import { restoreBox, stubBox } from './fixtures/measured-box'

vi.mock('../api/county-api', () => ({ fetchCountyShapes: vi.fn(() => new Promise(() => {})) }))

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(countyShapes('13')) as MapFeatureCollection

describe('CountyMap', () => {
	afterEach(restoreBox)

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

	it('draws the name of a county, and gives the detail of one with no votes yet', async () => {
		stubBox(4000, 4000)

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(CountyMap, {
					label: 'Georgia Senate',
					state: 'ga',
					statewide: true,
					counties: [
						{ fips: '13121', name: 'Fulton', reporting: 0, counted: false, candidates: [] },
					],
					failed: false,
					shapes,
				}),
			}),
		)

		expect(
			screen.getByRole('rowheader', { name: 'Fulton' }).closest('tr')?.querySelector('td')
				?.textContent,
		).toBe('0% reporting')

		expect(await screen.findByText('Fulton', { selector: 'svg text' })).toBeDefined()
	})

	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(CountyMap, {
					label: 'Georgia Senate',
					state: 'ga',
					statewide: true,
					counties: undefined,
					failed: true,
					shapes,
				}),
			}),
		)

		expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull()

		fireEvent.keyDown(screen.getByRole('img', { name: 'Georgia Senate results by county' }), {
			key: '+',
		})

		expect(await screen.findByText('Zoom 160%')).toBeDefined()
	})
})
