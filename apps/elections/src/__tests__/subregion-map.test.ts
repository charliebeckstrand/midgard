// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import { SubregionMap } from '../components/race-detail/subregion-map'
import { findRegion } from '../elections/regions'
import { subregionShapes } from '../server/subregion-shapes'
import type { SubregionRow } from '../utilities/results'
import { subregionRows } from '../utilities/results'
import { stubBox } from './fixtures/measured-box'

vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn(() => new Promise(() => {})) }))

const found = findRegion('us', 'ga')

if (found === undefined) throw new Error('The states have no Georgia.')

const georgia = found

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(subregionShapes(georgia)) as MapFeatureCollection

describe('SubregionMap', () => {
	it.each([
		['the results load', true],
		['a district gets new totals in a different order', false],
	] as const)('keeps the zoom on the same counties when %s', (_change, whole) => {
		const client = new QueryClient()
		const ids = ['13121', '13089', '13067']
		const local = {
			...shapes,
			features: shapes.features.filter(({ id }) => ids.includes(String(id))),
		}

		const map = (subregions: SubregionRow[] | undefined) =>
			h(QueryClientProvider, {
				client,
				children: h(SubregionMap, {
					label: 'Georgia',
					region: georgia,
					whole,
					subregions,
					shapes: local,
				}),
			})

		const rows = (counties: string[], value: string) =>
			counties.map((id) => ({ id, winner: null, detail: [{ value }] }))

		const counties = whole ? ids : ids.slice(0, 2)
		const view = render(map(whole ? undefined : rows(counties, '10%')))

		const transform = () =>
			view.container.querySelector('[data-slot="map-zoom"]')?.getAttribute('transform')

		fireEvent.keyDown(screen.getByRole('img'), { key: '+' })

		const zoomed = transform()

		expect(zoomed).toContain('scale(1.6)')

		view.rerender(map(rows(counties.toReversed(), '75%')))

		expect(screen.getAllByText('75%', { selector: 'td' })).toHaveLength(counties.length)

		expect(transform()).toBe(zoomed)

		// A different set of counties needs a new fit, even for two districts of the same size.
		view.rerender(map(rows(ids.slice(1), '80%')))

		expect(screen.queryByRole('rowheader', { name: 'Fulton' })).toBeNull()

		expect(transform()).toContain('scale(1)')
	})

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
