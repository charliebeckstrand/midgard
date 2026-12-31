import { cacheLife } from 'next/cache'
import { describe, expect, it, vi } from 'vitest'
import { BR_READER } from '../countries/br/reader'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { nationalRace, race } from '../server/races'
import { contestResult } from '../server/results'
import { findRunoffs, rememberRunoffs } from '../server/runoff-search'
import { packOffices, unpackOffices } from '../utilities/office-pack'
import president from './fixtures/br-president.json'
import house from './fixtures/house.json'
import fifth from './fixtures/la-05-runoff.json'
import sixth from './fixtures/la-06-runoff.json'
import search from './fixtures/runoff-search.json'
import senate from './fixtures/senate.json'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const districts = search.filter((row) => row.country === 'US')
const first = districts[0]
if (!first) throw new Error('Missing district.')

function stub(rows: readonly unknown[], overrides: Record<string, unknown> = {}) {
	const answers: Record<string, unknown> = {
		87524: house,
		192000: fifth,
		192001: sixth,
		...overrides,
	}
	const reads: URL[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		const address = new URL(url)
		reads.push(address)
		return address.pathname.endsWith('/search')
			? Response.json({ count: rows.length, races: rows })
			: Response.json(answers[address.pathname.split('/').at(-1) ?? ''])
	})
	return reads
}

const read = () => nationalRace(87524, 'us', 'House of Representatives')

