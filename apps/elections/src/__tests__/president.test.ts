import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BR_READER } from '../countries/br/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { nationalRace, race } from '../server/races'
import { CivicShapeError } from '../server/readers/fields'
import { contestResult } from '../server/results'
import { applyCountryRunoff } from '../server/runoffs'
import type { NationalRace } from '../types'
import { electionStatus } from '../utilities/levels'
import { previewDescription } from '../utilities/preview'
import { isCalled, isCounting, marginLabel, winningCandidates } from '../utilities/race-math'
import { isRaceCalled, raceWinner } from '../utilities/results'
import { APP_DESCRIPTION } from '../utilities/trail'
import acreRunoff from './fixtures/br-ac-president-runoff.json'
import firstRound from './fixtures/br-president.json'
import runoff from './fixtures/br-president-runoff.json'
import search from './fixtures/runoff-search.json'
import usSenate from './fixtures/senate.json'
import { makeStateEntry } from './fixtures/state-entry'

const cacheLife = vi.hoisted(() => vi.fn())

vi.mock('next/cache', () => ({ cacheLife }))

const ANSWERS: Record<string, unknown> = {
	130870: firstRound,
	162819: runoff,
	162829: acreRunoff,
}

const election = findElection('2026', 'br', 'general')

const contest = election && findContest(election, 'president')

if (contest === undefined) throw new Error('The registry has no 2026 president of Brazil.')

/** The one race of a national race. */
function whole(national: NationalRace) {
	if (national.whole === null) throw new Error('The race is not for the whole country.')

	return national.whole
}

const acreEntry = {
	...makeStateEntry(162829, 'br', 'ac', 'president'),
	candidates: whole(BR_READER.readNationalRace(162819, runoff, [])).candidates,
	firstRound: { runoffDate: '2026-10-25' },
}

const names = (candidates: readonly { name: string }[]) => candidates.map(({ name }) => name)

beforeEach(() => {
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.includes('/race/search')) return Response.json({ count: search.length, races: search })

		const id = url.slice(url.lastIndexOf('/') + 1)

		return id in ANSWERS ? Response.json(ANSWERS[id]) : new Response(null, { status: 503 })
	})
})

/** The first count before civicAPI names the two finalists. */
function stubOpenRace() {
	const answer = fetch
	const open = {
		...firstRound,
		candidates: firstRound.candidates.map((candidate) => ({
			...candidate,
			winner: false,
			advanced: false,
		})),
	}
	vi.stubGlobal('fetch', async (url: string) =>
		url.endsWith('/130870') ? Response.json(open) : answer(url),
	)
}

afterEach(() => {
	vi.unstubAllGlobals()

	vi.restoreAllMocks()

	cacheLife.mockReset()
})

describe('the reader of the president of Brazil', () => {
	it('rejects a malformed update time in a presidential race', () => {
		const raw = { ...firstRound, last_updated: 'yesterday' }

		expect(() => BR_READER.readNationalRace(130870, raw, [])).toThrow('race.last_updated')
	})

	it('reads each state from the aggregate, and needs no other race', () => {
		expect(BR_READER.regionRaceIds(firstRound)).toEqual([])

		const { regions } = BR_READER.readNationalRace(130870, firstRound, [])

		// The votes from abroad are in no state.
		expect(regions.map(({ key, seats }) => [key, seats])).toEqual([
			['ac', 0],
			['sp', 0],
		])

		expect(regions.flatMap(({ candidates }) => winningCandidates(candidates))).toEqual([])
	})

	it('rejects reporting above 100% in the result of the whole country', () => {
		const raw = { ...firstRound, percent_reporting: 101 }

		expect(() => BR_READER.readNationalRace(130870, raw, [])).toThrow('race.percent_reporting')
	})

	it('fails for a row that names no state', () => {
		const { acre } = firstRound.region_results

		const raw = { ...firstRound, region_results: { acre: { ...acre, name: 'Atlantis' } } }

		expect(() => BR_READER.readNationalRace(130870, raw, [])).toThrow(CivicShapeError)
	})

	it('does not call the first round for the two candidates of the runoff', () => {
		const first = whole(BR_READER.readNationalRace(130870, firstRound, []))

		expect(isCalled(first)).toBe(false)

		expect(winningCandidates(first.candidates)).toEqual([])
	})

	it('reads the part of a state with no winner, whose count ends', async () => {
		const read = await race(acreEntry)

		expect(read.seats).toBe(0)

		expect(isCounting([read])).toBe(false)

		expect(read.subregions.every(({ counted }) => counted)).toBe(true)
	})
})

