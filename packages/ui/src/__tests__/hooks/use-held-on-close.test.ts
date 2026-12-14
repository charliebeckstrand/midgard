import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useHeldOnClose } from '../../hooks/use-held-on-close'

type Props = { value: string | null }

/** The hook over a value whose `null` closes the panel, as a drawer target does. */
function renderHeld(value: string | null) {
	return renderHook(({ value }: Props) => useHeldOnClose(value, value !== null), {
		initialProps: { value },
	})
}

describe('useHeldOnClose', () => {
	it('gives the live value while open', () => {
		const { result, rerender } = renderHeld('a')

		expect(result.current).toBe('a')

		rerender({ value: 'b' })

		expect(result.current).toBe('b')
	})

	it('holds the value of the last open render after a close', () => {
		const { result, rerender } = renderHeld('a')

		rerender({ value: 'b' })

		rerender({ value: null })

		expect(result.current).toBe('b')
	})

	it('gives the new value from the first render of a reopen', () => {
		const { result, rerender } = renderHeld('a')

		rerender({ value: null })

		rerender({ value: 'c' })

		expect(result.current).toBe('c')
	})

	it('gives the closed value when the panel mounts closed', () => {
		const { result } = renderHeld(null)

		expect(result.current).toBeNull()
	})

	it('does not take a value that comes while closed', () => {
		const { result, rerender } = renderHook(
			({ value, open }: { value: string; open: boolean }) => useHeldOnClose(value, open),
			{ initialProps: { value: 'a', open: true } },
		)

		rerender({ value: 'reset', open: false })

		expect(result.current).toBe('a')
	})

	it('holds NaN without a render loop', () => {
		const { result, rerender } = renderHook(
			({ value, open }: { value: number; open: boolean }) => useHeldOnClose(value, open),
			{ initialProps: { value: 0, open: true } },
		)

		rerender({ value: Number.NaN, open: true })

		rerender({ value: 1, open: false })

		expect(result.current).toBeNaN()
	})
})
