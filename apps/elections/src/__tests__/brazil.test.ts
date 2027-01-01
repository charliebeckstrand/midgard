import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COUNTRIES } from '../countries'
import { COUNTRY_ATLASES } from '../countries/atlases'
import { BR_READER } from '../countries/br/reader'
import { findRegion, findRegionBySlug } from '../elections/regions'
import type { Contest } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { nationalRace, race } from '../server/races'
import { CivicShapeError } from '../server/readers/fields'
import { contestResult } from '../server/results'
import { subregionNames } from '../server/subregion-names'
import { subregions } from '../server/subregions'
import type { Race } from '../types'
import { atlasFeatures } from '../utilities/atlas-shapes'
import { previewDescription } from '../utilities/preview'
import { isCalled, isCounting, winningCandidates } from '../utilities/race-math'
import { raceWinner } from '../utilities/results'
import acreGovernor from './fixtures/br-ac-governor.json'
import acreRunoff from './fixtures/br-ac-governor-runoff.json'
import governors from './fixtures/br-governors.json'
import matoGrossoSenate from './fixtures/br-mt-senate.json'
import rioGovernor from './fixtures/br-rj-governor.json'
import senate from './fixtures/br-senate.json'
import saoPauloSenate from './fixtures/br-sp-senate.json'
import search from './fixtures/runoff-search.json'
import usSenate from './fixtures/senate.json'
import { makeStateEntry } from './fixtures/state-entry'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

/** The answer of civicAPI to each race, by its id. */
const ANSWERS: Record<string, unknown> = {
	130871: acreGovernor,
	130889: rioGovernor,
	130908: matoGrossoSenate,
	130923: saoPauloSenate,
	131009: governors,
	131010: senate,
	162820: acreRunoff,
}

const names = subregionNames('br')

/** The names of the winners of a race. */
const winners = ({ candidates }: Pick<Race, 'candidates'>) =>
	winningCandidates(candidates).map((candidate) => candidate.name)

/** An office of the 2026 general election of Brazil. */
function office(slug: string): Contest {
	const election = findElection('2026', 'br', 'general')

	const contest = election && findContest(election, slug)

	if (contest === undefined) throw new Error(`The registry has no 2026 ${slug} of Brazil.`)

	return contest
}

/** A Senate aggregate with one race per state and ids in registry order. */
function makeSenate() {
	const regions = Object.fromEntries(
		COUNTRIES.br.regions.map(({ key, name }, index) => [key, { name, election_id: index + 1 }]),
	)

	return { ...senate, region_results: regions }
}

function makeStateSenate(id: number) {
	const state = COUNTRIES.br.regions[id - 1]

	if (!state) throw new Error(`Unexpected race ${id}.`)

	return { ...saoPauloSenate, province: state.key, region_results: {} }
}

beforeEach(() => {
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.includes('/race/search')) return Response.json({ count: search.length, races: search })

		const id = url.slice(url.lastIndexOf('/') + 1)

		return id in ANSWERS ? Response.json(ANSWERS[id]) : new Response(null, { status: 503 })
	})
})

afterEach(() => {
	vi.unstubAllGlobals()

	vi.restoreAllMocks()
})

describe('the regions of Brazil', () => {
	it('has a shape for each state, with the same id', () => {
		const shapes = COUNTRY_ATLASES.br.flatMap((atlas) =>
			atlasFeatures(atlas).features.map((shape) => shape.id),
		)

		expect(shapes.toSorted()).toEqual(COUNTRIES.br.regions.map((region) => region.id).toSorted())
	})

	it('puts each municipality of the atlas in a state, with an id of the level', () => {
		const { subregion } = COUNTRIES.br

		const read = subregions('br')

		expect(read).toHaveLength(5570)

		expect(read.every(({ id }) => subregion?.id.test(id))).toBe(true)

		expect(new Set(read.map(({ parent }) => parent)).size).toBe(27)
	})

	it('drops the accents of a name in an address', () => {
		expect(findRegionBySlug('br', 'sao-paulo')).toBe(findRegion('br', 'sp'))
	})
})

