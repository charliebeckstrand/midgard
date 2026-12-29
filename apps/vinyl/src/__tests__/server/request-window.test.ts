import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Priority } from '../../server/request-window'
import { createRequestWindow } from '../../server/request-window'

beforeEach(() => {
	vi.useFakeTimers()

	return () => vi.useRealTimers()
})

/** Asks a queue of two requests each second for a turn for each name, and records the order of the starts. */
function setup() {
	const next = createRequestWindow(2, 1000)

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
})
