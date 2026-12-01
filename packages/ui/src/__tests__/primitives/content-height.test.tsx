import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ContentHeightContext, useContentHeightClaim } from '../../primitives/content'
import { act } from '../helpers'

describe('useContentHeightClaim', () => {
	const setup = (initial: { wants: boolean; available: boolean }) => {
		let available = initial.available

		const listeners = new Set<() => void>()

		const release = vi.fn()

		const claim = vi.fn(() => release)

		const host = {
			available: () => available,
			subscribe: (onChange: () => void) => {
				listeners.add(onChange)

				return () => listeners.delete(onChange)
			},
			claim,
		}

		const wrapper = ({ children }: { children: ReactNode }) => (
			<ContentHeightContext value={host}>{children}</ContentHeightContext>
		)

		const view = renderHook(({ wants }) => useContentHeightClaim(wants), {
			initialProps: { wants: initial.wants },
			wrapper,
		})

		const toggle = (next: boolean) =>
			act(() => {
				available = next

				for (const listener of listeners) listener()
			})

		return { ...view, claim, release, toggle }
	}

	it('returns false and claims nothing outside a box', () => {
		const { result } = renderHook(() => useContentHeightClaim(true))

		expect(result.current).toBe(false)
	})

	it('claims nothing while the box is not available', () => {
		const { result, claim } = setup({ wants: true, available: false })

		expect(result.current).toBe(false)

		expect(claim).not.toHaveBeenCalled()
	})

	it('claims nothing while the widget does not want the height', () => {
		const { result, claim } = setup({ wants: false, available: true })

		expect(result.current).toBe(false)

		expect(claim).not.toHaveBeenCalled()
	})

	it('holds the claim only while the widget wants it and the box is available', () => {
		const { result, claim, release, toggle, rerender } = setup({ wants: true, available: true })

		expect(result.current).toBe(true)

		expect(claim).toHaveBeenCalledTimes(1)

		toggle(false)

		expect(result.current).toBe(false)

		expect(release).toHaveBeenCalledTimes(1)

		toggle(true)

		expect(claim).toHaveBeenCalledTimes(2)

		rerender({ wants: false })

		expect(result.current).toBe(false)

		expect(release).toHaveBeenCalledTimes(2)
	})

	it('gives the claim back on unmount', () => {
		const { unmount, release } = setup({ wants: true, available: true })

		unmount()

		expect(release).toHaveBeenCalledTimes(1)
	})
})