describe('runoff discovery', () => {
	it('finds both districts from one search and keeps the first round', async () => {
		const reads = stub(districts)
		const result = await read()

		const searches = reads.filter((url) => url.searchParams.get('query') === 'Runoff')
		const params = searches[0]?.searchParams

		expect(searches).toHaveLength(1)

		expect(params?.get('country')).toBe('US')

		expect(params?.get('startDate')).toBe('2026-11-04')

		expect(params?.has('endDate')).toBe(false)

		expect(
			result.regions.filter((race) => race.firstRound).map(({ key, raceId }) => [key, raceId]),
		).toEqual([
			['la-05', 192000],
			['la-06', 192001],
		])
	})

	it('accepts a runoff more than 90 days after the first round', async () => {
		const date = '2027-06-01'
		const rows = districts.map((row) => (row.id === 192000 ? { ...row, election_date: date } : row))
		stub(rows, { 192000: { ...fifth, election_date: date } })

		const result = await read()
		const district = result.regions.find(({ key }) => key === 'la-05')

		expect(district?.firstRound?.runoffDate).toBe(date)
	})

	it.each([undefined, 'true'])(
		'rejects a missing or invalid advancement flag (%s)',
		async (advanced) => {
			const row = house.region_results['la-05']
			const candidates = row.candidates.map((candidate, index) =>
				index === 0 ? { ...candidate, advanced } : candidate,
			)
			stub(districts, { 87524: { ...house, region_results: { 'la-05': { ...row, candidates } } } })

			await expect(read()).rejects.toThrow(/advanced/)
		},
	)

	it('keeps an unresolved search out of the static shell', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		stub([])

		await expect(read()).rejects.toThrow(CivicUnavailable)

		expect(cacheLife).toHaveBeenLastCalledWith('seconds')
	})

	it('rejects a second match more than 90 days after the first round', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		stub([...districts, { ...first, id: 234567, election_date: '2027-06-01' }])

		await expect(read()).rejects.toThrow(CivicUnavailable)
	})

	it('does not reuse a disputed match during a later outage', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		stub(districts)
		await read()

		stub([...districts, { ...first, id: 234567 }])

		await expect(read()).rejects.toThrow(CivicUnavailable)

		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.includes('/search') ? new Response(null, { status: 503 }) : answer(url),
		)

		await expect(read()).rejects.toThrow(CivicUnavailable)
	})

	it('does not let a late response verify a replacement link', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		const national = US_READER.readNationalRace(99998, house, [])
		const discover = () => findRunoffs(national, 'us', 'House of Representatives', '2026-11-03')
		stub(districts)
		const original = await discover()

		stub(districts.map((row) => (row.id === first.id ? { ...row, id: 234567 } : row)))
		const replacement = await discover()
		expect(replacement).toContainEqual(expect.objectContaining({ id: 234567 }))

		// Only the earlier request finishes validating the details.
		rememberRunoffs(national.id, original)
		vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))

		await expect(discover()).rejects.toThrow(CivicUnavailable)
	})

	it('retains the date of each district after the layout packs the entries', async () => {
		const election = findElection('2026', 'us', 'midterms')
		const contest = election && findContest(election, 'house')

		if (!contest) throw new Error('Missing House.')

		stub(districts)

		const { entries } = await contestResult('us', contest)
		const [packed] = unpackOffices(packOffices([{ contest, entries }]))
		const entry = packed?.entries.find(({ raceId }) => raceId === 192000)

		if (!entry) throw new Error('Missing district.')

		expect(entry.firstRound?.runoffDate).toBe('2026-12-12')

		await expect(race(entry)).resolves.toMatchObject({ id: 192000 })
	})

	it.each<[string, Partial<(typeof districts)[number]>]>([
		['the wrong office', { type: 'Governor' }],
		['the wrong country', { country: 'BR' }],
		['the wrong state', { province: 'GA' }],
		['a district in the state field', { province: 'LA-05', district: null }],
		['a different district', { district: 'LA-09' }],
		['the first day', { election_date: '2026-11-03' }],
		['an invalid day', { election_date: '2026-11-31' }],
		['an earlier election', { election_date: '2026-11-02' }],
		['a different race', { election_name: 'Special election' }],
		['the wrong candidates', { candidates: [{ name: 'Other candidate' }] }],
	])('rejects a match for %s', async (_, change) => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		stub(districts.map((row) => (row.id === first.id ? { ...row, ...change } : row)))

		await expect(read()).rejects.toThrow(CivicUnavailable)
	})

	it('checks the finalists again in the race details', async () => {
		const candidates = fifth.candidates.map((candidate) => ({ ...candidate, name: 'Other' }))
		stub(districts, { 192000: { ...fifth, candidates } })

		await expect(read()).rejects.toThrow(/different candidates/)
	})

	it('does not need a search for a contest without finalists', async () => {
		const reads = stub([], { 87528: senate })

		await nationalRace(87528, 'us', 'US Senate')

		expect(reads.map((url) => url.pathname)).toEqual(['/api/v2/race/87528'])
	})

	it('rejects a failed search before the first match and reuses only verified links later', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)

		const cold = US_READER.readNationalRace(99999, house, [])
		vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))

		await expect(findRunoffs(cold, 'us', 'House of Representatives', '2026-11-03')).rejects.toThrow(
			CivicUnavailable,
		)

		stub(districts)
		await read()

		const open = {
			...fifth,
			candidates: fifth.candidates.map((candidate) => ({ ...candidate, winner: false })),
		}
		stub(districts, { 192000: open })
		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.includes('/search') ? new Response(null, { status: 503 }) : answer(url),
		)

		const result = await read()
		const district = result.regions.find(({ key }) => key === 'la-05')

		expect(district?.raceId).toBe(192000)

		expect(district?.candidates.some(({ winner }) => winner)).toBe(false)
	})

	it('distinguishes the presidential runoff from an overseas result with the same finalists', async () => {
		const national = BR_READER.readNationalRace(130870, president, [])
		const whole = search.find((row) => row.type === 'President')

		if (!whole) throw new Error('Missing President.')

		stub([...search, { ...whole, id: 164010, election_name: 'Brazil President Runoff - Bahrain' }])

		expect(await findRunoffs(national, 'br', 'President', '2026-10-04')).toMatchObject([
			{ id: 162819, key: null, date: '2026-10-25' },
		])
	})

	it('matches each pair of governor finalists even when their order changes', async () => {
		const regions = [
			{ key: 'ac', raceId: 130871, finalists: ['Mailza Assis Cameli', 'Alan Rick Miranda'] },
			{
				key: 'am',
				raceId: 130874,
				finalists: ['Omar Jose Abdelaziz', 'Maria do Carmo Seffair Lins de Albuquerque'],
			},
			{
				key: 'df',
				raceId: 130877,
				finalists: ['Celina Leao Hizim Ferreira', 'Leandro Antônio Grass Peixoto'],
			},
			{
				key: 'es',
				raceId: 130878,
				finalists: ['Lorenzo Silva de Pazolini', 'Ricardo de Rezende Ferraço'],
			},
			{
				key: 'rn',
				raceId: 130890,
				finalists: ['Allyson Leandro Bezerra Silva', 'Carlos Eduardo Xavier'],
			},
			{
				key: 'to',
				raceId: 130897,
				finalists: ['Maria Auxiliadora Seabra Rezende', 'Vicente Alves de Oliveira Júnior'],
			},
		].map((region) => ({ ...region, seats: 1, reporting: 99.9, firstRound: null, candidates: [] }))

		const national = {
			id: 131009,
			day: null,
			updated: '2026-10-05T19:17:36.060Z',
			parties: [],
			whole: null,
			regions,
		}
		stub(search)

		const matches = await findRunoffs(national, 'br', 'Governor', '2026-10-04')

		expect(matches.map(({ key, id }) => [key, id])).toEqual([
			['ac', 162820],
			['am', 162821],
			['df', 162822],
			['es', 162823],
			['rn', 162824],
			['to', 162826],
		])
	})
})
