import { describe, expect, it } from 'vitest'
import { NO_PARTY } from '../countries/no-party'
import { US_READER } from '../countries/us/reader'
import { partySlot } from '../elections/parties'
import { CivicShapeError, foldName } from '../server/readers/fields'
import { subregionNames } from '../server/subregion-names'
import akSenate from './fixtures/ak-senate.json'
import ctGovernor from './fixtures/ct-governor.json'
import ga06 from './fixtures/ga-06.json'
import gaSenate from './fixtures/ga-senate.json'
import house from './fixtures/house.json'
import il01 from './fixtures/il-01.json'
import in02 from './fixtures/in-02.json'
import la05 from './fixtures/la-05-runoff.json'
import mnSenate from './fixtures/mn-senate.json'
import senate from './fixtures/senate.json'

/**
 * A capture with the candidates of the race and of each region in reverse
 * order. Each capture lists its candidates by votes, and its parties by seats,
 * already. Thus only this copy shows that the reader sorts them.
 */
function makeReversed(capture: {
	candidates: readonly unknown[]
	region_results: Record<string, { candidates: readonly unknown[] }>
}) {
	return {
		...capture,
		candidates: [...capture.candidates].reverse(),
		region_results: Object.fromEntries(
			Object.entries(capture.region_results).map(([key, region]) => [
				key,
				{ ...region, candidates: [...region.candidates].reverse() },
			]),
		),
	}
}

/** The votes of each list of candidates, beside the same votes most first. A tie keeps any order. */
function readVoteOrder(lists: readonly { candidates: readonly { votes: number }[] }[]) {
	const votes = lists.map((list) => list.candidates.map((candidate) => candidate.votes))

	return { votes, sorted: votes.map((list) => [...list].sort((a, b) => b - a)) }
}

