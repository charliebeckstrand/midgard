import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useInitialTarget } from '../../hooks/use-initial-target'

/** Renders the hook. `rerender` takes the next `current`. */
function renderTarget(current: boolean) {
	return renderHook(({ current }) => useInitialTarget(current), { initialProps: { current } })
}

describe('useInitialTarget', () => {
	it('makes the item that is current at mount the target', () => {
		expect(renderTarget(true).result.current).toBe(true)
	})

	it('drops the target when the item is no longer current, and does not take it again', () => {
		const { result, rerender } = renderTarget(true)

		rerender({ current: false })

		expect(result.current).toBe(false)

		rerender({ current: true })

		expect(result.current).toBe(false)
	})

	// A browser that applies a new target again would scroll on a later selection.
	it('does not make an item that becomes current after mount the target', () => {
		const { result, rerender } = renderTarget(false)

		rerender({ current: true })

		expect(result.current).toBe(false)
	})
})
