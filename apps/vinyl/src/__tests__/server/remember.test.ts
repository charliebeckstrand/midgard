import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { remember } from '../../server/remember'

beforeEach(() => vi.useFakeTimers())

afterEach(() => vi.useRealTimers())

it('reads each key once in the span, also for two readers at one time', async () => {
	const read = vi.fn(async (key: string) => key.toUpperCase())

	const get = remember(1000, read)

	expect(await Promise.all([get('a'), get('a'), get('b')])).toEqual(['A', 'A', 'B'])

	expect(read).toHaveBeenCalledTimes(2)

	vi.advanceTimersByTime(1000)

	await get('a')

	expect(read).toHaveBeenCalledTimes(3)
})

it('stops the read only when its last reader leaves and lets a new reader start at once', async () => {
	const read = vi.fn(async (_key: string, _signal: AbortSignal) => 'answer')

	const get = remember(1000, read)

	const first = new AbortController()

	const last = new AbortController()

	const one = get('a', 'refresh', first.signal)

	const two = get('a', undefined, last.signal)

	first.abort()

	const signal = read.mock.calls[0]?.[1]

	expect(signal?.aborted).toBe(false)

	last.abort()

	expect(signal?.aborted).toBe(true)

	const next = get('a')

	await expect(one).rejects.toBe(first.signal.reason)

	await expect(two).rejects.toBe(last.signal.reason)

	expect(await next).toBe('answer')

	expect(get('a')).toBe(next)

	expect(read).toHaveBeenCalledTimes(2)
})

it('keeps the read for a reader without a signal', async () => {
	const read = vi.fn(async () => 'answer')

	const get = remember(1000, read)

	const reader = new AbortController()

	const cancelled = get('a', undefined, reader.signal)

	const kept = get('a')

	reader.abort()

	await expect(cancelled).rejects.toBe(reader.signal.reason)

	expect(await kept).toBe('answer')

	expect(get('a')).toBe(kept)

	expect(read).toHaveBeenCalledOnce()
})

it('shares a slow read past the span but does not reuse its answer after it ends', async () => {
	const read = vi.fn<() => Promise<string>>().mockResolvedValue('new')

	read.mockImplementationOnce(
		() => new Promise((resolve) => setTimeout(() => resolve('old'), 1500)),
	)

	const get = remember(1000, read)

	const first = get('a')

	await vi.advanceTimersByTimeAsync(1000)

	expect(get('a')).toBe(first)

	expect(get('a', 'refresh')).toBe(first)

	await vi.advanceTimersByTimeAsync(500)

	expect(await first).toBe('old')

	expect(await get('a')).toBe('new')

	expect(read).toHaveBeenCalledTimes(2)
})

it('reads again after it forgets, and keeps the new answer when the old read fails', async () => {
	let fail = (_error: Error) => {}

	const old = new Promise<string>((_, reject) => {
		fail = reject
	})

	const read = vi.fn<() => Promise<string>>().mockReturnValueOnce(old).mockResolvedValue('new')

	const get = remember(1000, read)

	const first = get('a')

	get.forget()

	expect(await get('a')).toBe('new')

	fail(new Error('down'))

	await expect(first).rejects.toThrow('down')

	await get('a')

	expect(read).toHaveBeenCalledTimes(2)
})

it('reads again after a read that fails', async () => {
	const read = vi
		.fn<() => Promise<string>>()
		.mockRejectedValueOnce(new Error('down'))
		.mockResolvedValue('up')

	const get = remember(1000, read)

	await expect(get('a')).rejects.toThrow('down')

	expect(await get('a')).toBe('up')
})

it('shares a refresh with a read of the same key and keeps the other keys', async () => {
	const read = vi.fn(async (key: string) => key)

	const get = remember(1000, read)

	await get('b')

	const first = get('a')

	expect(get('a', 'refresh')).toBe(first)

	await first

	const next = get('a', 'refresh')

	expect(next).not.toBe(first)

	expect(get('a')).toBe(next)

	await get('b')

	expect(read.mock.calls.map(([key]) => key)).toEqual(['b', 'a', 'a'])
})

it('lets the next reader try again after a shared refresh fails', async () => {
	const read = vi.fn<() => Promise<string>>().mockResolvedValue('up')

	const get = remember(1000, read)

	await get('a')

	read.mockRejectedValueOnce(new Error('down'))

	const refresh = get('a', 'refresh')

	expect(get('a', 'refresh')).toBe(refresh)

	await expect(refresh).rejects.toThrow('down')

	expect(await get('a')).toBe('up')

	expect(read).toHaveBeenCalledTimes(3)
})
