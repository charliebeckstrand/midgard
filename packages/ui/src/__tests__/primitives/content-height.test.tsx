import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ContentHeightProvider, useContentHeightClaim } from '../../primitives/content'
import { PortalScopeContext } from '../../primitives/portal/context'

describe('useContentHeightClaim', () => {
	const inBox = ({ children }: { children: ReactNode }) => (
		<ContentHeightProvider value={true}>{children}</ContentHeightProvider>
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

	it('returns false in a portal that the box opens', () => {
		const inPortal = ({ children }: { children: ReactNode }) =>
			inBox({ children: <PortalScopeContext value="dialog">{children}</PortalScopeContext> })

		const { result } = renderHook(() => useContentHeightClaim(true), { wrapper: inPortal })

		expect(result.current).toBe(false)
	})

	it('returns true in a box inside a portal', () => {
		const boxInPortal = ({ children }: { children: ReactNode }) => (
			<PortalScopeContext value="dialog">{inBox({ children })}</PortalScopeContext>
		)

		const { result } = renderHook(() => useContentHeightClaim(true), { wrapper: boxInPortal })

		expect(result.current).toBe(true)
	})
})
