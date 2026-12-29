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

it('reads again after a read that fails', async () => {
	const read = vi
		.fn<() => Promise<string>>()
		.mockRejectedValueOnce(new Error('down'))
		.mockResolvedValue('up')

	const get = remember(1000, read)

	await expect(get('a')).rejects.toThrow('down')

	expect(await get('a')).toBe('up')
})
