import { beforeEach, expect, it, vi } from 'vitest'
import { GET as calls } from '../../app/api/elections/[year]/[country]/[election]/calls/route'
import { GET as map } from '../../app/api/elections/[year]/[country]/[election]/maps/[region]/[office]/route'
import { GET as detail } from '../../app/api/elections/[year]/[country]/[election]/races/[id]/route'
import { GET as races } from '../../app/api/elections/[year]/[country]/[election]/races/route'
import { GET as county } from '../../app/api/elections/[year]/[country]/[election]/regions/[region]/[subregion]/route'
import { US_READER } from '../countries/us/reader'
import { CivicUnavailable } from '../server/civic'
import { nationalRace, race } from '../server/races'
import { subregionNames } from '../server/subregion-names'
import { subregionRows } from '../utilities/results'
import gaSenate from './fixtures/ga-senate.json'
import house from './fixtures/house.json'
import senate from './fixtures/senate.json'

vi.mock('../server/races', () => ({
	race: vi.fn(),
	nationalRace: vi.fn(),
	specialElectionIds: async () => new Set(),
}))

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

	expect(Number(response.headers.get('X-Elections-Read-At'))).toBeGreaterThan(0)

	expect(await response.json()).toEqual(subregionRows('us', georgia.subregions))

	expect(nationalRace).toHaveBeenCalledOnce()

	expect(race).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ raceId: 87087 }))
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

it.each([
	['the overview', calls],
	['a map', map],
	['the search', races],
	['a race', detail],
] as const)(
	'starts no reads for %s if the browser already cancelled the request',
	async (_, read) => {
		const cancelled = new Request(request, { signal: AbortSignal.abort() })
		const route = { ...params, region: 'ga', office: 'senate', id: '87087' }

		await expect(read(cancelled, { params: Promise.resolve(route) })).rejects.toMatchObject({
			name: 'AbortError',
		})

		expect(nationalRace).not.toHaveBeenCalled()

		expect(race).not.toHaveBeenCalled()
	},
)

it('skips the search response if the browser cancels during the national read', async () => {
	const controller = new AbortController()

	vi.mocked(nationalRace).mockImplementationOnce(async () => {
		controller.abort()

		return senateResult
	})

	const pending = new Request(request, { signal: controller.signal })

	await expect(races(pending, { params: Promise.resolve(params) })).rejects.toMatchObject({
		name: 'AbortError',
	})
})

it.each([
	['a race', detail],
	['a single-race map', map],
] as const)(
	'skips the response for %s if the browser cancels during the last read',
	async (_, read) => {
		const controller = new AbortController()
		const pending = new Request(request, { signal: controller.signal })

		vi.mocked(race).mockImplementationOnce(async () => {
			controller.abort()

			return georgia
		})

		const route = { ...params, region: 'ga', office: 'senate', id: '87087' }

		await expect(read(pending, { params: Promise.resolve(route) })).rejects.toMatchObject({
			name: 'AbortError',
		})

		expect(race).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ raceId: 87087 }))
	},
)

it.each(['x', '0', '-1', '87087.5', '87087.0', '87087e0', '0x1542f', '9007199254740992'])(
	'rejects race ID %s before any result read',
	async (id) => {
		const response = await detail(request, { params: Promise.resolve({ ...params, id }) })

		expect(response.status).toBe(404)

		expect(await response.json()).toEqual({ message: 'Unknown race' })

		expect(nationalRace).not.toHaveBeenCalled()

		expect(race).not.toHaveBeenCalled()
	},
)

it('accepts a decimal race ID with a leading zero', async () => {
	const response = await detail(request, { params: Promise.resolve({ ...params, id: '087087' }) })

	expect(response.status).toBe(200)

	expect(race).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ raceId: 87087 }))
})

it('skips race detail if the browser cancels while the route checks the race ID', async () => {
	const controller = new AbortController()
	const pending = new Request(request, { signal: controller.signal })

	vi.mocked(nationalRace).mockImplementationOnce(async () => {
		controller.abort()

		return senateResult
	})

	await expect(
		detail(pending, { params: Promise.resolve({ ...params, id: '87087' }) }),
	).rejects.toMatchObject({ name: 'AbortError' })

	expect(nationalRace).toHaveBeenCalled()

	expect(race).not.toHaveBeenCalled()
})

function readCounty(subregion = '13121', signal?: AbortSignal) {
	return county(new Request(request, { signal }), {
		params: Promise.resolve({ ...params, region: 'ga', subregion }),
	})
}

it('checks the county against its state before reading the election', async () => {
	const response = await readCounty('48201')

	expect(response.status).toBe(404)

	expect(nationalRace).not.toHaveBeenCalled()

	expect(race).not.toHaveBeenCalled()
})

it('limits county reads and keeps a late Senate answer before both House districts', async () => {
	let pending = 0
	let peak = 0

	vi.mocked(race).mockImplementation(async ({ raceId: id }) => {
		pending += 1
		peak = Math.max(peak, pending)

		await Promise.resolve()

		if (id === 87087) await Promise.resolve()

		pending -= 1

		return [87087, 87073, 87086].includes(id) ? georgia : { ...georgia, subregions: [] }
	})

	const response = await readCounty()

	expect(peak).toBe(8)

	expect(race).toHaveBeenCalledTimes(15)

	expect(await response.json()).toMatchObject({
		name: 'Fulton',
		races: [{ raceId: 87087 }, { raceId: 87073 }, { raceId: 87086 }],
	})
})

it('starts no reads for a county request that was already cancelled', async () => {
	await expect(readCounty('13121', AbortSignal.abort())).rejects.toMatchObject({
		name: 'AbortError',
	})

	expect(nationalRace).not.toHaveBeenCalled()

	expect(race).not.toHaveBeenCalled()
})

it('stops starting county reads when the browser cancels the request', async () => {
	const controller = new AbortController()

	vi.mocked(race).mockImplementationOnce(async () => {
		controller.abort()

		return georgia
	})

	await expect(readCounty('13121', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })

	expect(race).toHaveBeenCalledOnce()
})

it('rejects a failed district without starting all the remaining county reads', async () => {
	vi.mocked(race)
		.mockResolvedValueOnce(georgia)
		.mockRejectedValueOnce(new CivicUnavailable('No answer.'))

	await expect(readCounty()).rejects.toThrow(CivicUnavailable)

	expect(vi.mocked(race).mock.calls.length).toBeLessThan(15)
})
