import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { attach, mockDomGeometry } from '../helpers'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * The ref's own contract. What the hook does to a real scroller is asserted in
 * `browser/scroll-region.test.tsx`. These cases read the DOM tree only: a ref
 * that tolerates `null`, a `tabindex` that the consumer set and the hook keeps,
 * and the attributes that a detach removes.
 */

/**
 * Attaches the ref to `node`, and delivers the first report of its resize
 * observer, as the browser does after the layout of the frame.
 */
function attachMeasured(ref: (node: HTMLElement) => unknown, node: HTMLElement) {
	const observers = stubResizeObserver()

	const cleanup = ref(node)

	for (const observer of observers) observer.callback([], observer as unknown as ResizeObserver)

	return cleanup
}

/** A node whose written geometry overflows on the x axis. */
function makeOverflowing() {
	const node = document.createElement('div')

	node.style.overflowX = 'auto'

	return mockDomGeometry(attach(node), {
		clientWidth: 200,
		scrollWidth: 600,
	})
}

describe('useScrollRegion', () => {
	it('returns the same callback ref across renders', () => {
		const { result, rerender } = renderHook(() => useScrollRegion({ label: 'Orders' }))

		const first = result.current

		rerender()

		expect(result.current).toBe(first)
	})

	// React attaches a new callback ref again, so the new setting reaches the node.
	it('returns a new callback ref when focusable changes', () => {
		const { result, rerender } = renderHook(({ focusable }) => useScrollRegion({ focusable }), {
			initialProps: { focusable: false },
		})

		const first = result.current

		rerender({ focusable: true })

		expect(result.current).not.toBe(first)
	})

	it('is a no-op when called with null', () => {
		const { result } = renderHook(() => useScrollRegion())

		expect(() => result.current(null)).not.toThrow()
	})

	it('keeps a tabindex that the node already carries', () => {
		const { result } = renderHook(() => useScrollRegion({ label: 'Orders' }))

		const node = makeOverflowing()

		node.setAttribute('tabindex', '-1')

		attachMeasured(result.current, node)

		expect(node.getAttribute('tabindex')).toBe('-1')

		expect(node).not.toHaveAttribute('role')
	})

	it('prefers labelledBy over label', () => {
		const { result } = renderHook(() => useScrollRegion({ label: 'Orders', labelledBy: 'title' }))

		const node = makeOverflowing()

		attachMeasured(result.current, node)

		expect(node.getAttribute('aria-labelledby')).toBe('title')

		expect(node).not.toHaveAttribute('aria-label')
	})

	it.each([
		['label', { label: 'Orders' }, 'aria-label'],
		['labelledBy', { labelledBy: 'title' }, 'aria-labelledby'],
	])('removes its attributes on detach, with a %s', (_name, options, attribute) => {
		const { result } = renderHook(() => useScrollRegion(options))

		const node = makeOverflowing()

		const cleanup = attachMeasured(result.current, node)

		expect(node.getAttribute('tabindex')).toBe('0')

		expect(node.getAttribute('role')).toBe('region')

		expect(node).toHaveAttribute(attribute)

		if (typeof cleanup === 'function') cleanup()

		expect(node).not.toHaveAttribute('tabindex')

		expect(node).not.toHaveAttribute('role')

		expect(node).not.toHaveAttribute(attribute)
	})

	it('gives a focusable box tabindex -1 at rest and 0 while it scrolls', () => {
		const { result } = renderHook(() => useScrollRegion({ focusable: true }))

		const node = attach(document.createElement('div'))

		node.style.overflowX = 'auto'

		mockDomGeometry(node, { clientWidth: 200, scrollWidth: 200 })

		const observers = stubResizeObserver()

		const cleanup = result.current(node)

		const report = () => {
			for (const observer of observers) observer.callback([], observer as unknown as ResizeObserver)
		}

		report()

		expect(node.getAttribute('tabindex')).toBe('-1')

		mockDomGeometry(node, { clientWidth: 200, scrollWidth: 600 })

		report()

		expect(node.getAttribute('tabindex')).toBe('0')

		mockDomGeometry(node, { clientWidth: 200, scrollWidth: 200 })

		report()

		expect(node.getAttribute('tabindex')).toBe('-1')

		cleanup?.()

		expect(node).not.toHaveAttribute('tabindex')
	})

	// A blur of the window fires `blur` on the node, which stays the active element.
	it('keeps the focus of a box that fits again when the window blurs', () => {
		const { result } = renderHook(() => useScrollRegion())

		const node = makeOverflowing()

		const observers = stubResizeObserver()

		result.current(node)

		const report = () => {
			for (const observer of observers) observer.callback([], observer as unknown as ResizeObserver)
		}

		report()

		node.focus()

		mockDomGeometry(node, { clientWidth: 200, scrollWidth: 200 })

		report()

		node.dispatchEvent(new FocusEvent('blur'))

		expect(node.getAttribute('tabindex')).toBe('-1')

		node.blur()

		expect(node).not.toHaveAttribute('tabindex')
	})

	// A `tabindex` that stays would stop the next attach.
	it('removes the tabindex of a box that fits again with the focus on detach', () => {
		const { result } = renderHook(() => useScrollRegion())

		const node = makeOverflowing()

		const observers = stubResizeObserver()

		const cleanup = result.current(node)

		const report = () => {
			for (const observer of observers) observer.callback([], observer as unknown as ResizeObserver)
		}

		report()

		node.focus()

		mockDomGeometry(node, { clientWidth: 200, scrollWidth: 200 })

		report()

		expect(node.getAttribute('tabindex')).toBe('-1')

		cleanup?.()

		expect(node).not.toHaveAttribute('tabindex')
	})

	it('adds no tab stop when the content fills the box exactly', () => {
		const { result } = renderHook(() => useScrollRegion())

		const node = attach(document.createElement('div'))

		node.style.overflowY = 'auto'

		mockDomGeometry(node, { clientHeight: 200, scrollHeight: 200 })

		attachMeasured(result.current, node)

		expect(node).not.toHaveAttribute('tabindex')
	})

	// The keyboard cannot scroll the box from a control that does not render.
	it('counts no hidden control with onlyWithoutControls', () => {
		const { result } = renderHook(() => useScrollRegion({ onlyWithoutControls: true }))

		const node = makeOverflowing()

		const button = node.appendChild(document.createElement('button'))

		button.checkVisibility = () => false

		attachMeasured(result.current, node)

		expect(node.getAttribute('tabindex')).toBe('0')
	})
})
