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
import { deferred } from './fixtures/deferred'
import house from './fixtures/house.json'
import fifth from './fixtures/la-05-runoff.json'
import sixth from './fixtures/la-06-runoff.json'
import search from './fixtures/runoff-search.json'
import senate from './fixtures/senate.json'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const districts = search.filter((row) => row.country === 'US')
const first = districts[0]
if (!first) throw new Error('Missing district.')

const ended = districts.map((row) => ({
	...row,
	percent_reporting: 99.9,
	candidates: row.candidates.map((candidate, index) => ({ ...candidate, winner: index === 0 })),
}))
const disputed = [...districts, { ...first, id: 234567 }]
const changed = districts.map((row) => (row.id === first.id ? { ...row, id: 234567 } : row))

function searchAnswer(races: readonly unknown[]) {
	return Response.json({ count: races.length, races })
}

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
			? searchAnswer(rows)
			: Response.json(answers[address.pathname.split('/').at(-1) ?? ''])
	})
	return reads
}

const read = () => nationalRace(87524, 'us', 'House of Representatives')

/** Give each case its own race id. A search without an answer simulates an outage. */
function makeSearch(id: number) {
	vi.spyOn(console, 'warn').mockImplementation(() => undefined)
	const national = US_READER.readNationalRace(id, house, [])
	const request = vi.fn(async () => new Response(null, { status: 503 }))
	vi.stubGlobal('fetch', request)

	function discover(rows?: readonly unknown[], race = national) {
		if (rows) request.mockResolvedValueOnce(searchAnswer(rows))
		return findRunoffs(race, 'us', 'House of Representatives', '2026-11-03')
	}

	function start() {
		const slow = deferred<Response>()
		request.mockReturnValueOnce(slow.promise)
		const pending = discover()

		return (rows: readonly unknown[]) => {
			slow.resolve(searchAnswer(rows))
			return pending
		}
	}

	return { national, discover, start }
}

