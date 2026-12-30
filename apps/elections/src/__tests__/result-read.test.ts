import { expect, it, vi } from 'vitest'
import { readResult } from '../utilities/result-read'
import { deferred } from './fixtures/deferred'

it('marks a read before the result arrives', async () => {
	const clock = vi.spyOn(Date, 'now').mockReturnValue(100)
	const pending = deferred<string>()

	try {
		const read = readResult(() => pending.promise)

		clock.mockReturnValue(200)
		pending.resolve('result')

		await expect(read).resolves.toEqual({ data: 'result', readAt: 100 })
	} finally {
		clock.mockRestore()
	}
})
