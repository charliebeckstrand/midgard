/**
 * Which surface each floating portal node holds, and the one outside-press test
 * that asks of it.
 *
 * @remarks
 * Its own module rather than part of `use-floating-dismissal`, so that `useDismissable`
 * can ask the question. That hook is a generic outside-press boundary with no
 * floating panel of its own. It therefore pulls no `@floating-ui/react` into
 * every Dialog, Sheet, and Drawer that only ever wanted a dismiss handler.
 */

import { isScrollbarPress } from './scrollbar-press'

/** The marker `Portal` stamps on each teleport node. @internal */
const PORTAL_SELECTOR = '[data-floating-ui-portal]'

/**
 * Portal node → a getter for the reference element the surface inside it opened
 * from.
 *
 * @remarks
 * The DOM cannot answer this. `Portal` passes an explicit `root` under a
 * `<UIProvider>`, so every surface's portal is a sibling `<div>` under one node
 * whatever opened it. Ancestry carries no nesting information. A getter rather
 * than an element because a panel's reference can change while it is open (a
 * context menu re-anchoring to a new cursor point).
 *
 * `Portal` publishes the reference of each surface that it mounts. A surface
 * with no entry, or with a getter that gives `null`, opened from the page, and
 * no container holds it.
 *
 * @internal
 */
const portalReferences = new WeakMap<Element, () => Element | null>()

/**
 * How many portals currently publish a reference. A `WeakMap` has no `size`. The
 * overwhelmingly common press is on plain page content, with nothing open that
 * could claim it. It is worth settling on an integer compare rather than a
 * root-ward DOM walk, once per open boundary per press.
 *
 * @internal
 */
let publishedCount = 0

/**
 * The floating portal `node` sits in, if any. A target that is not an element,
 * such as the `relatedTarget` of a focus event, sits in none.
 *
 * @internal
 */
export function closestFloatingPortal(node: EventTarget | null | undefined): Element | null {
	return node instanceof Element ? node.closest(PORTAL_SELECTOR) : null
}

/**
 * Publishes a surface's reference against its portal node, so another surface's
 * outside-press test can recognize it. `Portal` calls it. Returns the teardown.
 *
 * @internal
 */
export function publishPortalReference(
	portal: Element,
	getReference: () => Element | null,
): () => void {
	if (!portalReferences.has(portal)) publishedCount++

	portalReferences.set(portal, getReference)

	return () => {
		// Guarded so a portal node reused by a later surface keeps that surface's
		// entry rather than this one's teardown clearing it.
		if (portalReferences.get(portal) !== getReference) return

		portalReferences.delete(portal)

		publishedCount--
	}
}

/**
 * The reference element that the surface in `portal` opened from, or `null` when
 * the surface published none.
 *
 * @internal
 */
export function portalReference(portal: Element): Element | null {
	return portalReferences.get(portal)?.() ?? null
}

/**
 * Whether the surface in `portal` was opened from inside `container`, at any
 * depth. The one definition of the descendancy rule: a surface that published
 * no reference has no descendancy to claim. A surface that opened from a
 * surface in `container` is in `container` too, such as a listbox in a Dialog
 * that opened from a Sheet.
 *
 * @internal
 */
export function referenceOpenedWithin(container: Element, portal: Element): boolean {
	return containsThroughPortals(container, portalReference(portal))
}

/**
 * True when a document `pointerdown` at `event` is outside `container`: the
 * one outside-press test of the package. A Dialog, a Sheet, or a Drawer asks it
 * through `useDismissable`, and a floating panel asks it through
 * `useFloatingDismissal`.
 *
 * @remarks
 * A press is not outside when it is in `container` or in `reference`, the
 * trigger of a floating panel. It is not outside when it is in a floating
 * surface that opened from inside `container`, at any depth. Such a surface
 * teleports out of the DOM of `container`, so containment alone misses it. A
 * menu in a non-modal Sheet is an example: without the test, the Sheet closes
 * on pointer-down and unmounts the menu before its click. A press on a
 * scrollbar starts a pan, so it is not outside either.
 *
 * A target that is not a `Node` gives nothing to measure, so the press is not
 * outside.
 *
 * @param event - The document `pointerdown`.
 * @param container - The boundary: the root of an overlay, or a floating panel.
 * @param reference - The trigger of a floating panel, which is part of its boundary.
 * @internal
 */
export function isOutsidePress(
	event: PointerEvent,
	container: Element,
	reference: Element | null = null,
): boolean {
	const target = event.target

	if (!(target instanceof Node)) return false

	// Cheapest tests first, and both are the common case: a press inside the
	// open surface or on its trigger. The return skips the portal walk and the
	// forced style recalc of `isScrollbarPress` on each such press.
	if (container.contains(target) || reference?.contains(target)) return false

	// The portal walk is pure DOM ancestry, and `isScrollbarPress` forces a
	// style recalc. The cheap test decides first.
	if (landsInSurfaceOpenedWithin(container, target)) return false

	return !(target instanceof HTMLElement && isScrollbarPress(event, target))
}

/**
 * Whether `target` lies in a floating surface that opened from within
 * `container`, at any depth.
 *
 * @remarks The common press is on plain page content, with no published
 * surface to claim it. The count settles that case with no DOM walk.
 */
function landsInSurfaceOpenedWithin(container: Element, target: Node): boolean {
	if (publishedCount === 0) return false

	const portal = closestFloatingPortal(target)

	if (!portal || portal === closestFloatingPortal(container)) return false

	return referenceOpenedWithin(container, portal)
}

/**
 * Whether `element` is in `container`, or in a floating surface that opened
 * from inside `container`, at any depth. A surface that opened from a surface
 * in `container` is in `container` too.
 *
 * @remarks A surface that published no reference has no descendancy to claim.
 * A loop of references ends the search.
 *
 * @internal
 */
export function containsThroughPortals(container: Element, element: Element | null): boolean {
	const visited = new Set<Element>()

	let current = element

	while (current !== null) {
		if (container.contains(current)) return true

		const portal = closestFloatingPortal(current)

		if (portal === null || visited.has(portal)) return false

		visited.add(portal)

		current = portalReference(portal)
	}

	return false
}
