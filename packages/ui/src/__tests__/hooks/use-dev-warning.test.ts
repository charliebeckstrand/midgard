import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDevWarning } from '../../hooks/use-dev-warning'

describe('useDevWarning', () => {
	it('warns again when the message changes while the setting holds', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { rerender } = renderHook(({ message }) => useDevWarning(true, message), {
			initialProps: { message: 'first' },
		})

		rerender({ message: 'second' })

		expect(warn.mock.calls).toEqual([['first'], ['second']])
	})
})