describe('readRace', () => {
	it.each([
		'not a time',
		'2026',
		'2026-11-03',
		'2026-11-03T18:00Z',
		'2026-11-03T18:00:00',
		'2026-11-03T24:00:00Z',
		'2026-11-03T18:60:00Z',
		'2026-11-03T18:00:00+25:00',
		'2026-02-29T18:00:00.000Z',
		'2026-04-31T23:00:00-03:00',
	])('rejects the update time %s', (last_updated) => {
		const raw = { ...gaSenate, last_updated }

		expect(() => US_READER.readRace(87087, raw, '13', subregionNames('us'))).toThrow(
			'race.last_updated',
		)
	})

	it.each(['2024-02-29T23:59:59Z', '2026-11-03T23:30:00.123-03:00', '2026-11-03T01:00:00+05:30'])(
		'keeps the update time %s',
		(last_updated) => {
			const raw = { ...gaSenate, last_updated }

			expect(US_READER.readRace(87087, raw, '13', subregionNames('us')).updated).toBe(last_updated)
		},
	)

	it('marks the winner of a race, and no winner in a county', () => {
		// civicAPI marks the winner of this race in each parish too.
		const race = US_READER.readRace(192000, la05, '22', subregionNames('us'))

		expect(race.candidates.filter((candidate) => candidate.winner)).toHaveLength(1)

		const marked = race.subregions.filter(({ candidates }) =>
			candidates.some((candidate) => candidate.winner),
		)

		expect(marked).toEqual([])
	})

	it('reads a race, its candidates most votes first, and its counties by FIPS', () => {
		const race = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

		expect(race).toMatchObject({ id: 87087, special: false })

		expect(
			race.candidates.map((candidate) => [candidate.name, candidate.slot, candidate.winner]),
		).toEqual([
			['Jon Ossoff', 'blue', true],
			['Mike Collins', 'red', false],
		])

		expect(race.subregions).toHaveLength(Object.keys(gaSenate.region_results).length)

		expect(race.subregions.every((subregion) => /^13\d{3}$/.test(subregion.id))).toBe(true)

		expect(race.subregions.find((subregion) => subregion.name === 'Fulton')?.id).toBe('13121')
	})

	it('sorts the candidates of the race and of each county most votes first, in any order that civicAPI sends', () => {
		const race = US_READER.readRace(87087, makeReversed(gaSenate), '13', subregionNames('us'))

		expect(race.candidates.map((candidate) => candidate.name)).toEqual([
			'Jon Ossoff',
			'Mike Collins',
		])

		const { votes, sorted } = readVoteOrder(race.subregions)

		expect(votes).toEqual(sorted)
	})

	it('writes the times of a race in the zone of its state, with the name of the zone', () => {
		expect(US_READER.readRace(87087, gaSenate, '13', subregionNames('us')).pollsClose).toEqual({
			at: '2026-11-04T00:00:00.000Z',
			locale: 'en',
			text: 'Nov 3, 2026, 7:00 PM EST',
		})

		expect(US_READER.readRace(86916, akSenate, '02', subregionNames('us')).pollsClose?.text).toBe(
			'Nov 3, 2026, 8:00 PM AKST',
		)

		// civicAPI gives no call time for this race.
		expect(US_READER.readRace(87087, gaSenate, '13', subregionNames('us')).calledAt).toBeNull()
	})

	it('reads the counties inside a House district', () => {
		const race = US_READER.readRace(87078, ga06, '13', subregionNames('us'))

		expect(race.subregions.length).toBeGreaterThan(0)

		expect(race.subregions.every((subregion) => subregion.id.startsWith('13'))).toBe(true)
	})

	it('joins a county with no FIPS code to the atlas county of the same name', () => {
		const race = US_READER.readRace(87229, mnSenate, '27', subregionNames('us'))

		const codes = new Map(race.subregions.map((subregion) => [subregion.name, subregion.id]))

		expect(codes.get('Lac Qui Parle')).toBe('27073')

		expect(codes.get('Lake Of The Woods')).toBe('27077')

		expect(codes.get('Mcleod')).toBe('27085')
	})

	it('joins a county row with no code to the atlas county of the same name without its periods', () => {
		const race = US_READER.readRace(87136, in02, '18', subregionNames('us'))

		expect(race.subregions.find((subregion) => subregion.name === 'St Joseph')?.id).toBe('18141')
	})

	it('leaves out a county row with no code and no votes, such as Chicago inside Cook', () => {
		const race = US_READER.readRace(87112, il01, '17', subregionNames('us'))

		expect(race.subregions.map((subregion) => subregion.id).sort()).toEqual([
			'17031',
			'17091',
			'17197',
		])
	})

	it('adds the two new Alaska areas into the Valdez-Cordova county of the atlas, and leaves out the state house districts', () => {
		const race = US_READER.readRace(86916, akSenate, '02', subregionNames('us'))

		const ids = race.subregions.map((subregion) => subregion.id)

		expect(ids).toContain('02261')

		expect(ids).not.toContain('02063')

		expect(ids).not.toContain('02066')

		const rows = Object.values(
			akSenate.region_results as Record<string, { fips?: string; candidates: { votes: number }[] }>,
		)

		const parts = rows
			.filter((row) => row.fips === '02063' || row.fips === '02066')
			.flatMap((row) => row.candidates.map((candidate) => candidate.votes))

		expect(parts.length).toBeGreaterThan(0)

		const merged = race.subregions.find((subregion) => subregion.id === '02261')

		expect(merged?.candidates.reduce((sum, candidate) => sum + candidate.votes, 0)).toBe(
			parts.reduce((sum, votes) => sum + votes, 0),
		)

		// The percent reporting is the share of the expected vote of the two
		// parts that is in. Chugach has 1,680 votes at 59.7% reporting, and
		// Copper River has 1,295 votes at 99%.
		expect(merged?.reporting).toBeCloseTo(72.17, 1)

		// Every county of the race is a borough or a census area with a code.
		expect(race.subregions.every((subregion) => /^02\d{3}$/.test(subregion.id))).toBe(true)
	})

	it('ends the count of each county once its race is called at 99.9% reporting', () => {
		/** The parts of Valdez-Cordova are at 59.7% and 99%, so only the race ends their count. */
		const counted = (reporting: number, winner: boolean) => {
			const candidates = akSenate.candidates.map((candidate, index) => ({
				...candidate,
				winner: winner && index === 0,
			}))

			const raw = { ...akSenate, percent_reporting: reporting, candidates }

			return US_READER.readRace(86916, raw, '02', subregionNames('us')).subregions.find(
				(subregion) => subregion.id === '02261',
			)?.counted
		}

		expect(counted(99.9, true)).toBe(true)

		expect(counted(99.8, true)).toBe(false)

		expect(counted(99.9, false)).toBe(false)
	})

	it('ends the count of a county at 99.9% reporting while its race goes on', () => {
		const counted = (reporting: number) => {
			const appling = { ...gaSenate.region_results.appling, percent_reporting: reporting }

			const raw = { ...gaSenate, percent_reporting: 50, region_results: { appling } }

			return US_READER.readRace(87087, raw, '13', subregionNames('us')).subregions.map(
				(subregion) => subregion.counted,
			)
		}

		expect(counted(99.9)).toEqual([true])

		expect(counted(99.8)).toEqual([false])
	})

	it('ends the count of a merged county once the count of each part ended', () => {
		const rows = akSenate.region_results

		const counted = (chugach: number, copperRiver: number) => {
			const raw = {
				...akSenate,
				region_results: {
					chugach: { ...rows.chugach_census_area, percent_reporting: chugach },
					copper: { ...rows.copper_river_census_area, percent_reporting: copperRiver },
				},
			}

			return US_READER.readRace(86916, raw, '02', subregionNames('us')).subregions.map(
				(subregion) => subregion.counted,
			)
		}

		expect(counted(99.9, 99.9)).toEqual([true])

		expect(counted(99.9, 60)).toEqual([false])

		expect(counted(60, 99.9)).toEqual([false])
	})

	it('uses the county rows of Connecticut and leaves out its towns and planning regions', () => {
		const race = US_READER.readRace(87026, ctGovernor, '09', subregionNames('us'))

		expect(race.subregions.map((subregion) => subregion.id).sort()).toEqual([
			'09001',
			'09003',
			'09005',
			'09007',
			'09009',
			'09011',
			'09013',
			'09015',
		])
	})

	it('marks a special election by its name', () => {
		const race = US_READER.readRace(
			1,
			{ ...ga06, election_name: 'Ohio US Senate Special General' },
			'13',
			subregionNames('us'),
		)

		expect(race.special).toBe(true)
	})

	it('reads a ballot choice with an empty party, such as None of These Candidates in Nevada, as no party', () => {
		const choice = { ...ga06.candidates[0], name: 'None of These Candidates', party: '', votes: 1 }

		const race = US_READER.readRace(
			87078,
			{ ...ga06, candidates: [...ga06.candidates, choice] },
			'13',
			subregionNames('us'),
		)

		expect(race.candidates.at(-1)).toMatchObject({ party: NO_PARTY, slot: 'zinc' })

		expect(() =>
			US_READER.readRace(
				87078,
				{ ...ga06, candidates: [{ ...choice, party: null }] },
				'13',
				subregionNames('us'),
			),
		).toThrow(CivicShapeError)
	})

	it('fails closed on a candidate with no call flag, because a missing flag reads as no call', () => {
		const [first] = ga06.candidates

		const broken = (flag: 'winner' | 'incumbent') => ({
			...ga06,
			candidates: [{ ...first, [flag]: undefined }],
		})

		expect(() => US_READER.readRace(87078, broken('winner'), '13', subregionNames('us'))).toThrow(
			/winner/,
		)

		expect(() =>
			US_READER.readRace(87078, broken('incumbent'), '13', subregionNames('us')),
		).toThrow(/incumbent/)
	})

	it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, '1', null])(
		'rejects a vote count of %s',
		(votes) => {
			const raw = { ...ga06, candidates: [{ ...ga06.candidates[0], votes }] }

			expect(() => US_READER.readRace(87078, raw, '13', subregionNames('us'))).toThrow(
				'race.candidates[0].votes',
			)
		},
	)

	it.each([-0.1, 100.01, Number.NaN, Number.POSITIVE_INFINITY, '50'])(
		'rejects a candidate share of %s',
		(percent) => {
			const raw = { ...ga06, candidates: [{ ...ga06.candidates[0], percent }] }

			expect(() => US_READER.readRace(87078, raw, '13', subregionNames('us'))).toThrow(
				'race.candidates[0].percent',
			)
		},
	)

	it('keeps zero votes, the largest safe count and both limits of a share', () => {
		const raw = {
			...ga06,
			candidates: [
				{ ...ga06.candidates[0], votes: Number.MAX_SAFE_INTEGER, percent: 100 },
				{ ...ga06.candidates[1], votes: 0, percent: 0 },
			],
		}

		const race = US_READER.readRace(87078, raw, '13', subregionNames('us'))

		expect(race.candidates.map(({ votes, percent }) => [votes, percent])).toEqual([
			[Number.MAX_SAFE_INTEGER, 100],
			[0, 0],
		])
	})

	it('rejects reporting above 100% in a race and in a county', () => {
		const read = (raw: unknown) => US_READER.readRace(87078, raw, '13', subregionNames('us'))

		expect(() => read({ ...ga06, percent_reporting: 101 })).toThrow('race.percent_reporting')

		const cobb = { ...ga06.region_results.cobb, percent_reporting: 101 }

		expect(() => read({ ...ga06, region_results: { cobb } })).toThrow(
			'race.region_results.cobb.percent_reporting',
		)
	})

	it('fails closed on a candidate with no votes', () => {
		const broken = {
			...ga06,
			candidates: [{ ...ga06.candidates[0], votes: undefined }],
		}

		expect(() => US_READER.readRace(87078, broken, '13', subregionNames('us'))).toThrow(
			CivicShapeError,
		)
	})

	it('fails closed on a county with no code whose name the atlas does not have', () => {
		const broken = {
			...ga06,
			region_results: {
				nowhere: {
					name: 'Nowhere',
					type: 'County',
					percent_reporting: 100,
					candidates: ga06.candidates,
				},
			},
		}

		expect(() => US_READER.readRace(87078, broken, '13', subregionNames('us'))).toThrow(
			/names no county/,
		)
	})

	it('fails closed on a row with no code and no type, because it could be a county', () => {
		const broken = {
			...ga06,
			region_results: {
				appling: { name: 'Appling', percent_reporting: 100, candidates: ga06.candidates },
			},
		}

		expect(() => US_READER.readRace(87078, broken, '13', subregionNames('us'))).toThrow(/type/)
	})
})