describe('the runoff of a race for the whole country', () => {
	it('gives the race and each state the runoff, and keeps their first round', async () => {
		const national = await nationalRace(130870, 'br', 'President')

		expect(national.id).toBe(130870)

		expect(names(winningCandidates(whole(national).candidates))).toEqual([
			'Luiz Inácio Lula da Silva',
		])

		expect(whole(national).firstRound?.candidates).toHaveLength(3)

		expect(whole(national).firstRound?.day?.text).toBe('October 4')

		const acre = national.regions.find(({ key }) => key === 'ac')

		expect(acre?.raceId).toBe(162829)

		expect(acre?.firstRound?.candidates[0]?.percent).toBe(64.56)
	})

	it('keeps the race for a minute while only the whole race is open', async () => {
		const open = { ...runoff, percent_reporting: 99.5 }

		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? Response.json(open) : answer(url),
		)

		const read = await nationalRace(130870, 'br', 'President')

		expect(isCounting(read.regions)).toBe(false)

		expect(cacheLife).toHaveBeenLastCalledWith('minutes')
	})

	it.each(['first round', 'runoff'])('rejects a repeated state in the %s', (round) => {
		const first = BR_READER.readNationalRace(130870, firstRound, [])
		const second = BR_READER.readNationalRace(162819, runoff, [])

		const target = round === 'first round' ? first : second

		target.regions = target.regions.map((region) => ({ ...region, key: 'ac' }))

		expect(() => applyCountryRunoff(first, second)).toThrow(`Race ${target.id} repeats region ac`)
	})

	it('matches each state to its first round when the runoff changes the order', () => {
		const first = BR_READER.readNationalRace(130870, firstRound, [])
		const second = BR_READER.readNationalRace(162819, runoff, [])

		const result = applyCountryRunoff(first, { ...second, regions: second.regions.toReversed() })

		expect(result.regions.map(({ key }) => key)).toEqual(['sp', 'ac'])

		expect(result.regions.map((region) => region.firstRound?.candidates)).toEqual(
			first.regions.toReversed().map((region) => region.candidates),
		)
	})

	it('throws for a runoff with other states, and for a race of another kind', () => {
		const first = BR_READER.readNationalRace(130870, firstRound, [])

		const second = BR_READER.readNationalRace(162819, runoff, [])

		const [state, ...others] = second.regions

		if (state === undefined) throw new Error('The fixture has no state.')

		const swapped = { ...second, regions: [{ ...state, key: 'ba' }, ...others] }

		expect(() => applyCountryRunoff(first, swapped)).toThrow(/no region ba/)

		expect(() => applyCountryRunoff(first, { ...second, regions: others })).toThrow(
			/not the runoff/,
		)

		expect(() => applyCountryRunoff({ ...first, whole: null }, second)).toThrow(/not the runoff/)
	})

	it('rejects a state row with other finalists in the presidential runoff', async () => {
		const answer = fetch
		const acre = {
			...runoff.region_results.acre,
			candidates: firstRound.region_results.acre.candidates,
		}
		const second = { ...runoff, region_results: { ...runoff.region_results, acre } }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? Response.json(second) : answer(url),
		)

		await expect(nationalRace(130870, 'br', 'President')).rejects.toThrow(/different candidates/)
	})

	it('rejects other finalists in the state detail of the presidential runoff', async () => {
		const answer = fetch
		const candidates = acreRunoff.candidates.map((row, index) => ({
			...row,
			name: `Other ${index}`,
		}))

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162829') ? Response.json({ ...acreRunoff, candidates }) : answer(url),
		)

		const { entries } = await contestResult('br', contest)
		const acre = entries.find(({ region }) => region.key === 'ac')
		if (!acre) throw new Error('The race has no part of Acre.')

		await expect(race(acre)).rejects.toThrow(/Race 162829 has different candidates/)
	})

	it('rejects a first round response for the national runoff', async () => {
		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? Response.json(firstRound) : answer(url),
		)

		await expect(contestResult('br', contest)).rejects.toThrow(
			'Race 162819 must have election_date 2026-10-25.',
		)
	})

	it('rejects a first round date in a state detail of the presidential runoff', async () => {
		vi.stubGlobal('fetch', async () =>
			Response.json({ ...acreRunoff, election_date: firstRound.election_date }),
		)

		await expect(race(acreEntry)).rejects.toThrow('Race 162829 must have election_date 2026-10-25.')
	})

	it('rejects the wrong office in a national runoff', async () => {
		const answer = fetch
		const second = { ...runoff, election_type: 'Governor' }

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? Response.json(second) : answer(url),
		)

		await expect(contestResult('br', contest)).rejects.toThrow(
			'Race 162819 must have election_type President.',
		)
	})

	it('rejects a national runoff from another country before it combines the rounds', async () => {
		const answer = fetch

		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? Response.json(usSenate) : answer(url),
		)

		await expect(contestResult('br', contest)).rejects.toThrow(
			'Race 162819 names country us instead of br.',
		)

		expect(cacheLife.mock.calls).toEqual([['hours'], ['minutes']])
	})

	it('fails when the runoff does not answer', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})

		const answer = fetch
		vi.stubGlobal('fetch', async (url: string) =>
			url.endsWith('/162819') ? new Response(null, { status: 503 }) : answer(url),
		)

		await expect(nationalRace(130870, 'br', 'President')).rejects.toThrow(/503 for race 162819/)
	})
})

