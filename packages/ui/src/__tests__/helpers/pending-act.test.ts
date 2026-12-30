import { renderHook } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { deferred } from './deferred'
import { settleAct, trackedAct } from './pending-act'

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
