import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { GET as detail } from '../../app/api/elections/[year]/[country]/[election]/races/[id]/route'
import { findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { nationalRace, race } from '../server/races'
import acre from './fixtures/br-ac-governor-runoff.json'
import matoGrosso from './fixtures/br-mt-senate.json'
import brazilSenate from './fixtures/br-senate.json'
import gaSixth from './fixtures/ga-06.json'
import gaSenate from './fixtures/ga-senate.json'
import governors from './fixtures/governors.json'
import house from './fixtures/house.json'
import runoff from './fixtures/la-05-runoff.json'
import sixth from './fixtures/la-06-runoff.json'
import search from './fixtures/runoff-search.json'
import senate from './fixtures/senate.json'
import { makeStateEntry } from './fixtures/state-entry'

// Next keeps the shortest life of all the `cacheLife` calls in one cache scope.
// Check each cache separately for races with a runoff.
const cacheLife = vi.hoisted(() => vi.fn())

vi.mock('next/cache', () => ({ cacheLife }))

/** Stubs the answer of civicAPI. */
function stubCivic(answer: typeof fetch) {
	const fetch = vi.fn(answer)

	vi.stubGlobal('fetch', fetch)

	return fetch
}

// Each failure warns once, so that the build log names each race that it leaves out.
const warn = vi.fn()

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(warn)
})

afterEach(() => {
	vi.unstubAllGlobals()

	vi.restoreAllMocks()

	warn.mockReset()

	cacheLife.mockReset()
})

/** One district so the cache assertions cover one read of each round and one search. */
function stubDistrict(answer: () => Response) {
	const first = { ...house, region_results: { 'la-05': house.region_results['la-05'] } }
	stubCivic(async (url) => {
		if (String(url).includes('/race/search'))
			return Response.json({ count: search.length, races: search })

		return String(url).endsWith('/192000') ? answer() : Response.json(first)
	})
}

function stubState(
	key: string,
	aggregate: typeof senate | typeof governors,
	row: typeof senate.region_results.la | typeof governors.region_results.ma,
	answer: unknown,
	district: string | null = null,
) {
	const candidates = row.candidates
		.slice(0, 2)
		.map((candidate) => ({ ...candidate, advanced: true }))
	const first = { ...aggregate, region_results: { [key]: { ...row, candidates } } }
	const match = {
		id: 192000,
		type: aggregate.election_type,
		country: 'US',
		province: key,
		district,
		election_name: 'State Runoff',
		election_date: runoff.election_date,
		candidates,
	}
	stubCivic(async (url) => {
		if (String(url).includes('/race/search')) return Response.json({ count: 1, races: [match] })

		return Response.json(String(url).endsWith('/192000') ? answer : first)
	})
}