describe('the results of the president of Brazil', () => {
	it('gives a state the party of its leader, not of the winner of the race', async () => {
		const result = await contestResult('br', contest)

		const { entries } = result

		const acre = entries.find(({ region }) => region.key === 'ac')

		if (acre === undefined) throw new Error('The race has no part of Acre.')

		await expect(race(acre)).resolves.toMatchObject({ id: 162829 })

		expect(acre.called).toBe(true)

		expect(raceWinner(acre)).toBe('PL')

		expect(marginLabel('br', acre)).toBe('PL+33.1')

		expect(electionStatus([result])).toBe('past')

		if (result.national.whole === null) throw new Error('The race is not for the whole country.')

		// Each state is fully in, and the votes from abroad are still counted.
		const national = { whole: { ...result.national.whole, reporting: 99.5 } }

		expect(electionStatus([{ national, entries }])).toBe('live')
	})

	it('calls no state before the race is called', async () => {
		stubOpenRace()
		const result = await contestResult('br', contest)

		const { entries } = result

		expect(entries.map(({ called }) => called)).toEqual([false, false])

		expect(entries.map(raceWinner)).toEqual(['PL lead', 'PL lead'])

		expect(electionStatus([result])).toBe('live')

		const [acre] = entries

		// The race of the state is fully in, but only the whole race can be called.
		expect(acre && isRaceCalled(acre, await race(acreEntry))).toBe(false)
	})

	it('names the winner of the race, and the leader of a state, in a link preview', async () => {
		const result = await contestResult('br', contest)

		const scope = { region: null, contest: null, district: null }

		const acre = findRegion('br', 'ac') ?? null

		expect(previewDescription([result], scope)).toBe(
			'President: Luiz Inácio Lula da Silva won with 51.79%.',
		)

		expect(previewDescription([result], { ...scope, contest })).toBe(
			'Luiz Inácio Lula da Silva won with 51.79%.',
		)

		expect(previewDescription([result], { ...scope, region: acre })).toBe(
			'President: Flavio Nantes Bolsonaro led with 66.57%.',
		)

		expect(previewDescription([result], { ...scope, region: acre, contest })).toBe(
			'Flavio Nantes Bolsonaro led with 66.57%.',
		)
	})

	it('tells no leader of a state in a link preview before the race is called', async () => {
		stubOpenRace()
		const result = await contestResult('br', contest)

		const region = findRegion('br', 'ac') ?? null

		const scope = { region, contest: null, district: null }

		expect(previewDescription([result], scope)).toBe(APP_DESCRIPTION)

		expect(previewDescription([result], { ...scope, contest })).toBe(APP_DESCRIPTION)
	})
})
