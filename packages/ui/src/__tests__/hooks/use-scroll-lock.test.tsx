import { render, renderHook } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { useScrollLock } from '../../hooks/use-scroll-lock'
import { attach } from '../helpers'

function Lock() {
	useScrollLock(true)

	return null
}

// Mocks the 15px gap that a vertical scrollbar leaves between the window and
// the root box, because jsdom has no layout. `overflows` says if the page is
// taller than the viewport.
function mockScrollbar({ overflows }: { overflows: boolean }) {
	const root = document.documentElement

	vi.spyOn(root, 'scrollHeight', 'get').mockReturnValue(overflows ? 2000 : 1000)

	vi.spyOn(root, 'clientHeight', 'get').mockReturnValue(1000)

	vi.spyOn(root, 'clientWidth', 'get').mockReturnValue(1000)

	vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1015)
}

describe('useScrollLock', () => {
	it('leaves overflow untouched when inactive', () => {
		renderHook(() => useScrollLock(false))

		expect(document.body.style.overflow).not.toBe('hidden')
	})

	it('gives back the inline overflow of the body on release', () => {
		document.body.style.overflow = 'scroll'

		onTestFinished(() => {
			document.body.style.overflow = ''
		})

		const { unmount } = renderHook(() => useScrollLock(true))

		expect(document.body.style.overflow).toBe('hidden')

		unmount()

		expect(document.body.style.overflow).toBe('scroll')
	})

	it('keeps the lock while nested instances overlap', () => {
		const outer = renderHook(() => useScrollLock(true))

		const inner = renderHook(() => useScrollLock(true))

		expect(document.body.style.overflow).toBe('hidden')

		inner.unmount()

		expect(document.body.style.overflow).toBe('hidden')

		outer.unmount()

		expect(document.body.style.overflow).toBe('')
	})

	it('releases the lock when `active` flips from true to false', () => {
		const { rerender } = renderHook(({ active }: { active: boolean }) => useScrollLock(active), {
			initialProps: { active: true },
		})

		expect(document.body.style.overflow).toBe('hidden')

		rerender({ active: false })

		expect(document.body.style.overflow).toBe('')
	})

	it('compensates for the scrollbar width and restores it on release', () => {
		mockScrollbar({ overflows: true })

		const { unmount } = renderHook(() => useScrollLock(true))

		expect(document.body.style.paddingRight).toBe('15px')

		unmount()

		expect(document.body.style.paddingRight).toBe('')
	})

	it('adds to the padding of the body and gives back its inline value on release', () => {
		mockScrollbar({ overflows: true })

		document.body.style.paddingRight = '10px'

		onTestFinished(() => {
			document.body.style.paddingRight = ''
		})

		const { unmount } = renderHook(() => useScrollLock(true))

		expect(document.body.style.paddingRight).toBe('25px')

		unmount()

		expect(document.body.style.paddingRight).toBe('10px')
	})

	it('adds to a padding from a stylesheet and leaves no inline padding on release', () => {
		mockScrollbar({ overflows: true })

		const style = attach(document.createElement('style'))

		style.textContent = 'body { padding-right: 8px; }'

		const { unmount } = renderHook(() => useScrollLock(true))

		expect(document.body.style.paddingRight).toBe('23px')

		unmount()

		expect(document.body.style.paddingRight).toBe('')
	})

	it('pads nothing when the page does not overflow', () => {
		mockScrollbar({ overflows: false })

		renderHook(() => useScrollLock(true))

		expect(document.body.style.overflow).toBe('hidden')

		expect(document.body.style.paddingRight).toBe('')
	})

	it('holds the lock before the browser paints the commit that takes it', () => {
		let seen = ''

		function Probe() {
			// A layout effect runs before paint, after the layout effects of earlier siblings.
			useLayoutEffect(() => {
				seen = document.body.style.overflow
			}, [])

			return null
		}

		render(
			<>
				<Lock />
				<Probe />
			</>,
		)

		expect(seen).toBe('hidden')
	})

	it('pads the right side of a page that is scrolled horizontally', () => {
		const html = document.documentElement

		mockScrollbar({ overflows: true })

		// Scrolled 200px to the right: the root box starts 200px left of the window.
		vi.spyOn(html, 'scrollLeft', 'get').mockReturnValue(200)
		vi.spyOn(html, 'getBoundingClientRect').mockReturnValue(new DOMRect(-200, 0, 1000, 1000))

		renderHook(() => useScrollLock(true))

		expect(document.body.style.paddingRight).toBe('15px')

		expect(document.body.style.paddingLeft).toBe('')
	})

	it('pads the left side when the scrollbar is on the left (RTL in WebKit and Gecko)', () => {
		const html = document.documentElement

		// A 15px scrollbar on the left: the root box starts 15px from the left edge.
		vi.spyOn(html, 'scrollHeight', 'get').mockReturnValue(2000)
		vi.spyOn(html, 'clientHeight', 'get').mockReturnValue(800)
		vi.spyOn(html, 'clientWidth', 'get').mockReturnValue(1009)
		vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1024)
		vi.spyOn(html, 'getBoundingClientRect').mockReturnValue(new DOMRect(15, 0, 1009, 800))

		const dir = html.getAttribute('dir')

		html.dir = 'rtl'

		// Restore the attribute itself. An empty `dir` still matches `[dir]`.
		onTestFinished(() => {
			if (dir === null) html.removeAttribute('dir')
			else html.setAttribute('dir', dir)
		})

		const { unmount } = render(<Lock />)

		expect(document.body.style.paddingLeft).toBe('15px')

		expect(document.body.style.paddingRight).toBe('')

		unmount()

		expect(document.body.style.paddingLeft).toBe('')
	})
})