describe('nationalRace', () => {
	it('requests no result for an aggregate outside the registry', async () => {
		const fetch = stubCivic(async () => Response.json(senate))

		await expect(nationalRace(1, 'us', 'US Senate')).rejects.toThrow(
			'Race 1 has no election in the registry.',
		)

		expect(fetch).not.toHaveBeenCalled()
	})

	it.each(['2026-11', '2026-02-29'])(
		'rejects a first round date of %s in the registry',
		async (date) => {
			const election = findElection('2026', 'us', 'midterms')

			if (!election) throw new Error('Missing midterms.')

			const saved = election.date
			const fetch = stubCivic(async () => Response.json(senate))

			onTestFinished(() => {
				election.date = saved
			})

			election.date = date

			await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow('invalid election date')

			expect(fetch).not.toHaveBeenCalled()
		},
	)

	it.each([undefined, '2026-11-03', '2026-11-02', '2026-12', '2026-12-32', '2027-02-29'])(
		'rejects an invalid date of %s for a runoff detail',
		async (date) => {
			const fetch = stubCivic(async () => Response.json(runoff))

			await expect(
				race({
					...makeStateEntry(192000, 'us', 'la', 'house'),
					district: '05',
					firstRound: { runoffDate: date },
				}),
			).rejects.toThrow('needs a later runoff date')

			expect(fetch).not.toHaveBeenCalled()
		},
	)

	it('rejects another country before it requests the state races of the aggregate', async () => {
		const fetch = stubCivic(async () => Response.json(brazilSenate))

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'Race 87528 names country br instead of us.',
		)

		expect(fetch).toHaveBeenCalledOnce()

		expect(cacheLife).not.toHaveBeenCalled()
	})

	it('keeps a national race for hours once each race is called at 99.9% reporting', async () => {
		const regions = Object.entries(senate.region_results).map(([key, region]) => [
			key,
			{
				...region,
				percent_reporting: 99.9,
				candidates: region.candidates.map((candidate, index) => ({
					...candidate,
					winner: index === 0,
				})),
			},
		])

		stubCivic(async () => Response.json({ ...senate, region_results: Object.fromEntries(regions) }))

		await nationalRace(87528, 'us', 'US Senate')

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('hours')
	})

	it('reads a national race, and the cache keeps it while the count goes on', async () => {
		stubCivic(async () => Response.json(senate))

		const read = await nationalRace(87528, 'us', 'US Senate')

		expect(read.regions.length).toBeGreaterThan(0)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('minutes')

		expect(warn).not.toHaveBeenCalled()
	})

	it.each(['2024-11-03T05:00:00Z', '2026-12-12T05:00:00Z', '2026-11-03Tbad', null, undefined])(
		'rejects an aggregate with the election date %s',
		async (election_date) => {
			stubCivic(async () => Response.json({ ...senate, election_date }))

			await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
				'Race 87528 must have election_date 2026-11-03.',
			)

			expect(cacheLife).not.toHaveBeenCalled()
		},
	)

	it.each(['2026-11-03', '2026-11-02T22:30:00-05:00'])(
		'accepts the expected UTC day for %s',
		async (election_date) => {
			stubCivic(async () => Response.json({ ...senate, election_date }))

			const read = await nationalRace(87528, 'us', 'US Senate')

			expect(read.day?.text).toBe('November 3')
		},
	)

	it('rejects the first round date for a district runoff', async () => {
		const answer = { ...runoff, election_date: house.election_date }

		stubDistrict(() => Response.json(answer))

		await expect(nationalRace(87524, 'us', 'House of Representatives')).rejects.toThrow(
			'Race 192000 must have election_date 2026-12-12.',
		)
	})

	it('takes the result of a region from its runoff', async () => {
		stubDistrict(() => Response.json(runoff))

		const read = await nationalRace(87524, 'us', 'House of Representatives')

		expect(read.regions.find((region) => region.key === 'la-05')?.raceId).toBe(192000)

		expect(cacheLife.mock.calls).toEqual([['hours'], ['minutes'], ['hours']])
	})

	it.each([
		['another district in the same state', sixth],
		['a municipality', { ...runoff, municipality: 'Monroe' }],
		['a list instead of a state code', { ...runoff, province: ['LA'] }],
		['an invalid state prefix', { ...runoff, province: 'BR-LA' }],
		['no district', { ...runoff, district: null }],
		['a different state for the same district', { ...runoff, province: 'GA' }],
		['a district with an extra segment', { ...runoff, district: 'LA-05-extra' }],
	])('rejects a House runoff with %s', async (_, answer) => {
		stubDistrict(() => Response.json(answer))

		await expect(nationalRace(87524, 'us', 'House of Representatives')).rejects.toThrow(
			'Runoff 192000 does not match region la-05.',
		)

		expect(cacheLife.mock.calls).toEqual([['hours'], ['minutes']])
	})

	it('rejects the wrong office for the right runoff district', async () => {
		const answer = { ...runoff, election_type: 'US Senate' }

		stubDistrict(() => Response.json(answer))

		await expect(nationalRace(87524, 'us', 'House of Representatives')).rejects.toThrow(
			'Race 192000 must have election_type House of Representatives.',
		)

		expect(cacheLife.mock.calls).toEqual([['hours'], ['minutes']])
	})

	it('accepts a state runoff that repeats its state as the district', async () => {
		const row = senate.region_results.la
		const answer = {
			...runoff,
			election_type: 'US Senate',
			district: 'LA',
			candidates: row.candidates.slice(0, 2),
			region_results: {},
		}

		stubState('la', senate, row, answer, 'LA')

		const read = await nationalRace(87528, 'us', 'US Senate')

		expect(read.regions[0]).toMatchObject({ key: 'la', raceId: 192000 })
	})

	it('rejects a state runoff that names a district', async () => {
		stubState('la', senate, senate.region_results.la, runoff)

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'Runoff 192000 does not match region la.',
		)
	})

	it('distinguishes Maranhão from Massachusetts when both use ma', async () => {
		const brazil = { ...acre, province: 'BR-MA', region_results: {} }

		stubState('ma', governors, governors.region_results.ma, brazil)

		await expect(nationalRace(87535, 'us', 'Governor')).rejects.toThrow(
			'Runoff 192000 does not match the country of race 87535.',
		)
	})

	// Without the runoff, the national race would show the first round as the result.
	it('throws when a runoff has no answer, and the cache keeps it for seconds', async () => {
		stubDistrict(() => new Response('', { status: 503 }))

		const message = 'civicAPI answered 503 for race 192000. Race 87524 needs it for a runoff.'

		await expect(nationalRace(87524, 'us', 'House of Representatives')).rejects.toThrow(message)

		expect(cacheLife.mock.calls).toEqual([['hours'], ['minutes'], ['seconds']])

		expect(warn).toHaveBeenCalledExactlyOnceWith(message)
	})

	// A prerender leaves out an entry with a short life, so an outage of
	// civicAPI does not fail the build, and the static shell keeps no failure.
	it('throws an answer that is not OK, and the cache keeps it for seconds', async () => {
		stubCivic(async () => new Response(null, { status: 522 }))

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'civicAPI answered 522 for race 87528.',
		)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('seconds')
	})

	it('throws when civicAPI does not answer, with the cause, and warns once', async () => {
		stubCivic(() =>
			Promise.reject(
				new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED 1.2.3.4:443') }),
			),
		)

		const message =
			'civicAPI did not answer for race 87528 (Error: connect ECONNREFUSED 1.2.3.4:443).'

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(message)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('seconds')

		expect(warn).toHaveBeenCalledExactlyOnceWith(message)
	})

	// civicAPI has more than one address. When each one fails, the cause is an
	// `AggregateError` with no message.
	it('names the failure of each address when civicAPI does not answer on any', async () => {
		const cause = new AggregateError([
			new Error('connect ECONNREFUSED 1.2.3.4:443'),
			new Error('connect ECONNREFUSED 1.2.3.5:443'),
		])

		stubCivic(() => Promise.reject(new TypeError('fetch failed', { cause })))

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'civicAPI did not answer for race 87528 (Error: connect ECONNREFUSED 1.2.3.4:443, Error: connect ECONNREFUSED 1.2.3.5:443).',
		)
	})

	// A late answer must fail before the 54 s that a prerender gives a cache
	// fill. Fake timers do not reach the timer of `AbortSignal.timeout`, so the
	// case aborts the signal itself.
	it('throws when civicAPI answers late, before the prerender times out', async () => {
		const deadline = new AbortController()

		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)

		stubCivic(
			(_url, init) =>
				new Promise((_resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				}),
		)

		const read = nationalRace(87528, 'us', 'US Senate')

		deadline.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

		await expect(read).rejects.toThrow(
			'civicAPI did not answer for race 87528 (TimeoutError: The operation was aborted due to timeout).',
		)

		expect(timeout.mock.calls[0]?.[0]).toBeLessThan(54_000)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('seconds')
	})

	it('throws when the body of an OK answer breaks off, and the cache keeps it for seconds', async () => {
		stubCivic(async () => {
			const body = new ReadableStream({
				pull(controller) {
					controller.error(new TypeError('terminated'))
				},
			})

			return new Response(body, { status: 200 })
		})

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'civicAPI broke off the answer for race 87528 (TypeError: terminated).',
		)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('seconds')
	})
})

