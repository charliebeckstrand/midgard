import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Priority } from '../../server/request-queue'
import { createRequestQueue } from '../../server/request-queue'

beforeEach(() => {
	vi.useFakeTimers()

	return () => vi.useRealTimers()
})

/** Asks a queue for a turn for each name, and records the order of the starts. */
function setup() {
	const next = createRequestQueue(1000)

	const started: string[] = []

	const ask = (name: string, priority: Priority = 'reader') =>
		void next(priority).then(() => started.push(name))

	return { ask, started }
}

describe('createRequestQueue', () => {
	it('starts the first request at once, and one more after each interval', async () => {
		const { ask, started } = setup()

		ask('a')

		ask('b')

		await vi.advanceTimersByTimeAsync(0)

		expect(started).toEqual(['a'])

		await vi.advanceTimersByTimeAsync(999)

		expect(started).toEqual(['a'])

		await vi.advanceTimersByTimeAsync(1)

		expect(started).toEqual(['a', 'b'])
	})

	it('starts the newest request first', async () => {
		const { ask, started } = setup()

		for (const name of ['a', 'b', 'c']) ask(name)

		await vi.advanceTimersByTimeAsync(2000)

		expect(started).toEqual(['a', 'c', 'b'])
	})

	it('starts a request in the background only when no reader waits', async () => {
		const { ask, started } = setup()

		ask('a')

		ask('fill', 'background')

		ask('b')

		ask('c')

		await vi.advanceTimersByTimeAsync(3000)

		expect(started).toEqual(['a', 'c', 'b', 'fill'])
	})

	it('holds a request that comes in the interval after the last one', async () => {
		const { ask, started } = setup()

		ask('a')

		await vi.advanceTimersByTimeAsync(500)

		ask('b')

		await vi.advanceTimersByTimeAsync(499)

		expect(started).toEqual(['a'])

		await vi.advanceTimersByTimeAsync(1)

		expect(started).toEqual(['a', 'b'])
	})

	it('starts a request at once after a rest', async () => {
		const { ask, started } = setup()

		ask('a')

		await vi.advanceTimersByTimeAsync(5000)

		ask('b')

		await vi.advanceTimersByTimeAsync(0)

		expect(started).toEqual(['a', 'b'])
	})
})
