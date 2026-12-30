import { expect, it, vi } from 'vitest'
import { GET as readRace } from '../../app/api/elections/[year]/[country]/[election]/races/[id]/route'
import { GET as readRaces } from '../../app/api/elections/[year]/[country]/[election]/races/route'
import { GET as readResults } from '../../app/api/elections/[year]/[country]/[election]/regions/[region]/[subregion]/route'
import { GET as readShapes } from '../../app/api/regions/[country]/[region]/shapes/route'
import { GET as readSubregions } from '../../app/api/regions/[country]/route'
import type { Election } from '../elections/registry'
import { race } from '../server/races'
import { electionResults } from '../server/results'
import { subregions } from '../server/subregions'

vi.mock('../server/results', () => ({
	electionResults: vi.fn(async () => []),
	isKnownRace: vi.fn(async (_election: Election, id: number) => id === 87087),
	officeRaces: vi.fn(() => ['races']),
}))

vi.mock('../server/races', () => ({ race: vi.fn(async (id: number) => ({ id })) }))

const request = new Request('http://localhost')

const georgia = { year: '2026', country: 'us', election: 'midterms', region: 'ga' }

it('gives the subregions of a country, and a 404 for a country with none', async () => {
	const read = (country: string) =>
		readSubregions(request, { params: Promise.resolve({ country }) })

	expect(await (await read('us')).json()).toEqual(subregions('us'))

	expect((await read('zz')).status).toBe(404)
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

	vi.mocked(race, { partial: true }).mockImplementationOnce(async (id) => {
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
