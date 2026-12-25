import { renderHook } from '@testing-library/react'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The setup gives each jsdom suite an instant double, so the test loads the real hook.
const { usePainted } =
	await vi.importActual<typeof import('../../hooks/use-painted')>('../../hooks/use-painted')

describe('usePainted', () => {
	let callbacks: Map<number, () => void>

	/** Runs the callbacks of one frame. A callback that they request is in the next frame. */
	function runFrame() {
		const due = [...callbacks.values()]

		callbacks.clear()

		act(() => {
			for (const callback of due) callback()
		})
	}

	beforeEach(() => {
		let id = 0

		callbacks = new Map()

		vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
			id += 1

			callbacks.set(id, callback)

			return id
		})

		vi.stubGlobal('cancelAnimationFrame', (handle: number) => callbacks.delete(handle))
	})

	it('gives a value in the frame after the one that paints its commit', () => {
		const { result } = renderHook(() => usePainted(true, null))

		expect(result.current).toBeNull()

		runFrame()

		expect(result.current).toBeNull()

		runFrame()

		expect(result.current).toBe(true)
	})

	it('drops a change that goes back before its paint', () => {
		const { result, rerender } = renderHook(
			({ value }: { value: boolean }) => usePainted(value, true),
			{ initialProps: { value: true } },
		)

		rerender({ value: false })

		runFrame()

		rerender({ value: true })

		runFrame()

		runFrame()

		expect(result.current).toBe(true)

		expect(callbacks.size).toBe(0)
	})

	it('gives each change after its paint, also a change back to the first value', () => {
		const { result, rerender } = renderHook(
			({ value }: { value: boolean }) => usePainted(value, true),
			{ initialProps: { value: true } },
		)

		for (const value of [false, true]) {
			rerender({ value })

			expect(result.current).toBe(!value)

			runFrame()

			runFrame()

			expect(result.current).toBe(value)
		}
	})
})
