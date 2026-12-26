import { describe, expect, it } from 'vitest'
import type { Candidate } from '../types'
import {
	delegation,
	initials,
	isCalled,
	lead,
	marginLabel,
	surname,
	voteLeader,
} from '../utilities/race-math'

function candidate(party: string, percent: number, winner = false): Candidate {
	const slot = party === 'Democratic' ? 'blue' : party === 'Republican' ? 'red' : 'amber'

	return { name: party, party, slot, votes: percent * 100, percent, winner, incumbent: false }
}

const dLead = [candidate('Democratic', 55.2), candidate('Republican', 42.8)]

const iLead = [candidate('Independent', 50.5), candidate('Republican', 48)]

const noVotes = [candidate('Democratic', 0), candidate('Republican', 0)]

const unopposed = [candidate('Democratic', 100, true)]

/** A race for one seat. */
const forOne = (candidates: Candidate[]) => ({ candidates, seats: 1 })

describe('a race for two seats', () => {
	const forTwo = (candidates: Candidate[]) => ({ candidates, seats: 2 })

	it('is called once each seat has a winner', () => {
		const next = candidate('PSB', 19)

		const open = forTwo([candidate('PP', 30, true), candidate('PL', 29), next])

		expect(isCalled(open)).toBe(false)

		expect(isCalled(forTwo([candidate('PP', 30, true), candidate('PL', 29, true), next]))).toBe(
			true,
		)
	})

	it('gives the lead of the second candidate over the third, with the party of the second', () => {
		const race = forTwo([candidate('PP', 30), candidate('PL', 29), candidate('PSB', 19)])

		expect(lead(race)).toBe(10)

		expect(marginLabel('br', race)).toBe('PL+10.0')
	})

	it('is unopposed with no more candidates than seats', () => {
		const race = forTwo([candidate('PP', 60), candidate('PL', 40)])

		expect(lead(race)).toBeNull()

		expect(marginLabel('br', race)).toBe('Unopposed')
	})
})

describe('race math', () => {
	it('reads a call from the winner of a candidate', () => {
		expect(isCalled(forOne(dLead))).toBe(false)

		expect(isCalled(forOne(unopposed))).toBe(true)
	})

	it('gives the lead in points, and no lead to an unopposed race', () => {
		expect(lead(forOne(dLead))).toBeCloseTo(12.4)

		expect(lead(forOne(unopposed))).toBeNull()
	})

	it('labels a margin with the letter of the leading party', () => {
		expect(marginLabel('us', forOne(dLead))).toBe('D+12.4')

		expect(marginLabel('us', forOne(iLead))).toBe('I+2.5')

		expect(marginLabel('us', forOne(unopposed))).toBe('Unopposed')
	})

	it('gives no leader, no lead, and no margin to a race with no votes', () => {
		expect(voteLeader(dLead)).toBe(dLead[0])

		expect(voteLeader(noVotes)).toBeUndefined()

		expect(lead(forOne(noVotes))).toBeNull()

		expect(marginLabel('us', forOne(noVotes))).toBeNull()

		expect(marginLabel('us', forOne([candidate('Democratic', 0)]))).toBe('Unopposed')
	})

	it('counts no leader of a seat with no votes', () => {
		expect(delegation([noVotes, dLead])).toMatchObject({
			leads: [{ party: 'Democratic', seats: 1 }],
			total: 2,
		})
	})

	it('counts the called seats of a delegation by party, and the leaders of the seats not called', () => {
		const region = delegation([
			[candidate('Republican', 60, true), candidate('Democratic', 40)],
			[candidate('Republican', 55, true), candidate('Democratic', 45)],
			[candidate('Democratic', 70, true), candidate('Republican', 30)],
			[candidate('Democratic', 50), candidate('Republican', 49)],
		])

		expect(region).toEqual({
			parties: [
				{ party: 'Republican', slot: 'red', seats: 2 },
				{ party: 'Democratic', slot: 'blue', seats: 1 },
			],
			leads: [{ party: 'Democratic', slot: 'blue', seats: 1 }],
			called: 3,
			total: 4,
		})
	})

	it('reads the initials and the surname of a name past its suffix and its nickname', () => {
		expect(initials('Jon Ossoff')).toBe('JO')

		expect(initials('Nick Begich III')).toBe('NB')

		expect(initials('Thomas Kean Jr.')).toBe('TK')

		expect(initials('Henry J. Ward, III')).toBe('HW')

		expect(initials('James C. "Jim" McDermott')).toBe('JM')

		expect(initials('Ángel Pérez')).toBe('ÁP')

		expect(surname('Nick Begich III')).toBe('Begich')

		expect(surname('Stewart Cathey, Jr.')).toBe('Cathey')

		expect(surname('Prescription Dope Deaths Johnson, Jr')).toBe('Johnson')
	})
})