async function makePackedDistrict() {
	const election = findElection('2026', 'us', 'midterms')
	const contest = election && findContest(election, 'house')

	if (!contest) throw new Error('Missing House.')

	const { entries } = await contestResult('us', contest)
	const [packed] = unpackOffices(packOffices([{ contest, entries }]))
	const entry = packed?.entries.find(({ raceId }) => raceId === 192000)

	if (!entry) throw new Error('Missing district.')

	return entry
}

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

	it('skips a local runoff that does not parse', async () => {
		const local = { ...first, id: 234567, type: 'Mayor', province: '', candidates: null }
		stub([local, ...districts])

		const result = await read()

		expect(result.regions.filter((race) => race.firstRound)).toHaveLength(2)
	})

	it('reads a statewide runoff without the district field', async () => {
		const row = senate.region_results.la
		const candidates = row.candidates.slice(0, 2)
		const race = US_READER.readNationalRace(
			99990,
			{
				...senate,
				region_results: {
					la: { ...row, candidates: candidates.map((item) => ({ ...item, advanced: true })) },
				},
			},
			[],
		)
		const match = { ...first, type: 'US Senate', district: undefined, candidates }
		vi.stubGlobal('fetch', async () => searchAnswer([match]))

		await expect(findRunoffs(race, 'us', 'US Senate', '2026-11-03')).resolves.toMatchObject([
			{ key: 'la' },
		])
	})

	it.each([
		['hours', 'each race has one runoff that is fully in and called', ended],
		[
			'minutes',
			'a runoff has no winner',
			ended.map((row) => (row.id === first.id ? { ...row, candidates: first.candidates } : row)),
		],
		[
			'minutes',
			'a runoff still counts',
			ended.map((row) => (row.id === first.id ? { ...row, percent_reporting: 40 } : row)),
		],
		['minutes', 'a race has no runoff yet', ended.slice(1)],
		['minutes', 'a race has two runoffs', [...ended, { ...ended[0], id: 234567 }]],
		[
			'minutes',
			'a runoff names other candidates',
			ended.map((row) => (row.id === first.id ? { ...row, candidates: [{ name: 'Other' }] } : row)),
		],
	])('keeps the search for %s while %s', async (life, _, rows) => {
		const { discover } = makeSearch(99991)
		vi.mocked(cacheLife).mockClear()
		await discover(rows).catch(() => undefined)

		expect(cacheLife).toHaveBeenNthCalledWith(1, life)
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

		stub(disputed)

		await expect(read()).rejects.toThrow(CivicUnavailable)

		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.includes('/search') ? new Response(null, { status: 503 }) : answer(url),
		)

		await expect(read()).rejects.toThrow(CivicUnavailable)
	})

	it('does not restore a match that a newer search disputed', async () => {
		const { national, start, discover } = makeSearch(99997)
		const finish = start()
		await expect(discover(disputed)).rejects.toThrow(CivicUnavailable)
		rememberRunoffs(national.id, await finish(districts))

		await expect(discover()).rejects.toThrow(CivicUnavailable)
	})

	it('keeps the newer runoff id when both searches find a match', async () => {
		const { national, start, discover } = makeSearch(99992)
		const finish = start()
		const matches = await discover(changed)
		rememberRunoffs(national.id, matches)
		rememberRunoffs(national.id, await finish(districts))

		await expect(discover()).resolves.toContainEqual(expect.objectContaining({ id: 234567 }))
	})

	it('does not remove the verified matches of a newer search', async () => {
		const { national, start, discover } = makeSearch(99996)
		const finish = start()
		const matches = await discover(districts)
		rememberRunoffs(national.id, matches)
		await expect(finish(disputed)).rejects.toThrow(CivicUnavailable)

		await expect(discover()).resolves.toEqual(matches)
	})

	it('lets a dispute invalidate matches that a later search reused during an outage', async () => {
		const { national, start, discover } = makeSearch(99995)
		const matches = await discover(districts)
		rememberRunoffs(national.id, matches)

		const finish = start()
		await expect(discover()).resolves.toEqual(matches)

		await expect(finish(disputed)).rejects.toThrow(CivicUnavailable)

		await expect(discover()).rejects.toThrow(CivicUnavailable)
	})

	it('can still verify a pending search if a later search gets no answer', async () => {
		const { national, start, discover } = makeSearch(99994)
		const finish = start()
		await expect(discover()).rejects.toThrow(CivicUnavailable)

		const matches = await finish(districts)
		rememberRunoffs(national.id, matches)
		await expect(discover()).resolves.toEqual(matches)
	})

	it('keeps a late match out of the fallback after the finalists are gone', async () => {
		const { national, start, discover } = makeSearch(99993)
		const finish = start()
		await expect(discover(undefined, { ...national, regions: [] })).resolves.toEqual([])
		rememberRunoffs(national.id, await finish(districts))

		await expect(discover()).rejects.toThrow(CivicUnavailable)
	})

	it('does not let a late response verify a replacement link', async () => {
		const { national, discover } = makeSearch(99998)
		const original = await discover(districts)
		const replacement = await discover(changed)
		expect(replacement).toContainEqual(expect.objectContaining({ id: 234567 }))

		// Only the earlier request finishes validating the details.
		rememberRunoffs(national.id, original)

		await expect(discover()).rejects.toThrow(CivicUnavailable)
	})

	it('retains the date of each district after the layout packs the entries', async () => {
		stub(districts)
		const entry = await makePackedDistrict()

		expect(entry.firstRound?.runoffDate).toBe('2026-12-12')

		await expect(race(entry)).resolves.toMatchObject({ id: 192000 })
	})

	it.each([
		[
			'a different finalist',
			fifth.candidates.map((row, index) => (index === 0 ? { ...row, name: 'Other' } : row)),
		],
		['a missing finalist', fifth.candidates.slice(1)],
		['a repeated finalist', fifth.candidates.map((row) => ({ ...row, name: 'Gabe Firment' }))],
	] as const)('rejects %s on a later read of the runoff', async (_, candidates) => {
		const detail = { ...fifth }
		const reads = stub(districts, { 192000: detail })
		const entry = await makePackedDistrict()
		const before = reads.length

		detail.candidates = candidates
		await expect(race(entry)).rejects.toThrow(/Race 192000 has different candidates/)

		expect(reads.slice(before).map((url) => url.pathname)).toEqual(['/api/v2/race/192000'])

		detail.candidates = fifth.candidates
		await expect(race(entry)).resolves.toMatchObject({ id: 192000 })
	})

	it('accepts a new leader and the same finalists after the names are folded', async () => {
		const detail = { ...fifth }
		stub(districts, { 192000: detail })
		const entry = await makePackedDistrict()

		detail.candidates = fifth.candidates.map((row, index) =>
			index === 0 ? { ...row, name: 'GABE.  FIRMENT' } : { ...row, votes: 90000 },
		)
		const result = await race(entry)

		expect(result.candidates[0]?.votes).toBe(90000)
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
