import { describe, expect, it, vi } from 'vitest'

const { GET } = vi.hoisted(() => ({ GET: vi.fn() }))

vi.mock('shared/mimir', () => ({ createMimirClient: () => ({ GET }) }))

vi.mock('shared/auth', () => ({ unwrap: (call: Promise<unknown>) => call }))

import { readBoard, toBoardName } from '../api/leaderboard-api'

const TODAY = '20261116'

describe('readBoard', () => {
	it.each([
		['solo', { date: TODAY, mode: 'solo' }],
		['easy', { date: TODAY, mode: 'vsCpu', difficulty: 'easy' }],
		['hard', { date: TODAY, mode: 'vsCpu', difficulty: 'hard' }],
	] as const)('reads the %s board with the query %j', async (board, query) => {
		await readBoard(TODAY, board)

		expect(GET).toHaveBeenLastCalledWith('/api/games/numbers/daily', { params: { query } })
	})
})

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
