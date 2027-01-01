import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Priority } from '../../server/request-window'
import { createRequestWindow } from '../../server/request-window'

beforeEach(() => {
	vi.useFakeTimers()

	return () => vi.useRealTimers()
})

/** Asks a queue of two requests each second, with `kept` of them for the readers, for a turn for each name, and records the order of the starts. */
function setup(kept = 0) {
	const { nextTurn: next } = createRequestWindow(2, 1000, kept)

	const started: string[] = []

	const ask = (name: string, priority: Priority = 'reader') =>
		void next(priority).then(() => started.push(name))

	return { ask, started }
}

describe('createRequestWindow', () => {
	it('starts requests at once up to the limit, and holds the next one', async () => {
		const { ask, started } = setup()

		for (const name of ['a', 'b', 'c']) ask(name)

		await vi.advanceTimersByTimeAsync(999)

		expect(started).toEqual(['a', 'b'])

		await vi.advanceTimersByTimeAsync(1)

		expect(started).toEqual(['a', 'b', 'c'])
	})

	it('drops cancelled readers without taking the next turn from a waiting request', async () => {
		const { nextTurn: next } = createRequestWindow(1, 1000, 0)

		await expect(next('reader', AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })

		await next('reader')

		const waiting = vi.fn()

		void next('background').then(waiting)

		const reader = new AbortController()

		const cancelled = next('reader', reader.signal)

		reader.abort()

		const result = vi.fn()

		void cancelled.catch(result)

		await vi.advanceTimersByTimeAsync(0)

		expect(result).toHaveBeenCalledWith(reader.signal.reason)

		expect(waiting).not.toHaveBeenCalled()

		await vi.advanceTimersByTimeAsync(1000)

		expect(waiting).toHaveBeenCalledOnce()
	})

	it('counts each request from its own start', async () => {
		const { ask, started } = setup()

		ask('a')

		await vi.advanceTimersByTimeAsync(600)

		for (const name of ['b', 'c', 'd']) ask(name)

		await vi.advanceTimersByTimeAsync(400)

		expect(started).toEqual(['a', 'b', 'd'])

		await vi.advanceTimersByTimeAsync(599)

		expect(started).toEqual(['a', 'b', 'd'])

		await vi.advanceTimersByTimeAsync(1)

		expect(started).toEqual(['a', 'b', 'd', 'c'])
	})

	it('starts a request in the background only when no reader waits', async () => {
		const { ask, started } = setup()

		for (const name of ['a', 'b']) ask(name)

		ask('move', 'background')

		ask('c')

		ask('d')

		await vi.advanceTimersByTimeAsync(2000)

		expect(started).toEqual(['a', 'b', 'd', 'c', 'move'])
	})

	it('leaves turns for the readers while the background has more requests', async () => {
		const { ask, started } = setup(1)

		for (const name of ['move 1', 'move 2']) ask(name, 'background')

		await vi.advanceTimersByTimeAsync(500)

		expect(started).toEqual(['move 1'])

		ask('open')

		await vi.advanceTimersByTimeAsync(0)

		expect(started).toEqual(['move 1', 'open'])

		await vi.advanceTimersByTimeAsync(999)

		expect(started).toEqual(['move 1', 'open'])

		await vi.advanceTimersByTimeAsync(1)

		expect(started).toEqual(['move 1', 'open', 'move 2'])
	})

	it('tells whether a request can start and leave turns for others', async () => {
		const { nextTurn, hasTurns } = createRequestWindow(3, 1000, 0)

		expect([hasTurns(0), hasTurns(2), hasTurns(3)]).toEqual([true, true, false])

		await nextTurn('reader')

		expect([hasTurns(0), hasTurns(2)]).toEqual([true, false])

		await vi.advanceTimersByTimeAsync(1000)

		expect(hasTurns(2)).toBe(true)
	})
})
