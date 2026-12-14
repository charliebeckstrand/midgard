import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useOffcanvas } from '../../hooks/use-offcanvas'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { BREAKPOINT_WIDTHS, adaptive } from '../../utilities/responsive'
import { stubMatchMedia } from '../helpers'

describe('useOffcanvas', () => {
	it('starts closed, opens through setOpen(true), and closes through close()', () => {
		const { result } = renderHook(() => useOffcanvas())

		expect(result.current.open).toBe(false)

		act(() => {
			result.current.setOpen(true)
		})

		expect(result.current.open).toBe(true)

		act(() => {
			result.current.close()
		})

		expect(result.current.open).toBe(false)
	})

	it('returns a stable close reference across renders', () => {
		const { result, rerender } = renderHook(() => useOffcanvas())

		const first = result.current.close

		rerender()

		expect(result.current.close).toBe(first)
	})

	it('reports both ends of the open state', () => {
		const onOpenChange = vi.fn()

		const { result } = renderHook(() => useOffcanvas({ onOpenChange }))

		// Mounting closed is not a transition, so there is nothing to report yet.
		expect(onOpenChange).not.toHaveBeenCalled()

		act(() => {
			result.current.setOpen(true)
		})

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		act(() => {
			result.current.close()
		})

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		expect(onOpenChange).toHaveBeenCalledTimes(2)
	})

	it('says nothing when a set leaves the flag where it already was', () => {
		const onOpenChange = vi.fn()

		const { result } = renderHook(() => useOffcanvas({ onOpenChange }))

		act(() => {
			result.current.close()
		})

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})

type MqlMock = Pick<
	MediaQueryList,
	'matches' | 'media' | 'addEventListener' | 'removeEventListener'
>

/**
 * Serves one caller-owned `MediaQueryList` for every query.
 *
 * Named apart from the `stubMatchMedia` helper on the test barrel, which it
 * would otherwise shadow: that one builds a fresh inert list per query from a
 * predicate, and these cases need one object they keep a handle on, so they can
 * flip `matches` and fire the listener the hook registered.
 */
function stubFixedMediaQuery(mql: MqlMock): void {
	const partial: Partial<MediaQueryList> = mql

	vi.stubGlobal(
		'matchMedia',
		vi.fn((_query: string): MediaQueryList => partial as MediaQueryList),
	)
}

/**
 * Stubs `matchMedia`, and returns the mock plus `cross`: set
 * the query's verdict and fire the listener the hook registered. Call before
 * `renderHook`; `cross` reads the captured handler when it runs, not when it is built.
 */
function stubViewportCrossing(): { mql: MqlMock; cross: (matches: boolean) => void } {
	let handler: (() => void) | undefined

	const mql = {
		matches: false,
		media: '',
		addEventListener: vi.fn((_: string, next: () => void) => {
			handler = next
		}),
		removeEventListener: vi.fn(),
	}

	stubFixedMediaQuery(mql)

	return {
		mql,
		cross: (matches: boolean) => {
			mql.matches = matches

			handler?.()
		},
	}
}

describe('useOffcanvas: breakpoint listener', () => {
	it('auto-closes when the viewport widens to the lg breakpoint', () => {
		const { cross } = stubViewportCrossing()

		const { result } = renderHook(() => useOffcanvas())

		act(() => {
			result.current.setOpen(true)
		})

		expect(result.current.open).toBe(true)

		act(() => {
			cross(true)
		})

		expect(result.current.open).toBe(false)
	})

	it('stays open when the media query reports non-match', () => {
		const { cross } = stubViewportCrossing()

		const { result } = renderHook(() => useOffcanvas())

		act(() => {
			result.current.setOpen(true)
		})

		act(() => {
			cross(false)
		})

		expect(result.current.open).toBe(true)
	})

	it('reports the auto-close, a route no caller drove', () => {
		const { cross } = stubViewportCrossing()

		const onOpenChange = vi.fn()

		const { result } = renderHook(() => useOffcanvas({ onOpenChange }))

		act(() => {
			result.current.setOpen(true)
		})

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		act(() => {
			cross(true)
		})

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		expect(onOpenChange).toHaveBeenCalledTimes(2)
	})

	it('stays open at each width when the layout is a drawer at each width', () => {
		const { cross } = stubViewportCrossing()

		const { result } = renderHook(() => useOffcanvas({ layout: 'drawer' }))

		act(() => {
			result.current.setOpen(true)
		})

		act(() => {
			cross(true)
		})

		expect(result.current.open).toBe(true)
	})

	it('keeps the drawer closed while the layout is inline', () => {
		stubMatchMedia(() => false)

		const { result } = renderHook(() => useOffcanvas({ layout: 'inline' }))

		act(() => {
			result.current.setOpen(true)
		})

		expect(result.current.open).toBe(false)
	})

	it('watches the breakpoint where the layout turns inline', () => {
		const matchMedia = stubMatchMedia(() => false)

		renderHook(() => useOffcanvas({ layout: adaptive({ compact: 'drawer', medium: 'inline' }) }))

		expect(matchMedia).toHaveBeenCalledWith(`(min-width: ${BREAKPOINT_WIDTHS.sm})`)
	})

	// Below the first breakpoint that the map names, the panel is a drawer.
	it('takes drawer where the layout names no initial value', () => {
		stubMatchMedia(() => false)

		const { result } = renderHook(() => useOffcanvas({ layout: { md: 'inline' } }))

		expect(result.current.layout).toMatchObject({ initial: 'drawer' })

		act(() => {
			result.current.setOpen(true)
		})

		expect(result.current.open).toBe(true)
	})

	it('reads a new layout', () => {
		stubMatchMedia(() => false)

		const { result, rerender } = renderHook(({ layout }) => useOffcanvas({ layout }), {
			initialProps: { layout: 'drawer' as OffcanvasLayout },
		})

		rerender({ layout: 'inline' })

		expect(result.current.inline).toBe(true)
	})

	it('watches the lg breakpoint in the unit Tailwind emits', () => {
		const matchMedia = stubMatchMedia(() => false)

		renderHook(() => useOffcanvas())

		expect(matchMedia).toHaveBeenCalledWith(`(min-width: ${BREAKPOINT_WIDTHS.lg})`)
	})

	it('removes the change listener on unmount', () => {
		const { mql } = stubViewportCrossing()

		const { unmount } = renderHook(() => useOffcanvas())

		unmount()

		expect(mql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
	})
})
