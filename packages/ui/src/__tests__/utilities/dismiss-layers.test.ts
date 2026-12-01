// @vitest-environment node
import { describe, expect, it, onTestFinished } from 'vitest'
import {
	claimEscape,
	isTopDismissLayer,
	registerDismissLayer,
	takeDismissOrder,
} from '../../utilities/dismiss-layers'

// The stack is module-level state. Each registration unregisters when its case
// finishes, so a leaked layer can't corrupt a later shuffled test: the unit
// project runs `isolate: false`, so nothing resets this module, not per test,
// and not per file either.
function open(order?: number) {
	const layer = {}

	const unregister = registerDismissLayer(layer, order)

	onTestFinished(unregister)

	return { layer, unregister }
}

describe('dismiss layers', () => {
	it('reports false when the stack is empty', () => {
		expect(isTopDismissLayer({})).toBe(false)
	})

	it('reports a freshly registered layer as topmost', () => {
		const { layer } = open()

		expect(isTopDismissLayer(layer)).toBe(true)
	})

	it('treats only the innermost (last-registered) layer as topmost', () => {
		const outer = open()

		const inner = open()

		expect(isTopDismissLayer(inner.layer)).toBe(true)

		expect(isTopDismissLayer(outer.layer)).toBe(false)
	})

	it('restores the previous layer to the top once the innermost unregisters', () => {
		const outer = open()

		const inner = open()

		inner.unregister()

		expect(isTopDismissLayer(outer.layer)).toBe(true)
	})

	it('is a no-op when a layer unregisters twice, leaving the rest intact', () => {
		const outer = open()

		const inner = open()

		inner.unregister()

		inner.unregister()

		expect(isTopDismissLayer(outer.layer)).toBe(true)
	})

	it('stacks by open order, not by registration order', () => {
		const parentOrder = takeDismissOrder()

		const childOrder = takeDismissOrder()

		const child = open(childOrder)

		const parent = open(parentOrder)

		expect(isTopDismissLayer(child.layer)).toBe(true)

		parent.unregister()

		expect(isTopDismissLayer(child.layer)).toBe(true)
	})

	it('never sorts an ordered layer below a layer with no order', () => {
		const earlier = takeDismissOrder()

		const plain = open()

		const ordered = open(earlier)

		expect(isTopDismissLayer(ordered.layer)).toBe(true)

		ordered.unregister()

		expect(isTopDismissLayer(plain.layer)).toBe(true)
	})

	it('sorts an ordered layer below later ordered layers', () => {
		const earlier = takeDismissOrder()

		const later = open(takeDismissOrder())

		open(earlier)

		expect(isTopDismissLayer(later.layer)).toBe(true)
	})
})

describe('claimEscape', () => {
	// The node environment has no window and no `KeyboardEvent`, so an event target stands in for both.
	function press(view: EventTarget, key = 'Escape') {
		const event = Object.assign(new Event('keydown', { cancelable: true }), { key })

		view.dispatchEvent(event)

		return event
	}

	function claim(onEscape?: () => void) {
		const view = new EventTarget()

		let escapes = 0

		const release = claimEscape(
			onEscape === undefined
				? undefined
				: {
						view: view as Window,
						onEscape: () => {
							escapes += 1

							onEscape()
						},
					},
		)

		onTestFinished(release)

		return { view, release, escapes: () => escapes }
	}

	it('holds the top of the stack until the release', () => {
		const surface = open()

		const { release } = claim()

		expect(isTopDismissLayer(surface.layer)).toBe(false)

		release()

		expect(isTopDismissLayer(surface.layer)).toBe(true)
	})

	it('cancels on Escape, and marks the press as taken', () => {
		const { view, escapes } = claim(() => {})

		expect(press(view, 'Enter').defaultPrevented).toBe(false)

		expect(press(view).defaultPrevented).toBe(true)

		expect(escapes()).toBe(1)
	})

	it('lets the press go while a later layer is on top', () => {
		const { view, escapes } = claim(() => {})

		open()

		expect(press(view).defaultPrevented).toBe(false)

		expect(escapes()).toBe(0)
	})

	it('stops listening after the release, and a second release does nothing', () => {
		const surface = open()

		const { view, release, escapes } = claim(() => {})

		release()

		release()

		expect(press(view).defaultPrevented).toBe(false)

		expect(escapes()).toBe(0)

		expect(isTopDismissLayer(surface.layer)).toBe(true)
	})
})
