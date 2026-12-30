import { beforeEach, expect, it, vi } from 'vitest'
import { GET as calls } from '../../app/api/elections/[year]/[country]/[election]/calls/route'
import { GET as map } from '../../app/api/elections/[year]/[country]/[election]/maps/[region]/[office]/route'
import { US_READER } from '../countries/us/reader'
import { CivicUnavailable } from '../server/civic'
import { nationalRace, race } from '../server/races'
import { subregionNames } from '../server/subregion-names'
import { subregionRows } from '../utilities/results'
import gaSenate from './fixtures/ga-senate.json'
import house from './fixtures/house.json'
import senate from './fixtures/senate.json'

vi.mock('../server/races', () => ({ race: vi.fn(), nationalRace: vi.fn() }))

const request = new Request('http://localhost')
const params = { year: '2026', country: 'us', election: 'midterms' }
const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))
const senateResult = US_READER.readNationalRace(87528, senate, [])
const houseResult = US_READER.readNationalRace(87524, house, [])

function readMap(office: string, region = 'ga') {
	return map(request, { params: Promise.resolve({ ...params, office, region }) })
}

beforeEach(() => {
	vi.mocked(race).mockReset().mockResolvedValue(georgia)
	vi.mocked(nationalRace)
		.mockReset()
		.mockImplementation(async (id) => {
			if (id === 87524) return houseResult

			return id === 87528 ? senateResult : { ...senateResult, id, regions: [] }
		})
})

it('reads one office and only the race of the requested state for its map', async () => {
	const response = await readMap('senate')

	expect(await response.json()).toEqual(subregionRows('us', georgia.subregions))

	expect(nationalRace).toHaveBeenCalledOnce()

	expect(race).toHaveBeenCalledExactlyOnceWith(87087)
})

it('rejects a missing district instead of returning a partial county map', async () => {
	vi.mocked(race).mockRejectedValueOnce(new CivicUnavailable('No answer.'))

	await expect(readMap('house')).rejects.toThrow(CivicUnavailable)

	expect(vi.mocked(race).mock.calls.length).toBeLessThan(14)
})

it('rejects unknown offices, places and unsupported call lists before any read', async () => {
	expect((await readMap('other')).status).toBe(404)

	expect((await readMap('house', 'zz')).status).toBe(404)

	for (const country of ['nz', 'br', 'zz']) {
		expect(
			(
				await calls(request, {
					params: Promise.resolve({ ...params, country, election: 'general' }),
				})
			).status,
		).toBe(404)
	}

	expect(nationalRace).not.toHaveBeenCalled()

	expect(race).not.toHaveBeenCalled()
})

it('reads no detail for an office without a race in the state', async () => {
	expect((await readMap('senate', 'ca')).status).toBe(404)

	expect(race).not.toHaveBeenCalled()
})

it('serves the remaining calls when one read fails', async () => {
	vi.mocked(race).mockRejectedValueOnce(new CivicUnavailable('No answer.'))
	vi.mocked(race).mockResolvedValue({
		...georgia,
		calledAt: { at: '2026-11-06T02:00:00.000Z', locale: 'en', text: 'Nov 6' },
	})

	const response = await calls(request, { params: Promise.resolve(params) })

	const latest = await response.json()

	expect(latest.incomplete).toBe(true)

	expect(latest.calls).toHaveLength(5)
})

it('skips detail reads if the election is no longer live', async () => {
	vi.mocked(nationalRace).mockResolvedValue({ ...senateResult, regions: [] })

	const response = await calls(request, { params: Promise.resolve(params) })

	expect(await response.json()).toBeNull()

	expect(race).not.toHaveBeenCalled()
})

it('starts no more districts after the browser cancels a map', async () => {
	const controller = new AbortController()
	const cancelled = new Request(request, { signal: controller.signal })

	vi.mocked(race).mockImplementationOnce(async () => {
		controller.abort()

		return georgia
	})

	await expect(
		map(cancelled, { params: Promise.resolve({ ...params, region: 'ga', office: 'house' }) }),
	).rejects.toMatchObject({ name: 'AbortError' })

	expect(race).toHaveBeenCalledOnce()
})

it('reads no call times after the browser cancels the overview', async () => {
	const cancelled = new Request(request, { signal: AbortSignal.abort() })

	await expect(calls(cancelled, { params: Promise.resolve(params) })).rejects.toMatchObject({
		name: 'AbortError',
	})

	expect(race).not.toHaveBeenCalled()
})