describe('the reader of Brazil', () => {
	it('rejects a zero race id before it asks for the races of the states', async () => {
		const state = { ...senate.region_results.mato_grosso, election_id: 0 }

		const raw = { ...senate, region_results: { ...senate.region_results, mato_grosso: state } }

		const fetch = vi.fn(async () => Response.json(raw))

		vi.stubGlobal('fetch', fetch)

		await expect(contestResult('br', office('senate'))).rejects.toThrow(
			'race.region_results.mato_grosso.election_id',
		)

		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it('rejects a repeated governor race id before it reads the states', async () => {
		const { acre, rio_de_janeiro: rio } = governors.region_results
		const regions = { acre: { ...acre, election_id: rio.election_id }, rio }
		const answer = fetch
		const read = vi.fn(async (url: string) =>
			url.endsWith('/131009')
				? Response.json({ ...governors, region_results: regions })
				: answer(url),
		)

		vi.stubGlobal('fetch', read)

		await expect(nationalRace(131009, 'br', 'Governor')).rejects.toThrow(/repeats race id 130889/)

		expect(read).toHaveBeenCalledOnce()
	})

	it('rejects two aggregate rows for one state even with different race ids', () => {
		const { acre, rio_de_janeiro: rio } = governors.region_results
		const regions = { acre, rio: { ...rio, name: acre.name } }

		expect(() => BR_READER.regionRaceIds({ ...governors, region_results: regions })).toThrow(
			/repeats region ac/,
		)
	})

	it('rejects a governor aggregate before it reads the Senate states', async () => {
		const read = vi.fn(async () => Response.json(governors))

		vi.stubGlobal('fetch', read)

		await expect(contestResult('br', office('senate'))).rejects.toThrow(
			'Race 131010 must have election_type Federal Senate.',
		)

		expect(read).toHaveBeenCalledOnce()
	})

	it('rejects a result for another office in the same state before it counts seats', async () => {
		const answer = fetch
		const state = { ...matoGrossoSenate, election_type: 'Governor' }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/130908') ? Response.json(state) : answer(url),
		)

		await expect(contestResult('br', office('senate'))).rejects.toThrow(
			'Race 130908 must have election_type Federal Senate.',
		)
	})

	it('rejects a runoff date in the first round of a state race', async () => {
		const answer = fetch
		const state = { ...acreGovernor, election_date: acreRunoff.election_date }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/130871') ? Response.json(state) : answer(url),
		)

		await expect(nationalRace(131009, 'br', 'Governor')).rejects.toThrow(
			'Race 130871 must have election_date 2026-10-04.',
		)
	})

	it.each([
		['district', { district: 'BR-MT-01' }],
		['municipality', { municipality: 'Sorriso' }],
	] as const)('rejects a %s result before counting statewide Senate seats', async (_, change) => {
		const answer = fetch
		const state = { ...matoGrossoSenate, ...change }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/130908') ? Response.json(state) : answer(url),
		)

		await expect(nationalRace(131010, 'br', 'Federal Senate')).rejects.toThrow(
			'Race 130908 does not match region mt.',
		)
	})

	it('rejects a result for a different state before it counts seats', async () => {
		const answer = fetch

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/130871') ? Response.json(rioGovernor) : answer(url),
		)

		await expect(nationalRace(131009, 'br', 'Governor')).rejects.toThrow(/130871.*rj/)
	})

	it.each([1.5, null, undefined])('rejects a Senate seat count of %s', (seats) => {
		const raw = { ...saoPauloSenate, seats }

		expect(() => BR_READER.readRace(130923, raw, '35', names)).toThrow('race.seats')
	})

	it('distinguishes an absent seat count from null in a runoff for governor', () => {
		const read = (raw: unknown) => BR_READER.readRace(162820, raw, '12', names)

		expect(read(acreRunoff).seats).toBe(1)

		expect(() => read({ ...acreRunoff, seats: null })).toThrow('race.seats')
	})

	it('calls a Senate race for the winner of each of its two seats', () => {
		const read = BR_READER.readRace(130923, saoPauloSenate, '35', names)

		expect(read.seats).toBe(2)

		expect(winners(read)).toEqual(['Guilherme Muraro Derrite', 'Andre Luis do Prado'])

		expect(isCounting([read])).toBe(false)
	})

	it('joins a municipality by its name, and leaves out the row of the state', () => {
		const { subregions: read } = BR_READER.readRace(130923, saoPauloSenate, '35', names)

		expect(read.map(({ id, name }) => [id, name]).toSorted()).toEqual([
			['3509502', 'Campinas'],
			['3550308', 'São Paulo'],
		])
	})

	it('adds a municipality that the atlas does not have to the one that held it', () => {
		const { subregions: read } = BR_READER.readRace(130908, matoGrossoSenate, '51', names)

		const rows = matoGrossoSenate.region_results

		const votes = (row: { candidates: { name: string; votes: number }[] }) =>
			row.candidates.reduce((sum, candidate) => sum + candidate.votes, 0)

		const sorriso = read.find((subregion) => subregion.id === '5107925')

		expect(sorriso?.name).toBe('Sorriso')

		expect(sorriso && votes(sorriso)).toBe(votes(rows.sorriso) + votes(rows.boa_esperança_do_norte))
	})

	it('throws for a municipality that no atlas shape has', () => {
		const { sorriso } = matoGrossoSenate.region_results

		const raw = {
			...matoGrossoSenate,
			region_results: { nowhere: { ...sorriso, name: 'Nowhere' } },
		}

		expect(() => BR_READER.readRace(130908, raw, '51', names)).toThrow(CivicShapeError)
	})

	it('does not call a first round for the two candidates of its runoff', () => {
		const read = BR_READER.readRace(130871, acreGovernor, '12', names)

		expect(isCalled(read)).toBe(false)

		expect(winners(read)).toEqual([])

		expect(read.subregions.flatMap(winners)).toEqual([])
	})

	it('calls Rio de Janeiro for the winner that the court confirmed', () => {
		const read = BR_READER.readRace(130889, rioGovernor, '33', names)

		expect(winners(read)).toEqual(['Douglas Ruas dos Santos'])

		// A race is not won in a municipality.
		expect(read.subregions.flatMap(winners)).toEqual([])
	})

	it('takes the winner of civicAPI over the winner that the court confirmed, once it gives one', () => {
		const raw = {
			...rioGovernor,
			candidates: rioGovernor.candidates.map((candidate) => ({
				...candidate,
				winner: candidate.name === 'Eduardo da Costa Paes',
			})),
		}

		expect(winners(BR_READER.readRace(130889, raw, '33', names))).toEqual(['Eduardo da Costa Paes'])
	})
})

