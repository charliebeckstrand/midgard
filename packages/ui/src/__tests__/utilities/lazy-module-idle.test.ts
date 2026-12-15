// @vitest-environment jsdom
// The idle load reads `requestIdleCallback` from the window.
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createLazyModule } from '../../utilities/lazy-module'

describe('createLazyModule in idle time', () => {
	it('swallows an idle load that fails, so the next load tries again', async () => {
		vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
			callback()

			return 1
		})

		const rejections: unknown[] = []

		const onRejection = (reason: unknown) => {
			rejections.push(reason)
		}

		process.on('unhandledRejection', onRejection)

		onTestFinished(() => {
			process.off('unhandledRejection', onRejection)
		})

		const importer = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce('module')

		const lazy = createLazyModule(importer)

		lazy.idle(0)

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(rejections).toEqual([])

		await expect(lazy.load()).resolves.toBe('module')
	})
})