describe('readNationalRace', () => {
	it('rejects a malformed update time in a US aggregate', () => {
		const raw = { ...senate, last_updated: 'yesterday' }

		expect(() => US_READER.readNationalRace(87528, raw, [])).toThrow('race.last_updated')
	})

	it('reads the election day in UTC, so the zone of the server does not change it', () => {
		// This instant is still November 2 in each zone of the US.
		const race = US_READER.readNationalRace(
			87524,
			{ ...house, election_date: '2026-11-03T00:00:00.000Z' },
			[],
		)

		expect(race.day?.text).toBe('November 3')
	})

	it('rejects a fraction of a seat in a party total', () => {
		const raw = { ...senate, candidates: [{ ...senate.candidates[0], seats: 1.5 }] }

		expect(() => US_READER.readNationalRace(87528, raw, [])).toThrow('race.candidates[0].seats')
	})

	it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '1'])('rejects a state race id of %s', (id) => {
		const ga = { ...senate.region_results.ga, election_id: id }

		const raw = { ...senate, region_results: { ga } }

		expect(() => US_READER.readNationalRace(87528, raw, [])).toThrow(
			'race.region_results.ga.election_id',
		)
	})

	it('rejects reporting above 100% in a state of a national race', () => {
		const ga = { ...senate.region_results.ga, percent_reporting: 101 }

		const raw = { ...senate, region_results: { ga } }

		expect(() => US_READER.readNationalRace(87528, raw, [])).toThrow(
			'race.region_results.ga.percent_reporting',
		)
	})

	it('reads the seats of each party and the race of each state', () => {
		const race = US_READER.readNationalRace(87528, senate, [])

		expect(race.parties.map((party) => [party.party, party.slot, party.seats])).toEqual([
			['Democratic', 'blue', 54],
			['Republican', 'red', 44],
		])

		expect(race.regions).toHaveLength(35)

		expect(race.regions.find((region) => region.key === 'ga')?.raceId).toBe(87087)
	})

	it('reads an answer without the names and the percent that no screen shows', () => {
		const { ga } = senate.region_results

		const answer = {
			...senate,
			election_name: undefined,
			percent_reporting: undefined,
			region_results: { ga: { ...ga, name: undefined } },
		}

		expect(
			US_READER.readNationalRace(87528, answer, []).regions.map((region) => region.key),
		).toEqual(['ga'])
	})

	it('sorts the parties most seats first and the candidates of each state most votes first, in any order that civicAPI sends', () => {
		const race = US_READER.readNationalRace(87528, makeReversed(senate), [])

		expect(race.parties.map((party) => party.party)).toEqual(['Democratic', 'Republican'])

		const { votes, sorted } = readVoteOrder(race.regions)

		expect(votes).toEqual(sorted)
	})

	it('reads the race of each district, keyed by state and district', () => {
		const race = US_READER.readNationalRace(87524, house, [])

		expect(race.regions.find((region) => region.key === 'ga-06')?.raceId).toBe(87078)

		expect(race.regions.every((region) => /^[a-z]{2}-(\d{2}|al)$/.test(region.key))).toBe(true)
	})

	it('reads the runner-up of any party, so Nebraska reads its independent second', () => {
		const nebraska = US_READER.readNationalRace(87528, senate, []).regions.find(
			(region) => region.key === 'ne',
		)

		expect(
			nebraska?.candidates.slice(0, 2).map((candidate) => [candidate.name, candidate.slot]),
		).toEqual([
			['Pete Ricketts', 'red'],
			['Dan Osborn', 'amber'],
		])
	})
})

describe('the party colors and the names', () => {
	it('colors Democratic blue, Republican red, no party zinc, and every other party amber', () => {
		expect(
			[
				'Democratic',
				'Republican',
				'Nonpartisan',
				'Write-In',
				NO_PARTY,
				'Independent',
				'Libertarian',
			].map((party) => partySlot('us', party)),
		).toEqual(['blue', 'red', 'zinc', 'zinc', 'zinc', 'amber', 'amber'])
	})

	it('folds a name to lowercase with single spaces', () => {
		expect(foldName(' Lac  Qui Parle ')).toBe('lac qui parle')
	})

	it('folds a name without its periods', () => {
		expect(foldName('St. Joseph')).toBe(foldName('St Joseph'))
	})
})
