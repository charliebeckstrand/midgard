import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement as h } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { RegionOfficeView } from '../components/election-views/region-views'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import type { OfficeMapSeed } from '../server/region'
import { subregionCollection } from '../server/subregion-shapes'
import { readEntries } from '../utilities/results'
import { deferred } from './fixtures/deferred'
import house from './fixtures/house.json'

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms/georgia/house',
	useSearchParams: () => new URLSearchParams(),
}))

it('streams all Georgia House cards before the county map', async () => {
	const election = findElection('2026', 'us', 'midterms')
	const contest = election && findContest(election, 'house')

	if (!election || !contest) throw new Error('Missing House election.')

	const national = US_READER.readNationalRace(87524, house, [])
	const entries = readEntries('us', contest, national).filter((entry) => entry.region.key === 'ga')
	const region = entries[0]?.region

	if (!region) throw new Error('Missing Georgia.')

	const late = deferred<OfficeMapSeed>()
	const onError = vi.fn()

	const stream = await renderToReadableStream(
		h(QueryClientProvider, {
			client: new QueryClient(),
			children: h(RegionOfficeView, {
				election,
				region,
				office: { contest, entries, updated: national.updated },
				aspect: 1,
				seed: { pending: late.promise },
			}),
		}),
		{ onError },
	)

	const reader = stream.getReader()
	const decoder = new TextDecoder()

	async function readUntil(marker?: string) {
		let html = ''

		while (!marker || !html.includes(marker)) {
			const { done, value } = await reader.read()

			if (done) break

			html += decoder.decode(value, { stream: true })
		}

		return html
	}

	// The footer follows the last card, even if React splits the shell into chunks.
	const shell = await readUntil('</footer>')

	late.resolve({
		shapes: subregionCollection(region),
		rows: { data: [{ id: '13121', winner: 'Democratic', detail: [] }], readAt: Date.now() },
	})

	const map = await readUntil()

	expect(onError).not.toHaveBeenCalled()

	expect(shell).toContain('aria-busy="true"')

	expect(shell.match(/District/g)).toHaveLength(14)

	expect(shell).not.toContain('data-slot="map-plot"')

	expect(map).toContain('data-slot="map-plot"')

	expect(map).toContain('data-slot="map-legend-box"')
})
