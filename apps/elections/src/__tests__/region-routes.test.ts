import { expect, it, vi } from 'vitest'
import { GET as readResults } from '../../app/api/elections/[year]/[country]/[election]/regions/[region]/[subregion]/route'
import { GET as readShapes } from '../../app/api/regions/[country]/[region]/shapes/route'
import { GET as readSubregions } from '../../app/api/regions/[country]/route'
import { subregions } from '../server/subregions'

vi.mock('../server/results', () => ({ electionResults: vi.fn(async () => []) }))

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

	expect(await (await read({ subregion: '13121' })).json()).toEqual({
		id: '13121',
		name: 'Fulton',
		races: [],
	})

	const missing = [
		{ subregion: '48201' },
		{ region: 'zz', subregion: '13121' },
		{ election: 'none', subregion: '13121' },
	]

	const statuses = await Promise.all(missing.map(async (params) => (await read(params)).status))

	expect(statuses).toEqual([404, 404, 404])
})
