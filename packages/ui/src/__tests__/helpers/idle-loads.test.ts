// @vitest-environment node

import { EventEmitter } from 'node:events'
import type { Page } from 'playwright'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { waitForIdleLoads } from '../docs-build/helpers/idle-loads'
import { deferred } from './deferred'

/** A page whose idle callback and network events the case controls. */
function makePage() {
	const evaluate = vi.fn(() => Promise.resolve())

	const events = Object.assign(new EventEmitter(), {
		evaluate,
		url: () => 'https://docs.test/grid',
	})

	const tab = events as unknown as Page

	const checkCleanup = () => {
		expect(events.eventNames()).toEqual([])

		expect(vi.getTimerCount()).toBe(0)
	}

	return { tab, events, evaluate, checkCleanup }
}

describe('waitForIdleLoads', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
	})

	it('waits for a full quiet period after the idle callback', async () => {
		const { tab, evaluate, checkCleanup } = makePage()
		const idle = deferred()
		const ready = vi.fn()

		evaluate.mockReturnValueOnce(idle.promise)

		const wait = waitForIdleLoads(tab, { limit: 2000 }).then(ready)

		await vi.advanceTimersByTimeAsync(600)
		idle.resolve()
		await vi.advanceTimersByTimeAsync(499)

		expect(ready).not.toHaveBeenCalled()

		await vi.advanceTimersByTimeAsync(1)

		expect(ready).toHaveBeenCalledOnce()

		await wait
		checkCleanup()
	})

	it.each(['requestfinished', 'requestfailed'])(
		'starts a new round after a late request ends with %s',
		async (event) => {
			const { tab, events, evaluate, checkCleanup } = makePage()
			const request = { url: () => 'https://docs.test/editor.js' }
			const ready = vi.fn()

			const wait = waitForIdleLoads(tab, { limit: 2000 }).then(ready)

			await vi.advanceTimersByTimeAsync(450)
			events.emit('request', request)
			await vi.advanceTimersByTimeAsync(100)
			events.emit(event, request)
			await vi.advanceTimersByTimeAsync(499)

			expect(evaluate).toHaveBeenCalledOnce()

			await vi.advanceTimersByTimeAsync(500)

			expect(evaluate).toHaveBeenCalledTimes(2)

			expect(ready).not.toHaveBeenCalled()

			await vi.advanceTimersByTimeAsync(1)

			expect(ready).toHaveBeenCalledOnce()

			await wait
			checkCleanup()
		},
	)

	it('reports the page and the requests still in flight at the limit', async () => {
		const { tab, events, checkCleanup } = makePage()
		const failed = vi.fn()
		const wait = waitForIdleLoads(tab, { limit: 650 }).catch(failed)

		events.emit('request', { url: () => 'https://docs.test/editor.js' })
		events.emit('request', { url: () => 'https://docs.test/data.js' })
		await vi.advanceTimersByTimeAsync(649)

		expect(failed).not.toHaveBeenCalled()

		await vi.advanceTimersByTimeAsync(1)

		expect(failed).toHaveBeenCalledWith(
			expect.objectContaining({
				message: expect.stringMatching(/grid.*650 ms.*editor\.js.*data\.js.*started.*data\.js/),
			}),
		)

		await wait
		checkCleanup()
	})

	it('keeps one deadline across rounds even when no request is left', async () => {
		const { tab, events, evaluate, checkCleanup } = makePage()
		const request = { url: () => 'https://docs.test/editor.js' }
		const failed = vi.fn()
		const wait = waitForIdleLoads(tab, { limit: 1100 }).catch(failed)

		await vi.advanceTimersByTimeAsync(200)
		events.emit('request', request)
		events.emit('requestfinished', request)
		await vi.advanceTimersByTimeAsync(900)

		expect(evaluate).toHaveBeenCalledTimes(2)

		expect(failed).toHaveBeenCalledWith(
			expect.objectContaining({ message: expect.stringMatching(/none.*ended.*editor\.js/) }),
		)

		await wait
		checkCleanup()
	})

	it('fails at the limit even if the idle callback has not run', async () => {
		const { tab, evaluate, checkCleanup } = makePage()
		const idle = deferred()
		const failed = vi.fn()

		evaluate.mockReturnValueOnce(idle.promise)

		const wait = waitForIdleLoads(tab, { limit: 650 }).catch(failed)

		await vi.advanceTimersByTimeAsync(650)

		expect(failed).toHaveBeenCalledWith(
			expect.objectContaining({ message: expect.stringMatching(/none.*no request observed/) }),
		)

		idle.resolve()
		await wait
		checkCleanup()
	})

	it('does not accept a quiet period that ends at the deadline', async () => {
		const { tab, checkCleanup } = makePage()
		const failed = vi.fn()
		const wait = waitForIdleLoads(tab, { limit: 500 }).catch(failed)

		await vi.advanceTimersByTimeAsync(500)

		expect(failed).toHaveBeenCalledOnce()

		await wait
		checkCleanup()
	})

	it('rejects when the quiet timer fires first but the wait resumes at the deadline', async ({
		signal,
	}) => {
		const { tab, checkCleanup } = makePage()
		const wait = waitForIdleLoads(tab, { limit: 501 })

		await vi.advanceTimersByTimeAsync(0)
		signal.throwIfAborted()

		// Fire the quiet timer, then move the clock before the promise resumes.
		vi.advanceTimersByTime(500)
		vi.setSystemTime(Date.now() + 1)

		await expect(wait).rejects.toThrow('did not settle in 501 ms')
		checkCleanup()
	})

	it('keeps the error of the page and removes the listeners', async () => {
		const { tab, evaluate, checkCleanup } = makePage()
		const error = new Error('Page closed')

		evaluate.mockRejectedValueOnce(error)

		await expect(waitForIdleLoads(tab, { limit: 2000 })).rejects.toBe(error)

		checkCleanup()
	})
})
