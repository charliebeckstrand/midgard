// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import { SubregionMap } from '../components/race-detail/subregion-map'
import { findRegion } from '../elections/regions'
import { subregionShapes } from '../server/subregion-shapes'
import { subregionRows } from '../utilities/results'
import { stubBox } from './fixtures/measured-box'

vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn(() => new Promise(() => {})) }))

const found = findRegion('us', 'ga')

if (found === undefined) throw new Error('The states have no Georgia.')

const georgia = found

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(subregionShapes(georgia)) as MapFeatureCollection

describe('SubregionMap', () => {
	it('stops the pulse of the shapes when the race does not load', () => {
		/** The regions of a map with no counties yet draw, and pulse. */
		const pulses = (failed: boolean) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(SubregionMap, {
						label: 'Georgia Senate',
						region: georgia,
						whole: true,
						subregions: undefined,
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

	it('gives the detail of a county with no votes yet', () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(SubregionMap, {
					label: 'Georgia Senate',
					region: georgia,
					whole: true,
					subregions: subregionRows('us', [
						{ id: '13121', name: 'Fulton', reporting: 0, counted: false, candidates: [] },
					]),
					failed: false,
					shapes,
				}),
			}),
		)

		expect(
			screen.getByRole('rowheader', { name: 'Fulton' }).closest('tr')?.querySelector('td')
				?.textContent,
		).toBe('0% reporting')
	})

	it('draws no names on the counties', async () => {
		stubBox(4000, 4000)

		const { container } = render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(SubregionMap, {
					label: 'Georgia Senate',
					region: georgia,
					whole: true,
					subregions: undefined,
					failed: false,
					shapes,
				}),
			}),
		)

		// The map reads its box in a microtask, and then it can draw a text.
		await act(async () => {})

		expect(container.querySelector('[data-region-index]')).not.toBeNull()

		expect(container.querySelector('svg text')).toBeNull()
	})

	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(SubregionMap, {
					label: 'Georgia Senate',
					region: georgia,
					whole: true,
					subregions: undefined,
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
