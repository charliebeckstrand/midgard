import { describe, expect, it, vi } from 'vitest'

vi.mock('shared/mimir', () => ({ createMimirClient: () => ({}) }))

import { toBoardName } from '../api/leaderboard-api'

const TODAY = '20261116'

describe('toBoardName', () => {
	it.each([
		[{ seed: TODAY, mode: 'solo' }, 'solo'],
		[{ seed: 'k3x9q2', mode: 'solo' }, 'solo'],
		[{ seed: '20261115', mode: 'solo' }, 'solo'],
		[{ seed: 'k3x9q2', mode: 'vsCpu', beatCpu: true, difficulty: 'hard' }, 'hard'],
		[{ seed: TODAY, mode: 'vsCpu', beatCpu: true, difficulty: 'easy' }, 'easy'],
		[{ seed: 'k3x9q2', mode: 'vsCpu', beatCpu: true }, null],
		[{ seed: 'k3x9q2', mode: 'vsCpu', beatCpu: false, difficulty: 'normal' }, null],
		[{ seed: 'k3x9q2', mode: 'vsCpu' }, null],
	] as const)('puts %j on the %s board', (run, board) => {
		expect(toBoardName({ ...run, score: 10, today: TODAY })).toBe(board)
	})
})
