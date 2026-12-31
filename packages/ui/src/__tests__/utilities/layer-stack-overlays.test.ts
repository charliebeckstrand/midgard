import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { publishPortalReference } from '../../utilities/floating-portal-registry'
import type { Layer, LayerPhase } from '../../utilities/layer-stack'
import {
	isCoveredByOverlay,
	isDimmedByOverlay,
	isUnderEnteringOverlay,
	registerLayer,
	setLayerPhase,
	subscribeLayers,
	subscribeOverlaySignal,
	takeLayerOrder,
} from '../../utilities/layer-stack'

// The stack is module-level state, and the unit project runs with
// `isolate: false`. So each registration ends when its case finishes, and a
// leaked layer cannot change a later shuffled case.

/** An element in the document, removed when the case finishes. */
function box(parent: Element = document.body, attributes: Record<string, string> = {}): Element {
	const element = document.createElement('div')

	for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)

	parent.append(element)

	onTestFinished(() => element.remove())

	return element
}

/** A floating portal node, as `Portal` stamps it. */
const portal = () => box(document.body, { 'data-floating-ui-portal': '' })

/** Opens an overlay over `scope`, or over the viewport. It closes when the case finishes. */
function open(scope: Element | null = null, order?: number) {
	const node = box()

	const layer: Layer = { node: () => node, cover: { scope } }

	const close = registerLayer(layer, order)

	onTestFinished(close)

	return { node, layer, close }
}

/** Publishes `reference` for the surface in `node`, until the case finishes. */
function publish(node: Element, reference: () => Element | null) {
	onTestFinished(publishPortalReference(node, reference))
}

describe('isCoveredByOverlay', () => {
	it('covers nothing with no open overlay', () => {
		expect(isCoveredByOverlay(box())).toBe(false)
	})

	it('covers an anchor on the page under an overlay of the viewport', () => {
		const anchor = box()

		open()

		expect(isCoveredByOverlay(anchor)).toBe(true)
	})

	it('covers an anchor in the scope of an overlay, and not an anchor outside it', () => {
		const scope = box()

		const inside = box(scope)

		const outside = box()

		open(scope)

		expect(isCoveredByOverlay(inside)).toBe(true)

		expect(isCoveredByOverlay(outside)).toBe(false)
	})

	it('covers an anchor in an overlay only with an overlay above it', () => {
		const lower = open()

		const anchor = box(lower.node)

		expect(isCoveredByOverlay(anchor)).toBe(false)

		open()

		expect(isCoveredByOverlay(anchor)).toBe(true)
	})

	it('reads the highest overlay that holds the anchor', () => {
		const outer = open()

		const inner = box(outer.node)

		// The inner overlay renders in the node of the outer one, and opens later.
		const close = registerLayer({ node: () => inner, cover: { scope: null } })

		onTestFinished(close)

		expect(isCoveredByOverlay(box(inner))).toBe(false)
	})

	it('does not cover an anchor in an overlay with a scoped overlay above it elsewhere', () => {
		const lower = open()

		const anchor = box(lower.node)

		open(box())

		expect(isCoveredByOverlay(anchor)).toBe(false)
	})

	it('stops covering when the overlay closes, and a second close does nothing', () => {
		const anchor = box()

		const { close } = open()

		close()

		expect(isCoveredByOverlay(anchor)).toBe(false)

		const listener = vi.fn()

		onTestFinished(subscribeLayers(listener))

		close()

		expect(listener).not.toHaveBeenCalled()
	})

	it('stacks the overlays in open order, not in the order that they register', () => {
		const parentOrder = takeLayerOrder()

		const childOrder = takeLayerOrder()

		// React runs the effect of the child first.
		const child = open(null, childOrder)

		const parent = open(null, parentOrder)

		expect(isCoveredByOverlay(box(parent.node))).toBe(true)

		expect(isCoveredByOverlay(box(child.node))).toBe(false)
	})

	it('still covers while the overlay leaves', () => {
		const anchor = box()

		const { layer } = open()

		setLayerPhase(layer, 'leaving')

		expect(isCoveredByOverlay(anchor)).toBe(true)
	})

	it('covers nothing with a layer that has no cover', () => {
		const anchor = box()

		onTestFinished(registerLayer({ node: () => box() }))

		expect(isCoveredByOverlay(anchor)).toBe(false)
	})

	describe('an anchor in a floating surface', () => {
		it('follows the reference of the surface to the overlay that it opened from', () => {
			const top = open()

			const surface = portal()

			publish(surface, () => box(top.node))

			// The surface opened from the top overlay, so nothing is above it.
			expect(isCoveredByOverlay(box(surface))).toBe(false)
		})

		it('covers an anchor in a surface that opened from the page under an overlay', () => {
			const surface = portal()

			const reference = box()

			publish(surface, () => reference)

			open()

			expect(isCoveredByOverlay(box(surface))).toBe(true)
		})

		it('follows a chain of surfaces', () => {
			const outer = portal()

			const inner = portal()

			const page = box()

			publish(outer, () => page)

			publish(inner, () => box(outer))

			open()

			expect(isCoveredByOverlay(box(inner))).toBe(true)
		})

		it('does not cover an anchor in a surface that published no reference', () => {
			const surface = portal()

			open()

			expect(isCoveredByOverlay(box(surface))).toBe(false)
		})

		it('does not cover an anchor in surfaces whose references make a loop', () => {
			const first = portal()

			const second = portal()

			publish(first, () => box(second))

			publish(second, () => box(first))

			open()

			expect(isCoveredByOverlay(box(first))).toBe(false)
		})
	})
})

