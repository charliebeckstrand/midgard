import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { DirectionContext } from '../../primitives/direction/context'
import { attach } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

/**
 * The read of the direction, and its update on a `dir` change. The read
 * stops at the nearest valid `dir` attribute, so a render does not make the
 * browser compute the style of the page. The server reads left to right, and
 * a target wins over the direction scope. `browser/shared-observers.test.tsx`
 * asserts the shared observer.
 */

/** A `span` in a `div` that carries `dir`. */
function makeInDir(dir: string) {
	const host = attach(document.createElement('div'))

	host.setAttribute('dir', dir)

	return host.appendChild(document.createElement('span'))
}

describe('useIsRtl', () => {
	it('reads the nearest dir attribute, with no style read', () => {
		const style = vi.spyOn(window, 'getComputedStyle')

		expect(renderHook(() => useIsRtl(makeInDir('rtl'))).result.current).toBe(true)

		expect(renderHook(() => useIsRtl(makeInDir('LTR'))).result.current).toBe(false)

		expect(style).not.toHaveBeenCalled()
	})

	it('skips a dir attribute with no valid value', () => {
		const inner = makeInDir('rtl').appendChild(document.createElement('b'))

		inner.setAttribute('dir', 'sideways')

		expect(renderHook(() => useIsRtl(inner)).result.current).toBe(true)
	})

	it('reads the computed style for dir="auto", which the text decides', () => {
		const style = vi.spyOn(window, 'getComputedStyle')

		renderHook(() => useIsRtl(makeInDir('auto')))

		expect(style).toHaveBeenCalled()
	})

	it('reads a dir attribute in any case', () => {
		expect(renderHook(() => useIsRtl(makeInDir('RTL'))).result.current).toBe(true)
	})

	it('stops at the nearest dir, also ltr inside rtl', () => {
		const inner = makeInDir('rtl').appendChild(document.createElement('b'))

		inner.setAttribute('dir', 'ltr')

		expect(renderHook(() => useIsRtl(inner)).result.current).toBe(false)
	})

	it('reads left to right on the server', () => {
		function Direction() {
			return <span>{String(useIsRtl())}</span>
		}

		expect(serverMarkup(<Direction />).textContent).toBe('false')
	})

	// The scope decides only for the root element, which does not know the scope.
	it('reads the target over the direction scope', () => {
		const wrapper = ({ children }: { children: ReactNode }) => (
			<DirectionContext value="rtl">{children}</DirectionContext>
		)

		const { result } = renderHook(() => useIsRtl(makeInDir('ltr')), { wrapper })

		expect(result.current).toBe(false)
	})

	it('follows a change of dir on an element below the root', async () => {
		const target = makeInDir('ltr')

		const { result } = renderHook(() => useIsRtl(target))

		await act(async () => {
			target.parentElement?.setAttribute('dir', 'rtl')
		})

		expect(result.current).toBe(true)
	})
})
