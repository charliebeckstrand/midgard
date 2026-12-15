import { describe, expect, it, onTestFinished } from 'vitest'
import {
	closestFloatingPortal,
	containsThroughPortals,
	isOutsidePress,
	portalReference,
	publishPortalReference,
	referenceOpenedWithin,
} from '../../utilities/floating-portal-registry'
import { scrollbarPress } from '../helpers/scrollbar-press'

// The count of published references is module-level state, and the unit
// project runs with `isolate: false`. So each publication ends when its case
// finishes, and a leaked one cannot change a later shuffled case.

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

/** A document `pointerdown` that landed on `target`. */
function pressOn(target: EventTarget): PointerEvent {
	const event = new PointerEvent('pointerdown', { bubbles: true })

	Object.defineProperty(event, 'target', { value: target })

	return event
}

/** Whether a press on `target` is outside `container`. */
const outside = (container: Element, target: EventTarget, reference?: Element | null) =>
	isOutsidePress(pressOn(target), container, reference)

/** Publishes `reference` for the surface in `node`. The publication ends when the case finishes. */
function publish(node: Element, reference: () => Element | null) {
	const end = publishPortalReference(node, reference)

	onTestFinished(end)

	return end
}

describe('closestFloatingPortal', () => {
	it('finds the portal that holds an element', () => {
		const node = portal()

		expect(closestFloatingPortal(box(box(node)))).toBe(node)

		expect(closestFloatingPortal(node)).toBe(node)
	})

	it('finds no portal for an element on the page, and for a target that is not an element', () => {
		expect(closestFloatingPortal(box())).toBeNull()

		expect(closestFloatingPortal(null)).toBeNull()

		expect(closestFloatingPortal(undefined)).toBeNull()

		expect(closestFloatingPortal(window)).toBeNull()

		expect(closestFloatingPortal(document.createTextNode('text'))).toBeNull()
	})
})

describe('publishPortalReference', () => {
	it('publishes the reference until the teardown', () => {
		const node = portal()

		const reference = box()

		const end = publish(node, () => reference)

		expect(portalReference(node)).toBe(reference)

		end()

		expect(portalReference(node)).toBeNull()
	})

	it('reads the getter at each question, so a reference that moves is current', () => {
		const node = portal()

		let reference = box()

		publish(node, () => reference)

		reference = box()

		expect(portalReference(node)).toBe(reference)
	})

	it('keeps the entry of a later surface when the teardown of an earlier one runs', () => {
		const node = portal()

		const container = box()

		const earlier = publish(node, () => null)

		publish(node, () => box(container))

		earlier()

		// The count stays above zero, so the press test still asks the portal.
		expect(outside(container, box(node))).toBe(false)
	})

	it('answers no press after the last teardown', () => {
		const node = portal()

		const container = box()

		const end = publish(node, () => box(container))

		end()

		end()

		expect(outside(container, box(node))).toBe(true)
	})
})

describe('containsThroughPortals', () => {
	it('holds an element in the container', () => {
		const container = box()

		expect(containsThroughPortals(container, box(container))).toBe(true)
	})

	it('holds an element in a surface that opened from the container, at any depth', () => {
		const container = box()

		const outer = portal()

		const inner = portal()

		publish(outer, () => box(container))

		publish(inner, () => box(outer))

		expect(containsThroughPortals(container, box(inner))).toBe(true)

		expect(referenceOpenedWithin(container, inner)).toBe(true)
	})

	it('does not hold an element in a surface that opened from elsewhere', () => {
		const node = portal()

		publish(node, () => box())

		expect(containsThroughPortals(box(), box(node))).toBe(false)
	})

	it('does not hold an element in a surface that published no reference', () => {
		const node = portal()

		expect(containsThroughPortals(box(), box(node))).toBe(false)

		expect(referenceOpenedWithin(box(), node)).toBe(false)
	})

	it('ends the search at a loop of references', () => {
		const first = portal()

		const second = portal()

		publish(first, () => box(second))

		publish(second, () => box(first))

		expect(containsThroughPortals(box(), box(first))).toBe(false)
	})

	it('holds nothing for no element', () => {
		expect(containsThroughPortals(box(), null)).toBe(false)
	})
})

describe('isOutsidePress', () => {
	it('calls a press on the page outside, and a press in the container or the reference inside', () => {
		const container = box()

		const reference = box()

		expect(outside(container, box())).toBe(true)

		expect(outside(container, box(container))).toBe(false)

		expect(outside(container, box(reference), reference)).toBe(false)
	})

	it('calls a press in a surface with no published reference outside', () => {
		expect(outside(box(), box(portal()))).toBe(true)
	})

	it('calls a press in a surface that opened from the container inside, at any depth', () => {
		const container = box()

		const outer = portal()

		const inner = portal()

		publish(outer, () => box(container))

		publish(inner, () => box(outer))

		expect(outside(container, box(outer))).toBe(false)

		expect(outside(container, box(inner))).toBe(false)
	})

	it('calls a press in a surface that opened from elsewhere outside', () => {
		const node = portal()

		publish(node, () => box())

		expect(outside(box(), box(node))).toBe(true)
	})

	it('calls a press in a surface that opened from the page outside', () => {
		const node = portal()

		publish(node, () => null)

		expect(outside(box(), box(node))).toBe(true)
	})

	it('does not call a press in the own portal of the container a nested surface', () => {
		const node = portal()

		const container = box(node)

		publish(node, () => box(container))

		expect(outside(container, box(node))).toBe(true)
	})

	it('does not call a press on a scrollbar outside', () => {
		const scroller = box() as HTMLElement

		const container = box()

		let verdict: boolean | undefined

		scroller.addEventListener('pointerdown', (event) => {
			verdict = isOutsidePress(event, container)
		})

		scroller.dispatchEvent(scrollbarPress(scroller))

		expect(verdict).toBe(false)
	})

	it('does not call a press with no node target outside', () => {
		expect(outside(box(), window)).toBe(false)
	})
})