describe('the race detail route', () => {
	function read(id: number, answer: unknown) {
		const answers: Record<string, unknown> = {
			87524: house,
			87528: senate,
			87535: governors,
			192000: runoff,
			192001: sixth,
			[id]: answer,
		}

		stubCivic(async (url) =>
			String(url).includes('/race/search')
				? Response.json({ count: search.length, races: search })
				: Response.json(answers[String(url).split('/').at(-1) ?? '']),
		)

		const params = { year: '2026', country: 'us', election: 'midterms', id: String(id) }

		return detail(new Request('http://localhost'), { params: Promise.resolve(params) })
	}

	it.each([
		['another state', 87087, { ...gaSenate, province: 'AL', region_results: {} }],
		['a municipality in a statewide race', 87087, { ...gaSenate, municipality: 'Atlanta' }],
		['a municipality in a district race', 87078, { ...gaSixth, municipality: 'Atlanta' }],
		['an empty municipality field', 87078, { ...gaSixth, municipality: '' }],
		['a district for a statewide race', 87087, gaSixth],
		['the state as the district of a district race', 87078, { ...gaSixth, district: 'GA' }],
		['another district', 87078, { ...gaSixth, district: 'GA-05' }],
		['no district', 87078, gaSenate],
		['another country with the same state key', 87247, matoGrosso],
	] as const)('rejects a result for %s', async (_, id, answer) => {
		await expect(read(id, answer)).rejects.toThrow(`Race ${id} does not match`)
	})

	it.each([['Governor'], ['Federal Senate'], [undefined], [['US Senate']]])(
		'rejects the wrong office %j for the Georgia Senate race',
		async (election_type) => {
			await expect(read(87087, { ...gaSenate, election_type })).rejects.toThrow(
				'Race 87087 must have election_type US Senate.',
			)
		},
	)

	it('rejects a Senate detail from an earlier election', async () => {
		await expect(
			read(87087, { ...gaSenate, election_date: '2020-11-03T05:00:00Z' }),
		).rejects.toThrow('Race 87087 must have election_date 2026-11-03.')
	})

	it('keeps the runoff date when it reads the district detail', async () => {
		const response = await read(192000, runoff)

		expect(await response.json()).toMatchObject({ id: 192000 })
	})

	it('accepts a district result without the municipality field', async () => {
		const response = await read(87078, { ...gaSixth, municipality: undefined })

		expect(await response.json()).toMatchObject({ id: 87078 })
	})

	it('accepts a statewide race that repeats its state as the district', async () => {
		const response = await read(87087, { ...gaSenate, district: 'GA' })

		expect(await response.json()).toMatchObject({ id: 87087 })
	})

	it('accepts the full district code regardless of case', async () => {
		const response = await read(87078, { ...gaSixth, district: 'ga-06' })

		expect(await response.json()).toMatchObject({ id: 87078 })
	})
})

