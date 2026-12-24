// @vitest-environment node
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { GameBoardProps } from '../components/game-board'
import { RunPage } from '../components/game-frame'
import { savedRunCookie } from '../utilities/saved-run'

const jar = vi.hoisted(() => new Map<string, string>())

vi.mock('auth', () => ({ getSession: async () => undefined }))

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
	}),
}))

vi.mock('../components/numbers-header', () => ({ NumbersHeader: () => null }))

vi.mock('../components/run-preload', () => ({ RunPreloadProvider: () => null }))

// The board shows the level of the run that it gets, or `none`.
vi.mock('../components/game-board', () => ({
	GameBoard: ({ saved }: GameBoardProps) => saved?.difficulty ?? 'none',
}))

describe('RunPage', () => {
	it.each([
		['solo', false, 'easy'],
		['against the CPU', true, 'hard'],
	])(
		'gives the board the run of the cookie of its seed and its mode: %s',
		async (_, vsCpu, level) => {
			jar.set(savedRunCookie('charlie', false), 'easy.drawn.9')

			jar.set(savedRunCookie('charlie', true), 'hard.drawn.9')

			const load = async (seed: string) =>
				renderToString(await RunPage({ params: Promise.resolve({ seed }), vsCpu }))

			expect(await load('charlie')).toContain(level)

			expect(await load('other')).toContain('none')
		},
	)
})
