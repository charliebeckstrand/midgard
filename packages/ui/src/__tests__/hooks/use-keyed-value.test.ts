import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { createKeyedStore } from '../../utilities/keyed-store'

/** A store that reads the open keys of `open`. */
function openStore(open: readonly number[]) {
	return createKeyedStore((key: number) => open.includes(key))
}

describe('useKeyedValue', () => {
	it('follows a change of the key 0', () => {
		const store = openStore([])

		const { result } = renderHook(() => useKeyedValue(store, 0))

		act(() => store.publish((key) => [0].includes(key)))

		expect(result.current).toBe(true)
	})

	it('reads the fallback, not the store, when the key is undefined', () => {
		const store = createKeyedStore((key: number | undefined) => key === undefined)

		const { result } = renderHook(() => useKeyedValue(store, undefined, false))

		expect(result.current).toBe(false)
	})

	it('follows the new key after the key changes', () => {
		const store = openStore([])

		const { result, rerender } = renderHook(({ key }) => useKeyedValue(store, key), {
			initialProps: { key: 1 },
		})

		rerender({ key: 2 })

		act(() => store.publish((key) => [2].includes(key)))

		expect(result.current).toBe(true)
	})
})
