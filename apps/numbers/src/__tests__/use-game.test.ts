// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useGame } from '../hooks/use-game'
import type { Difficulty } from '../utilities/game'
import { SLOTS, createGame } from '../utilities/game'

/** The deck of the seed `charlie`. */
const deck = createGame('charlie').deck

/** The slot of `value` in the end state of the run: its rank in the deck. */
const findRank = (value: number) => [...deck].sort((a, b) => a - b).indexOf(value)

describe('useGame', () => {
	it('waits for a draw when Auto-draw is off', () => {
		const { result } = renderHook(() => useGame('charlie', false, 'normal'))

		expect(result.current.status).toBe('ready')

		act(() => result.current.draw())

		expect(result.current.game.drawn).toBe(deck[0])

		expect(result.current.status).toBe('placing')
	})

	it('does not draw after a placement when Auto-draw is off', () => {
		const { result } = renderHook(() => useGame('charlie', false, 'normal'))

		act(() => result.current.draw())
		act(() => result.current.place(findRank(deck[0] ?? 0)))

		expect(result.current.game.drawn).toBeNull()

		expect(result.current.status).toBe('ready')
	})

	it('has the first draw in its first state when Auto-draw is on, so the server render shows it', () => {
		const drawn: Array<number | null> = []

		renderHook(() => {
			const controls = useGame('charlie', true, 'normal')

			drawn.push(controls.game.drawn)

			return controls
		})

		expect(drawn[0]).toBe(deck[0])
	})

	it('draws the next number in the update of a placement when Auto-draw is on', () => {
		const { result } = renderHook(() => useGame('charlie', true, 'normal'))

		act(() => result.current.place(findRank(deck[0] ?? 0)))

		expect(result.current.game.drawn).toBe(deck[1])

		expect(result.current.game.slots.filter((slot) => slot !== null)).toEqual([deck[0]])
	})

	it('draws the first number of the new seed after a reset when Auto-draw is on', () => {
		const { result } = renderHook(() => useGame('charlie', true, 'normal'))

		act(() => result.current.reset('k3x9q2'))

		expect(result.current.game.seed).toBe('k3x9q2')

		expect(result.current.game.drawn).toBe(createGame('k3x9q2').deck[0])
	})

	it('starts the same seed again from its start at a reset', () => {
		const { result } = renderHook(() => useGame('charlie', false, 'normal'))

		act(() => result.current.draw())
		act(() => result.current.reset('charlie'))

		expect(result.current.game.last).toBeNull()
	})

	it('does not draw after a reset when Auto-draw is off', () => {
		const { result } = renderHook(() => useGame('charlie', false, 'normal'))

		act(() => result.current.draw())
		act(() => result.current.reset('k3x9q2'))

		expect(result.current.game.drawn).toBeNull()

		expect(result.current.status).toBe('ready')
	})

	it('does not draw after the last placement when Auto-draw is on', () => {
		const { result } = renderHook(() => useGame('charlie', true, 'normal'))

		for (const value of deck) act(() => result.current.place(findRank(value)))

		expect(result.current.status).toBe('won')

		expect(result.current.game.drawn).toBeNull()

		expect(result.current.game.slots.every((slot) => slot !== null)).toBe(true)

		expect(deck).toHaveLength(SLOTS)
	})

	it('gives the run to onEnd once when it ends in a win', () => {
		const onEnd = vi.fn()

		const { result } = renderHook(() => useGame('charlie', true, 'normal', onEnd))

		for (const value of deck) act(() => result.current.place(findRank(value)))

		expect(onEnd).toHaveBeenCalledTimes(1)

		expect(onEnd.mock.calls[0]?.[0].slots.every((slot: number | null) => slot !== null)).toBe(true)
	})

	it('gives the run to onEnd when a draw ends it in a bust', () => {
		// A seed whose second number is smaller than its first, so the first in the
		// lowest slot leaves the second no slot.
		const seed = ['a', 'b', 'c', 'd', 'e', 'f'].find((name) => {
			const [first = 0, second = 0] = createGame(name).deck

			return second < first
		})

		const onEnd = vi.fn()

		const { result } = renderHook(() => useGame(seed ?? '', true, 'normal', onEnd))

		act(() => result.current.place(0))

		expect(result.current.status).toBe('bust')

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('does not give a run to onEnd that has not ended', () => {
		const onEnd = vi.fn()

		const { result } = renderHook(() => useGame('charlie', true, 'normal', onEnd))

		act(() => result.current.place(findRank(deck[0] ?? 0)))

		act(() => result.current.reset('other'))

		expect(onEnd).not.toHaveBeenCalled()
	})

	it('holds the level of the run from its first placement until the next run', () => {
		const { result, rerender } = renderHook(
			({ difficulty }: { difficulty: Difficulty }) => useGame('charlie', true, difficulty),
			{ initialProps: { difficulty: 'normal' } },
		)

		// The run has no placement, so it takes the change.
		rerender({ difficulty: 'easy' })

		expect(result.current.level).toBe('easy')

		act(() => result.current.place(findRank(deck[0] ?? 0)))

		rerender({ difficulty: 'hard' })

		act(() => result.current.place(findRank(deck[1] ?? 0)))

		expect(result.current.level).toBe('easy')

		act(() => result.current.reset('k3x9q2'))

		expect(result.current.level).toBe('hard')
	})

	it('gives onEnd the level that the run holds', () => {
		const onEnd = vi.fn()

		const { result, rerender } = renderHook(
			({ difficulty }: { difficulty: Difficulty }) => useGame('charlie', true, difficulty, onEnd),
			{ initialProps: { difficulty: 'easy' } },
		)

		act(() => result.current.place(findRank(deck[0] ?? 0)))

		rerender({ difficulty: 'hard' })

		for (const value of deck.slice(1)) act(() => result.current.place(findRank(value)))

		expect(onEnd).toHaveBeenCalledWith(result.current.game, 'easy')
	})
})
