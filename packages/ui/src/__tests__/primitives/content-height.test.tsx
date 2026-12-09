import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ContentHeightContext, useContentHeightClaim } from '../../primitives/content'

describe('useContentHeightClaim', () => {
	const inBox = ({ children }: { children: ReactNode }) => (
		<ContentHeightContext value={true}>{children}</ContentHeightContext>
	)

	it('returns false outside a box', () => {
		const { result } = renderHook(() => useContentHeightClaim(true))

		expect(result.current).toBe(false)
	})

	it('returns false while the widget does not want the height', () => {
		const { result } = renderHook(() => useContentHeightClaim(false), { wrapper: inBox })

		expect(result.current).toBe(false)
	})

	it('returns true in a box when the widget wants the height', () => {
		const { result } = renderHook(() => useContentHeightClaim(true), { wrapper: inBox })

		expect(result.current).toBe(true)
	})
})
