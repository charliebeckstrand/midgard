// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import { RaceDetail, RaceFooter } from '../components/race-detail'
import { SubregionMap } from '../components/race-detail/subregion-map'
import type { ReadError } from '../components/retry-alert'
import { BR_READER } from '../countries/br/reader'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { subregionNames } from '../server/subregion-names'
import { subregionShapes } from '../server/subregion-shapes'
import { readEntries } from '../utilities/results'
import acreRunoff from './fixtures/br-ac-president-runoff.json'
import firstRound from './fixtures/br-president.json'
import gaSenate from './fixtures/ga-senate.json'
import senate from './fixtures/senate.json'

vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn(() => new Promise(() => {})) }))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const entry = readEntries('us', contest, US_READER.readNationalRace(87528, senate, [])).find(
	(candidate) => candidate.region.key === 'ga',
)

if (entry === undefined) throw new Error('The fixture has no Georgia race.')

/** The county shapes of Georgia, as the page reads them on the server. */
const shapes = JSON.parse(subregionShapes(entry.region)) as MapFeatureCollection

describe('RaceDetail', () => {
	it('stops the pulse of the county map when the race does not load', () => {
		/** The regions of the map of a race that has not loaded draw, and pulse. */
		const pulses = (error: ReadError | null) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(RaceDetail, {
						entry,
						race: undefined,
						error,
						query: '',
						onSubregion: () => {},
						view: 'map',
						onViewChange: () => {},
						shapes,
						SubregionMap,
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

	it('names the map of a district race with the office before the district', () => {
		const house = election && findContest(election, 'house')

		if (house === undefined) throw new Error('The registry has no 2026 House.')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RaceDetail, {
					entry: { ...entry, contest: house, district: '06' },
					race: US_READER.readRace(87087, gaSenate, '13', subregionNames('us')),
					error: null,
					query: '',
					onSubregion: () => {},
					view: 'map',
					onViewChange: () => {},
					shapes,
					SubregionMap,
				}),
			}),
		)

		expect(
			document.querySelector('[aria-label="Georgia House 6th District results by county"]'),
		).not.toBeNull()
	})

	it('has no row for a poll or call time that the race does not give', () => {
		const race = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

		const time = { at: '2026-11-04T02:00:00Z', locale: 'en', text: 'Nov 3' }

		const terms = (times: Pick<typeof race, 'pollsClose' | 'calledAt'>) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(RaceDetail, {
						entry,
						race: { ...race, ...times },
						error: null,
						query: '',
						onSubregion: () => {},
						view: 'overview',
						onViewChange: () => {},
						shapes,
						SubregionMap,
					}),
				}),
			)

			const found = screen.queryAllByRole('term').map((term) => term.textContent)

			view.unmount()

			return found
		}

		expect(terms({ pollsClose: null, calledAt: time })).toEqual(['Called'])

		expect(terms({ pollsClose: null, calledAt: null })).toEqual([])
	})

	it('does not call the part of a race for the whole country before that race', () => {
		const brazil = findElection('2026', 'br', 'general')

		const president = brazil && findContest(brazil, 'president')

		if (president === undefined) throw new Error('The registry has no president.')

		// The first round, which is not called.
		const national = BR_READER.readNationalRace(130870, firstRound, [])

		const [acre] = readEntries('br', president, national)

		if (acre === undefined) throw new Error('The fixture has no part of Acre.')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RaceFooter, {
					entry: acre,
					race: BR_READER.readRace(162829, acreRunoff, '12', subregionNames('br')),
				}),
			}),
		)

		expect(screen.getByLabelText('Not called')).toBeInTheDocument()

		expect(screen.queryByLabelText('Called')).toBeNull()
	})

	it('names the first round with no day when civicAPI gives none', () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RaceDetail, {
					entry: { ...entry, firstRound: { day: null, candidates: entry.candidates } },
					race: undefined,
					error: null,
					query: '',
					onSubregion: () => {},
					view: 'overview',
					onViewChange: () => {},
					shapes,
					SubregionMap,
				}),
			}),
		)

		expect(screen.getByRole('button', { name: 'First round' })).toBeInTheDocument()
	})

	it('shows the times of a race only in a country that has them', () => {
		const shows = (region: typeof entry.region) => {
			const view = render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(RaceDetail, {
						entry: { ...entry, region, called: true },
						race: undefined,
						error: null,
						query: '',
						onSubregion: () => {},
						view: 'overview',
						onViewChange: () => {},
						shapes,
						SubregionMap,
					}),
				}),
			)

			const terms = ['Polls closed', 'Called'].filter((term) => screen.queryByText(term) !== null)

			view.unmount()

			return terms
		}

		const bahia = findRegion('br', 'ba')

		if (bahia === undefined) throw new Error('Brazil has no state ba.')

		expect(shows(entry.region)).toEqual(['Polls closed', 'Called'])

		expect(shows(bahia)).toEqual([])
	})
})