describe('subscribeLayers', () => {
	it('tells a listener of each open and close, until it unsubscribes', () => {
		const listener = vi.fn()

		const unsubscribe = subscribeLayers(listener)

		onTestFinished(unsubscribe)

		const { close } = open()

		close()

		expect(listener).toHaveBeenCalledTimes(2)

		unsubscribe()

		open()

		expect(listener).toHaveBeenCalledTimes(2)
	})

	it('tells a listener of each change of phase', () => {
		const listener = vi.fn()

		onTestFinished(subscribeLayers(listener))

		const layer: Layer = { node: () => null, cover: { scope: null } }

		onTestFinished(registerLayer(layer, undefined, 'entering'))

		setLayerPhase(layer, 'open')

		setLayerPhase(layer, 'open')

		expect(listener).toHaveBeenCalledTimes(2)
	})
})

describe('isDimmedByOverlay', () => {
	it.each([true, false])('reads whether the overlay above dims its box: %s', (dims) => {
		const anchor = box()

		onTestFinished(registerLayer({ node: () => null, cover: { scope: null, dims } }))

		expect(isCoveredByOverlay(anchor)).toBe(true)

		expect(isDimmedByOverlay(anchor)).toBe(dims)
	})
})

describe('isUnderEnteringOverlay', () => {
	/** Opens an overlay over `scope` whose backdrop fades in. Returns the call that ends the fade. */
	function fade(node: () => Element | null, scope: Element | null = null) {
		const layer: Layer = { node, cover: { scope } }

		onTestFinished(registerLayer(layer, undefined, 'entering'))

		return () => setLayerPhase(layer, 'open')
	}

	it('reports no fade with no entering overlay', () => {
		open()

		expect(isUnderEnteringOverlay(box())).toBe(false)
	})

	it('covers each element in the scope before the portal mounts the node', () => {
		const scope = box()

		fade(() => null, scope)

		expect(isUnderEnteringOverlay(box(scope))).toBe(true)

		expect(isUnderEnteringOverlay(box())).toBe(false)
	})

	it('does not cover an element in its own node', () => {
		const node = box()

		fade(() => node)

		expect(isUnderEnteringOverlay(box(node))).toBe(false)

		expect(isUnderEnteringOverlay(box())).toBe(true)
	})

	it('stops covering when the fade ends', () => {
		const element = box()

		const end = fade(() => null)

		end()

		expect(isUnderEnteringOverlay(element)).toBe(false)
	})
})

describe('a leaving layer', () => {
	it('lets the Escape press go to the layer below', () => {
		const below = vi.fn()

		const above = vi.fn()

		onTestFinished(registerLayer({ onEscape: below }))

		const layer: Layer = { onEscape: above, node: () => null }

		onTestFinished(registerLayer(layer))

		setLayerPhase(layer, 'leaving')

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

		expect(above).not.toHaveBeenCalled()

		expect(below).toHaveBeenCalledOnce()
	})

	it('takes no press in its node', () => {
		const outside = vi.fn()

		const node = box()

		onTestFinished(registerLayer({ node: () => box(), onOutsidePress: outside }))

		const layer: Layer = { node: () => node, modal: true }

		onTestFinished(registerLayer(layer))

		setLayerPhase(layer, 'leaving')

		node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

		expect(outside).toHaveBeenCalledOnce()
	})
})

describe('subscribeOverlaySignal', () => {
	/** Subscribes a listener that gives `restore`, until the case finishes. */
	function listen(restore?: () => void, owner?: object) {
		const listener = vi.fn(() => restore)

		onTestFinished(subscribeOverlaySignal(listener, owner))

		return listener
	}

	/** Opens a surface: a layer with a node. */
	function surface(layer: Layer = { node: () => null }, phase?: LayerPhase) {
		const close = registerLayer(layer, undefined, phase)

		onTestFinished(close)

		return close
	}

	it('sends the signal one time when a surface opens, through the end of its entry', () => {
		const listener = listen()

		const layer: Layer = { node: () => null }

		surface(layer, 'entering')

		setLayerPhase(layer, 'open')

		expect(listener).toHaveBeenCalledOnce()
	})

	it('sends no signal for a transient layer, a claim of Escape, or a leaving layer', () => {
		const listener = listen()

		surface({ node: () => null, transient: true })

		onTestFinished(registerLayer({}))

		surface({ node: () => null }, 'leaving')

		expect(listener).not.toHaveBeenCalled()
	})

	it('does not send the signal of a surface to a listener with the same owner', () => {
		const owner = {}

		const own = listen(undefined, owner)

		const other = listen()

		surface({ node: () => null, owner })

		expect(own).not.toHaveBeenCalled()

		expect(other).toHaveBeenCalledOnce()
	})

	it('runs the restore only when the last open surface closes', () => {
		const restore = vi.fn()

		listen(restore)

		const closeOuter = surface()

		const closeInner = surface()

		closeInner()

		expect(restore).not.toHaveBeenCalled()

		closeOuter()

		expect(restore).toHaveBeenCalledOnce()
	})

	it('counts a leaving surface as closed, and sends the signal again when it opens again', () => {
		const restore = vi.fn()

		const listener = listen(restore)

		const layer: Layer = { node: () => null }

		surface(layer)

		setLayerPhase(layer, 'leaving')

		expect(restore).toHaveBeenCalledOnce()

		setLayerPhase(layer, 'open')

		expect(listener).toHaveBeenCalledTimes(2)
	})
})