describe('race', () => {
	it('requests no detail for a declared office', async () => {
		const read = stubCivic(async () => Response.json(gaSenate))
		const entry = makeStateEntry(1, 'nz', 'auckland-central', 'house')

		await expect(race(entry)).rejects.toThrow('Race 1 has no civicAPI office.')

		expect(read).not.toHaveBeenCalled()
	})

	it('reads a race of a state with its counties', async () => {
		stubCivic(async () => Response.json(gaSenate))

		const read = await race(makeStateEntry(87087, 'us', 'ga', 'senate'))

		expect(read.subregions.length).toBeGreaterThan(0)

		expect(cacheLife).toHaveBeenCalledOnce()
	})

	it.each([['BR-GA'], ['US-extra-GA'], ['US-US-GA'], ['-GA'], [['GA']]])(
		'rejects the invalid province %j',
		async (province) => {
			stubCivic(async () => Response.json({ ...gaSenate, province }))

			await expect(race(makeStateEntry(87087, 'us', 'ga', 'senate'))).rejects.toThrow(
				'Race 87087 does not match region ga.',
			)

			expect(cacheLife).not.toHaveBeenCalled()
		},
	)

	it('rejects a US prefix on the state of Mato Grosso', async () => {
		stubCivic(async () => Response.json({ ...matoGrosso, province: 'US-MT' }))

		await expect(race(makeStateEntry(130908, 'br', 'mt', 'senate'))).rejects.toThrow(
			'Race 130908 does not match region mt.',
		)
	})

	it('accepts a prefix that matches the country regardless of case', async () => {
		stubCivic(async () => Response.json({ ...gaSenate, country: 'us', province: 'Us-Ga' }))

		expect(
			(await race(makeStateEntry(87087, 'us', 'ga', 'senate'))).subregions.length,
		).toBeGreaterThan(0)
	})

	it('rejects a list in place of a country code', async () => {
		stubCivic(async () => Response.json({ ...gaSenate, country: ['US'] }))

		await expect(race(makeStateEntry(87087, 'us', 'ga', 'senate'))).rejects.toThrow(
			'Race 87087 names no country of the app.',
		)
	})

	it('cancels the error body and keeps the status even if the cancel fails', async () => {
		const cancel = vi.fn().mockRejectedValue(new Error('The stream closed.'))

		stubCivic(async () => new Response(new ReadableStream({ cancel }), { status: 503 }))

		const read = race(makeStateEntry(87087, 'us', 'ga', 'senate'))

		await expect(read).rejects.toThrow(CivicUnavailable)

		await expect(read).rejects.toThrow('civicAPI answered 503 for race 87087.')

		expect(cancel).toHaveBeenCalledOnce()

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('seconds')
	})

	it('throws an answer of a country that the app does not have', async () => {
		stubCivic(async () => Response.json({ country: 'ZZ' }))

		await expect(race(makeStateEntry(87087, 'us', 'ga', 'senate'))).rejects.toThrow(
			'Race 87087 names no country of the app.',
		)

		await expect(nationalRace(87528, 'us', 'US Senate')).rejects.toThrow(
			'Race 87528 names no country of the app.',
		)

		expect(cacheLife).not.toHaveBeenCalled()
	})

	it('throws an OK answer that is not JSON', async () => {
		stubCivic(async () => new Response('<html>', { status: 200 }))

		await expect(race(makeStateEntry(87087, 'us', 'ga', 'senate'))).rejects.toMatchObject({
			name: 'SyntaxError',
			message: 'civicAPI returned invalid JSON for race 87087.',
			cause: expect.any(SyntaxError),
		})

		expect(cacheLife).not.toHaveBeenCalled()
	})
})
