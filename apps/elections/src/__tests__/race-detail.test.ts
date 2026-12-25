// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import type { RaceError } from '../components/race-detail'
import { RaceDetail } from '../components/race-detail'
import { CountyMap } from '../components/race-detail/county-map'
import { findContest, findElection } from '../elections/registry'
import { readNationalRace } from '../server/civic-race'
import { countyShapes } from '../server/county-shapes'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

vi.mock('../api/county-api', () => ({ fetchCountyShapes: vi.fn(() => new Promise(() => {})) }))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const entry = readEntries(contest, readNationalRace(87528, senate)).find(
	(candidate) => candidate.state.key === 'ga',
)

if (entry === undefined) throw new Error('The fixture has no Georgia race.')

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(countyShapes('13')) as MapFeatureCollection

describe('RaceDetail', () => {
	it('stops the pulse of the county map when the race does not load', () => {
		/** The regions of the map of a race that has not loaded draw, and pulse. */
		const pulses = (error: RaceError | null) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(RaceDetail, {
						entry,
						race: undefined,
						error,
						onCounty: () => {},
						view: 'counties',
						onViewChange: () => {},
						shapes,
						CountyMap,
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

		expect(pulses(null)).toBe(true)

		expect(pulses({ onRetry: () => {}, retrying: false })).toBe(false)
	})

	it('disables the search of the counties when the race does not load', () => {
		/** The search takes no text once the read of the race failed. */
		const disabled = (error: RaceError | null) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(RaceDetail, {
						entry,
						race: undefined,
						error,
						onCounty: () => {},
						view: 'counties',
						onViewChange: () => {},
						shapes,
						CountyMap,
					}),
				}),
			)

			const search = screen.getByRole<HTMLInputElement>('combobox', { name: 'Search counties' })

			const state = search.disabled

			view.unmount()

			return state
		}

		expect(disabled(null)).toBe(false)

		expect(disabled({ onRetry: () => {}, retrying: false })).toBe(true)
	})

	it('names the first round with no day when civicAPI gives none', () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RaceDetail, {
					entry: { ...entry, firstRound: { day: null, candidates: entry.candidates } },
					race: undefined,
					error: null,
					onCounty: () => {},
					view: 'overview',
					onViewChange: () => {},
					shapes,
					CountyMap,
				}),
			}),
		)

		expect(screen.getByRole('button', { name: 'First round' })).toBeInTheDocument()
	})
})
