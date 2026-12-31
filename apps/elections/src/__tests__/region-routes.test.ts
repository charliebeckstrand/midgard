import { expect, it, vi } from 'vitest'
import { GET as readRace } from '../../app/api/elections/[year]/[country]/[election]/races/[id]/route'
import { GET as readRaces } from '../../app/api/elections/[year]/[country]/[election]/races/route'
import { GET as readResults } from '../../app/api/elections/[year]/[country]/[election]/regions/[region]/[subregion]/route'
import { GET as readShapes } from '../../app/api/regions/[country]/[region]/shapes/route'
import { GET as readSubregions } from '../../app/api/regions/[country]/route'
import type { Election } from '../elections/registry'
import { race } from '../server/races'
import { electionResults } from '../server/results'
import * as shapes from '../server/subregion-shapes'
import * as places from '../server/subregions'

vi.mock('../server/results', () => ({
	electionResults: vi.fn(async () => []),
	findRaceEntry: vi.fn(async (_election: Election, id: number) =>
		id === 87087 ? { raceId: id } : undefined,
	),
	officeRaces: vi.fn(() => ['races']),
}))

vi.mock('../server/races', () => ({
	race: vi.fn(async ({ raceId }: { raceId: number }) => ({ id: raceId })),
}))

const request = new Request('http://localhost')

const georgia = { year: '2026', country: 'us', election: 'midterms', region: 'ga' }

it.each([
	['search outlines', readSubregions],
	['map shapes', readShapes],
] as const)(
	'skips %s if the browser cancels while the route awaits its params',
	async (_, read) => {
		const controller = new AbortController()
		const outlines = vi.spyOn(places, 'subregions')
		const geometry = vi.spyOn(shapes, 'subregionShapes')

		const pending = read(new Request(request, { signal: controller.signal }), {
			params: Promise.resolve({ country: 'br', region: 'mg' }),
		})

		controller.abort()

		await expect(pending).rejects.toMatchObject({ name: 'AbortError' })

		expect(outlines).not.toHaveBeenCalled()

		expect(geometry).not.toHaveBeenCalled()
	},
)

it('reuses the search JSON and gives each request a fresh response', async () => {
	const read = (country: string) =>
		readSubregions(request, { params: Promise.resolve({ country }) })

	const build = vi.spyOn(places, 'subregions')
	const first = await read('us')

	expect(build).toHaveBeenCalledExactlyOnceWith('us')

	expect(first.headers.get('Content-Type')).toBe('application/json')

	expect(first.headers.get('Cache-Control')).toBe('public, max-age=86400')

	const body = await first.text()

	expect(body).toBe(JSON.stringify(build.mock.results[0]?.value))

	expect(await (await read('nz')).json()).toEqual([])

	build.mockClear()

	expect(await (await read('us')).text()).toBe(body)

	expect(build).not.toHaveBeenCalled()
})

it('gives a 404 for a country the registry does not have', async () => {
	const response = await readSubregions(request, { params: Promise.resolve({ country: 'zz' }) })

	expect(response.status).toBe(404)

	expect(await response.json()).toEqual({ message: 'Unknown country' })
})

it('gives the shapes of the subregions of a region, and a 404 for a region that the country does not have', async () => {
	const read = (country: string, region: string) =>
		readShapes(request, { params: Promise.resolve({ country, region }) })

	const { features } = await (await read('us', 'ga')).json()

	expect(features).toHaveLength(159)

	expect((await read('us', 'zz')).status).toBe(404)

	expect((await read('zz', 'ga')).status).toBe(404)
})

it('gives the results of a county, and a 404 for an address that names none', async () => {
	const read = (params: Partial<typeof georgia> & { subregion: string }) =>
		readResults(request, { params: Promise.resolve({ ...georgia, ...params }) })

	const clock = vi.spyOn(Date, 'now').mockReturnValue(100)

	vi.mocked(electionResults).mockImplementationOnce(async () => {
		clock.mockReturnValue(200)

		return []
	})

	const response = await read({ subregion: '13121' })

	expect(Date.now()).toBe(200)

	expect(response.headers.get('X-Elections-Read-At')).toBe('100')

	expect(await response.json()).toEqual({
		id: '13121',
		name: 'Fulton',
		races: [],
	})

	const missing = [
		{ subregion: '48201' },
		{ region: 'zz', subregion: '13121' },
		{ election: 'none', subregion: '13121' },
	]

	const responses = await Promise.all(missing.map(read))

	expect(responses.map(({ status }) => status)).toEqual([404, 404, 404])

	for (const response of responses) {
		expect(Number(response.headers.get('X-Elections-Read-At'))).toBeGreaterThan(0)
	}
})

it('gives the races of an election, and a 404 for an election that the registry does not have', async () => {
	const read = (election: string) =>
		readRaces(request, { params: Promise.resolve({ ...georgia, election }) })

	expect(await (await read('midterms')).json()).toEqual(['races'])

	expect((await read('none')).status).toBe(404)
})

it('gives a race of an election, and a 404 for a race or an election that it does not know', async () => {
	const read = (election: string, id: string) =>
		readRace(request, { params: Promise.resolve({ ...georgia, election, id }) })

	const clock = vi.spyOn(Date, 'now').mockReturnValue(100)

	vi.mocked(race, { partial: true }).mockImplementationOnce(async ({ raceId: id }) => {
		clock.mockReturnValue(200)

		return { id }
	})

	const response = await read('midterms', '87087')

	expect(Date.now()).toBe(200)

	expect(response.headers.get('X-Elections-Read-At')).toBe('100')

	expect(await response.json()).toEqual({ id: 87087 })

	const missing = [read('midterms', '1'), read('midterms', 'x'), read('none', '87087')]

	expect((await Promise.all(missing)).map(({ status }) => status)).toEqual([404, 404, 404])
})