describe('the results of Brazil', () => {
	it('rejects a US aggregate even when Montana has the key of Mato Grosso', async () => {
		const raw = { ...usSenate, region_results: { mt: usSenate.region_results.mt } }

		vi.stubGlobal('fetch', async () => Response.json(raw))

		await expect(contestResult('br', office('senate'))).rejects.toThrow(
			'Race 131010 names country us instead of br.',
		)
	})

	it('rejects a malformed aggregate update even when the states have valid times', async () => {
		const answer = fetch
		const raw = { ...senate, last_updated: 'yesterday' }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/131010') ? Response.json(raw) : answer(url),
		)

		await expect(nationalRace(131010, 'br', 'Federal Senate')).rejects.toThrow('race.last_updated')
	})

	it('starts no more state reads after a required race is unavailable', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const read = vi.fn(async (url: string) => {
			if (url.endsWith('/131010')) return Response.json(makeSenate())

			const id = Number(url.split('/').at(-1))

			if (id === 2) return new Response(null, { status: 503 })

			return Response.json(makeStateSenate(id))
		})

		vi.stubGlobal('fetch', read)

		const result = contestResult('br', office('senate'))

		await expect(result).rejects.toThrow(CivicUnavailable)

		expect(warn).toHaveBeenCalledExactlyOnceWith(
			'civicAPI answered 503 for race 2. Race 131010 needs it for a region.',
		)

		expect(read).toHaveBeenCalledTimes(1 + 14)
	})

	it('still reports a malformed state result in flight when another state is unavailable', async () => {
		const answer = fetch

		vi.stubGlobal('fetch', async (url: string) => {
			if (url.endsWith('/130908')) return new Response(null, { status: 503 })

			if (url.endsWith('/130923')) return Response.json({ ...saoPauloSenate, seats: -1 })

			return answer(url)
		})

		await expect(contestResult('br', office('senate'))).rejects.toThrow(CivicShapeError)
	})

	it('limits simultaneous state reads and counts all 54 Senate seats in state order', async () => {
		const states = COUNTRIES.br.regions
		let pending = 0
		let peak = 0

		const fetch = vi.fn(async (url: string) => {
			if (url.endsWith('/131010')) return Response.json(makeSenate())

			const id = Number(url.split('/').at(-1))

			pending += 1
			peak = Math.max(peak, pending)

			await Promise.resolve()

			// The first answer comes after the second.
			if (id === 1) await Promise.resolve()

			pending -= 1

			return Response.json(makeStateSenate(id))
		})

		vi.stubGlobal('fetch', fetch)

		const { national } = await contestResult('br', office('senate'))

		expect(peak).toBe(14)

		expect(fetch).toHaveBeenCalledTimes(1 + states.length)

		expect(national.regions.map(({ key }) => key)).toEqual(states.map(({ key }) => key))

		expect(national.parties.reduce((sum, party) => sum + party.seats, 0)).toBe(54)
	})

	it('reads the candidates and the seats of the Senate from the race of each state', async () => {
		const { entries, national } = await contestResult('br', office('senate'))

		expect(entries.map((entry) => [entry.region.key, entry.called, raceWinner(entry)])).toEqual([
			// A party with no color of its own has the category of the other parties.
			['mt', true, 'Other'],
			['sp', true, 'PP'],
		])

		expect(national.parties.map(({ party, slot, seats }) => [party, slot, seats])).toEqual([
			['PL', 'blue', 2],
			['União', 'zinc', 1],
			['PP', 'sky', 1],
		])
	})

	it('requires one result from each Brazilian state in the aggregate', async () => {
		const mt = findRegion('br', 'mt')
		const montana = findRegion('us', 'mt')
		const sp = findRegion('br', 'sp')

		if (!mt || !montana || !sp) throw new Error('Missing state in the registry.')

		const read = { region: mt, race: await race(makeStateEntry(130908, 'br', 'mt', 'senate')) }
		const other = { region: sp, race: await race(makeStateEntry(130923, 'br', 'sp', 'senate')) }

		expect(() => BR_READER.readNationalRace(131010, senate, [read])).toThrow(
			/number of state results/,
		)

		expect(() => BR_READER.readNationalRace(131010, senate, [read, read])).toThrow(/130908.*mt/)

		expect(() =>
			BR_READER.readNationalRace(131010, senate, [{ ...read, region: montana }, other]),
		).toThrow(/130908.*mt/)
	})

	it('gives a national race the newest update of its states, and its parties by their seats', async () => {
		const updated = '2026-10-06T00:00:00.000Z'

		const [mt, sp] = await Promise.all([
			race(makeStateEntry(130908, 'br', 'mt', 'senate')),
			race(makeStateEntry(130923, 'br', 'sp', 'senate')),
		])

		const region = (key: string, read: Race) => {
			const found = findRegion('br', key)

			if (found === undefined) throw new Error(`Brazil has no state ${key}.`)

			return { region: found, race: read }
		}

		const national = BR_READER.readNationalRace(131010, senate, [
			region('sp', { ...sp, updated }),
			region('mt', mt),
		])

		expect(national.updated).toBe(updated)

		expect(national.parties.map(({ seats }) => seats)).toEqual([2, 1, 1])
	})

	it('rejects a runoff of Rio de Janeiro for Acre', async () => {
		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162820') ? Response.json({ ...acreRunoff, province: 'BR-RJ' }) : answer(url),
		)

		await expect(nationalRace(131009, 'br', 'Governor')).rejects.toThrow(
			'Runoff 162820 does not match region ac.',
		)
	})

	it('gives a governor the result of the runoff, and one seat', async () => {
		const governor = office('governor')

		if (governor.declared !== undefined) throw new Error('civicAPI holds the governors.')

		const { entries, national } = await contestResult('br', governor)

		const acre = entries.find((entry) => entry.region.key === 'ac')

		expect(acre?.raceId).toBe(162820)

		expect(acre && winners(acre)).toEqual(['Mailza Assis Cameli'])

		expect(acre?.firstRound?.candidates).toHaveLength(3)

		expect(national.parties.map(({ party, seats }) => [party, seats])).toEqual([
			['PL', 1],
			['PP', 1],
		])
	})

	it('fails the national race when the race of a state does not answer', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})

		const answer = fetch

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/130908') ? new Response(null, { status: 503 }) : answer(url),
		)

		await expect(contestResult('br', office('senate'))).rejects.toThrow(/130908.*131010/)
	})

	it('reads one race by its id, with the region of its ISO code', async () => {
		expect(winners(await race(makeStateEntry(130923, 'br', 'sp', 'senate')))).toHaveLength(2)
	})

	it('names each winner of a race for two seats in a link preview', async () => {
		const result = await contestResult('br', office('senate'))

		const region = findRegion('br', 'sp') ?? null

		expect(previewDescription([result], { region, contest: result.contest, district: null })).toBe(
			'Guilherme Muraro Derrite won with 30.59% and Andre Luis do Prado with 29.28%.',
		)

		expect(previewDescription([result], { region, contest: null, district: null })).toBe(
			'Senate: Guilherme Muraro Derrite and Andre Luis do Prado.',
		)
	})

	it('keeps the name of a party with one seat in a link preview', async () => {
		const result = await contestResult('br', office('senate'))

		const republicanos = {
			party: 'Republicanos',
			name: 'Republicanos',
			slot: 'violet',
			seats: 1,
		} as const

		expect(
			previewDescription([{ ...result, national: { parties: [republicanos], whole: null } }], {
				region: null,
				contest: result.contest,
				district: null,
			}),
		).toBe('1 Republicanos.')
	})
})
