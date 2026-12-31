import { setImmediate } from 'node:timers/promises'
import { renderHook, act as rtlAct } from '@testing-library/react'
import { act, useState } from 'react'
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest'
import { deferred } from './deferred'
import { settleAct, trackedAct, waitForPreviousFile } from './pending-act'

it('commits the pending update before cleanup reads the tree', async () => {
	const { result } = renderHook(() => useState(0))

	const scan = deferred<number>()

	const update = trackedAct(async () => {
		const value = await scan.promise

		result.current[1](value)

		return value
	})

	const cleanup = settleAct().then(() => result.current[0])

	scan.resolve(42)

	expect(await cleanup).toBe(42)

	expect(await update).toBe(42)
})

it('reports a rejected scan to its caller and still lets cleanup run', async () => {
	const scan = deferred()

	const result = trackedAct(() => scan.promise)

	const cleanup = settleAct()

	scan.reject(new Error('scan failed'))

	await expect(result).rejects.toThrow('scan failed')

	await expect(cleanup).resolves.toBeUndefined()
})

for (const [name, run] of [
	['React', act],
	['Testing Library', rtlAct],
] as const) {
	it(`waits for an update inside ${name} act before the next render`, async () => {
		const gate = deferred()
		const update = Promise.resolve(
			run(async () => {
				await gate.promise
			}),
		)

		// Awaiting act subscribes to React's thenable in a microtask.
		await Promise.resolve()

		const next = settleAct().then(() => renderHook(() => 42).result.current)

		gate.resolve()

		await update

		expect(await next).toBe(42)
	})
}

// Leave the queue in the state of an import wait that outlives cleanup.
// No test here calls settleAct. The setup must wait before the next render.
describe('an act scope that outlives cleanup', { shuffle: false }, () => {
	let pending: Promise<void> | undefined

	it('starts after the last cleanup hook', () => {
		onTestFinished(() => {
			pending = trackedAct(() => setImmediate())
		})

		expect(pending).toBeUndefined()
	})

	it('ends before the next test renders', async () => {
		const value = renderHook(() => 42).result.current

		await pending

		expect(value).toBe(42)
	})
})

// Use one suite for each file so the order holds under shuffle and both
// suites use the same React queue. Capture the render before beforeEach.
describe('an act scope that outlives a file', { shuffle: false }, () => {
	let pending: Promise<void> | undefined

	it('leaves a scope after cleanup', () => {
		onTestFinished(() => {
			pending = trackedAct(() => setImmediate())
		})

		expect(pending).toBeUndefined()
	})

	describe('the next file', () => {
		let value: number | null

		waitForPreviousFile()

		beforeAll(() => {
			value = renderHook(() => 42).result.current
		})

		it('can render in beforeAll', async () => {
			await pending

			expect(value).toBe(42)
		})
	})
})
