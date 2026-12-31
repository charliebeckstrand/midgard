import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { race } from '../server/races'
import { officeMapSeed, regionOffices } from '../server/region'
import { readEntries } from '../utilities/results'
import { deferred } from './fixtures/deferred'
import house from './fixtures/house.json'

vi.mock('next/server', () => ({ connection: async () => undefined }))
vi.mock('../server/races', () => ({ race: vi.fn(async () => ({ subregions: [], updated: null })) }))

const election = findElection('2026', 'us', 'midterms')
const contest = election && findContest(election, 'house')
const georgia = findRegion('us', 'ga')

if (contest === undefined || georgia === undefined)
	throw new Error('The registry has no Georgia House.')

const national = US_READER.readNationalRace(87524, house, [])

const result = { contest, national, entries: readEntries('us', contest, national) }

describe('regionOffices', () => {
	it('builds all Georgia House cards from the national result without a district read', () => {
		const [office] = regionOffices([result], georgia)

		expect(office?.entries).toHaveLength(14)

		expect(race).not.toHaveBeenCalled()

		expect(office?.updated).toBe(national.updated)
	})
})

it('leaves a map of 853 municipalities to the browser without a detail read', async () => {
	const region = findRegion('br', 'mg')
	const [office] = regionOffices([result], georgia)

	if (!region || !office) throw new Error('Missing map fixture.')

	expect(await officeMapSeed(region, office)).toBeNull()

	expect(race).not.toHaveBeenCalled()
})

describe('the first paint of a district map', () => {
	const [office] = regionOffices([result], georgia)

	if (!office) throw new Error('Missing Georgia House.')

	it('includes a fast map and leaves no timer', async () => {
		vi.useFakeTimers()
		onTestFinished(() => {
			vi.useRealTimers()
		})

		const seed = await officeMapSeed(georgia, office)

		expect(seed).toHaveProperty('shapes.features.length', 159)

		expect(vi.getTimerCount()).toBe(0)
	})

	function holdRace() {
		vi.useFakeTimers()
		onTestFinished(() => {
			vi.useRealTimers()
		})

		const last = deferred<void>()

		const read = vi.mocked(race).getMockImplementation()

		if (!read) throw new Error('Missing race reader.')

		vi.mocked(race).mockImplementationOnce(async (entry) => {
			await last.promise

			return read(entry)
		})

		return last
	}

	it('waits for a single race even after the district deadline', async () => {
		const [entry] = office.entries

		if (!entry) throw new Error('Missing district.')

		const last = holdRace()

		const request = officeMapSeed(georgia, { ...office, entries: [entry] })

		await vi.advanceTimersByTimeAsync(201)

		last.resolve()

		expect(await request).toHaveProperty('shapes.features.length', 159)
	})

	it('lets the cards through after 200 ms and finishes the same district reads', async () => {
		const last = holdRace()

		const ready = vi.fn()
		const request = officeMapSeed(georgia, office).then((seed) => {
			ready()

			return seed
		})

		await vi.advanceTimersByTimeAsync(199)

		expect(ready).not.toHaveBeenCalled()

		await vi.advanceTimersByTimeAsync(1)

		expect(ready).toHaveBeenCalledOnce()

		const seed = await request

		if (!seed || !('pending' in seed)) throw new Error('Expected the pending map.')

		last.resolve()

		expect(await seed.pending).toHaveProperty('shapes.features.length', 159)

		expect(race).toHaveBeenCalledTimes(14)
	})

	it('keeps the browser retry when a district is unavailable', async () => {
		vi.mocked(race).mockRejectedValueOnce(new CivicUnavailable('Unavailable'))

		expect(await officeMapSeed(georgia, office)).toBeNull()
	})
})
