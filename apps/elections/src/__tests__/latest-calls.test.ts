import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { race } from '../server/races'
import { latestCalls } from '../server/results'
import { subregionNames } from '../server/subregion-names'
import { readEntries } from '../utilities/results'
import gaSenate from './fixtures/ga-senate.json'
import governors from './fixtures/governors.json'
import senate from './fixtures/senate.json'

vi.mock('../server/races', () => ({ race: vi.fn(), nationalRace: vi.fn() }))

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const entries = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

const result = { contest, national: US_READER.readNationalRace(87528, senate, []), entries }

/** A called race with a winner, as `race/{id}` gives it. */
const called = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

describe('latestCalls', () => {
	it('keeps a special election from the details when the search missed it', async () => {
		const entry = entries.find((race) => race.called)
		if (!entry) throw new Error('Missing called race.')

		vi.mocked(race).mockResolvedValueOnce({
			...called,
			special: true,
			id: entry.raceId,
			calledAt: { at: '2026-11-05T02:00:00.000Z', locale: 'en', text: 'November 5' },
		})

		const { calls } = await latestCalls([{ ...result, entries: [entry] }], 1)

		expect(calls[0]?.entry.special).toBe(true)
	})

	it('limits simultaneous reads and still finds the last call across both offices', async () => {
		const governor = midterms && findContest(midterms, 'governor')

		if (governor === undefined) throw new Error('The registry has no governor.')

		const national = US_READER.readNationalRace(87535, governors, [])
		const offices = [
			result,
			{ contest: governor, national, entries: readEntries('us', governor, national) },
		]
		const ids = offices.flatMap((office) =>
			office.entries.filter((entry) => entry.called).map((entry) => entry.raceId),
		)

		let pending = 0
		let peak = 0

		vi.mocked(race)
			.mockClear()
			.mockImplementation(async ({ raceId: id }) => {
				pending += 1
				peak = Math.max(peak, pending)

				await Promise.resolve()

				pending -= 1

				const at = id === ids.at(-1) ? '2026-11-06T02:00:00.000Z' : '2026-11-05T02:00:00.000Z'

				return { ...called, id, calledAt: { at, locale: 'en', text: at } }
			})

		const latest = await latestCalls(offices, 5)

		expect(peak).toBeLessThanOrEqual(8)

		expect(peak).toBeGreaterThan(1)

		expect(race).toHaveBeenCalledTimes(ids.length)

		expect(latest.incomplete).toBe(false)

		expect(latest.calls).toHaveLength(5)

		expect(latest.calls[0]?.entry.raceId).toBe(ids.at(-1))
	})

	it('sorts the available calls before taking the newest when a race fails', async () => {
		const [first, second, third] = entries.filter((entry) => entry.called)

		if (!first || !second || !third) throw new Error('The fixture needs three calls.')

		vi.mocked(race).mockImplementation(async ({ raceId: id }) => {
			if (id === first.raceId) throw new CivicUnavailable('No answer.')

			const at = id === third.raceId ? '2026-11-06T02:00:00.000Z' : '2026-11-05T02:00:00.000Z'

			return { ...called, id, calledAt: { at, locale: 'en', text: at } }
		})

		const latest = await latestCalls([{ ...result, entries: [first, second, third] }], 1)

		expect(latest).toMatchObject({ incomplete: true, calls: [{ entry: third }] })
	})

	it('keeps a bad answer distinct from an outage', async () => {
		vi.mocked(race).mockRejectedValueOnce(new SyntaxError('Invalid race.'))

		await expect(latestCalls([result], 5)).rejects.toThrow(SyntaxError)
	})

	it('leaves out a called race that gives no call time, because its last update is not when it was called', async () => {
		const delaware = entries.find((entry) => entry.region.key === 'de')

		if (delaware === undefined || !delaware.called) {
			throw new Error('The fixture has no called Delaware race.')
		}

		vi.mocked(race).mockImplementation(async ({ raceId: id }) =>
			id === delaware.raceId
				? { ...called, id, calledAt: null, updated: '2026-11-09T05:00:00.000Z' }
				: {
						...called,
						id,
						calledAt: {
							at: '2026-11-05T02:00:00.000Z',
							locale: 'en',
							text: 'Nov 4, 2026, 9:00 PM EST',
						},
					},
		)

		const { calls, incomplete } = await latestCalls([result], 5)

		expect(incomplete).toBe(true)

		expect(calls).toHaveLength(5)

		expect(calls.map((call) => call.entry.raceId)).not.toContain(delaware.raceId)

		expect(calls.every((call) => call.at === '2026-11-05T02:00:00.000Z')).toBe(true)
	})
})
