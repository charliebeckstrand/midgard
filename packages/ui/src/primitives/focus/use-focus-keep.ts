'use client'

import { useLayoutEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { containsThroughPortals } from '../../utilities/floating-portal-registry'
import { focusDropped } from './focus-dropped'
import { focusFromInput } from './focus-from-input'

/** The mark on the root of each live focus keep. @internal */
const KEEP = 'data-focus-keep'

/** The element that can take the focus back. @internal */
type KeepTarget = HTMLElement | SVGElement

/** A live keep: its target, and the hand-over of a focused element from a keep inside it. */
type Keep = {
	target: (lost: Element) => KeepTarget | null
	adopt: (element: Element) => void
}

/** Each live keep, by its root. @internal */
const keeps = new WeakMap<Element, Keep>()

/**
 * The element that had the focus last in a keep, and the root of the nearest
 * keep that held it (`owner`): this keep, or a keep inside it.
 */
type Last = { element: Element; owner: Element }

/** Options for {@link useFocusKeep}. @internal */
export type FocusKeepOptions = {
	/**
	 * The element that takes the focus when `lost` leaves the DOM with the
	 * focus. `lost` is not in the document, but its own subtree and its
	 * ancestors up to the removed node stay. Return `null` to give the loss to
	 * the keep around this one.
	 *
	 * @defaultValue The root of the keep.
	 */
	restore?: (lost: Element) => KeepTarget | null
	/**
	 * Whether the component gives the focus back by itself when the keep ends,
	 * as an overlay does with `useFocusReturn`. The keep then gives no focus
	 * that it holds at its end to the keep around it.
	 *
	 * @defaultValue false
	 */
	returnsFocus?: boolean
}

/** The host of each portal (`PortalHost`). @internal */
const PORTAL = '[data-slot="portal"]'

/**
 * Whether the keep at `root` holds `element`. A surface in a portal, such as a
 * menu, gives the focus back by itself (`useFloatingFocusReturn`,
 * `useFocusReturn`). Thus a keep does not hold an element of a portal in
 * `root`, as of a portal with a `container` in `root`. A keep in the portal
 * holds it.
 */
function holds(root: Element, element: Element): boolean {
	if (!root.contains(element)) return false

	const portal = element.closest(PORTAL)

	return portal === null || !root.contains(portal)
}

/** The root of the nearest keep that holds `element`, which `root` holds. */
function findOwner(element: Element, root: Element): Element {
	return element.closest(`[${KEEP}]`) ?? root
}

/** The root of the nearest keep around `root`, or `null` for none. @internal */
export function outerFocusKeep(root: Element): Element | null {
	return root.parentElement?.closest(`[${KEEP}]`) ?? null
}

/**
 * Gives the focus to the first target of the keeps from `root` outward. The
 * keep at `root` asks its own target first. When a keep has no target, the
 * nearest keep around it asks next.
 */
function giveBack(root: Element, lost: Element): void {
	for (let keep: Element | null = root; keep; keep = outerFocusKeep(keep)) {
		const target = keeps.get(keep)?.target(lost)

		if (target) {
			focusFromInput(target, { preventScroll: true })

			return
		}
	}
}

/**
 * Keeps the focus in `root` when the focused element of `root` leaves the DOM.
 * The focus moves to the target of the keep (`restore`), without a scroll of
 * the page. The default target is `root`. Thus the focus of a modal overlay
 * stays in the overlay, as at the open (`useInitialFocus`). A component gives
 * a target, such as the same control in a row that mounts again. It never
 * moves the focus after a commit by itself.
 *
 * @remarks The browser moves the focus to `<body>` when the focused element
 * leaves the DOM. A Drawer that shows its next step on a press of a card
 * removes the card, so the focus left the Drawer. The focus manager of Floating
 * UI can move the focus back (`restoreFocus`), but only for a floating element
 * with a reference, and an overlay has no reference. Not all browsers send a
 * `focusout` for an element that leaves the DOM. A mutation observer sees each
 * removal.
 *
 * The observer callback runs after the commit, so a focus that the new content
 * takes in its layout effects stays. The focus moves only from `<body>`, and
 * only when the element that last had the focus in `root` is gone.
 *
 * A blur to `<body>` that leaves the element in view, as at a press on empty
 * space, cancels the keep. A later removal of the element then does not move
 * the focus. Chromium sends a `focusout` with no `relatedTarget` also for an
 * element that leaves the DOM, and the element is still connected at that
 * time. Thus the keep reads `isConnected` one microtask after the blur, when
 * the removal is done. This is the one wait of the keep, and a component does
 * not add its own.
 *
 * A blur from an element that CSS hides does not cancel the keep. At a
 * breakpoint, the browser blurs the hidden element before React removes it, so
 * the removal that follows is still a loss.
 *
 * A press outside `root` also cancels the keep. The reader then moves away
 * from the root, and the blur of the press can remove the element in the same
 * task, as when a Grid editor commits on a click outside the grid. The focus
 * then stays where the press puts it. A press in a surface that opened from
 * `root` does not cancel it. A press on an option of a Combobox leaves the
 * focus in the field, and the pick can remove the field.
 *
 * A keep inside another keep owns each loss in its root. When the inner keep
 * has no target, the loss goes to the outer target. When the inner keep ends
 * while its root holds the focus, as when its root unmounts, the outer keep
 * holds the focused element from then on. An overlay gives the focus back by
 * itself at its close (`returnsFocus`), so its keep gives nothing to the outer
 * keep. The root of each live keep has the `data-focus-keep` mark for these
 * rules.
 *
 * A surface in a portal gives the focus back by itself. Thus a keep does not
 * hold an element of a portal that renders in `root`.
 *
 * When `root` changes to a new element, as when a list swaps its root, the
 * keep gives back a focus that the old root lost. It does this at the commit
 * of the new root.
 *
 * @param root - The root to keep the focus in, else `null`.
 * @internal
 */
export function useFocusKeep(
	root: HTMLElement | null,
	{ restore, returnsFocus = false }: FocusKeepOptions = {},
): void {
	// The element that had the focus last. It stays when `root` changes to a new
	// element, so that the new root can give back a focus that the old root lost.
	const lastRef = useRef<Last | null>(null)

	const target = useStableEvent((lost: Element) => (restore ? restore(lost) : root))

	useLayoutEffect(() => {
		if (!root) {
			lastRef.current = null

			return
		}

		const doc = root.ownerDocument

		const parent = root.parentElement

		root.setAttribute(KEEP, '')

		keeps.set(root, {
			target,
			adopt: (element) => {
				lastRef.current = { element, owner: root }
			},
		})

		// Gives back the focus when the last element is gone and the focus fell to
		// `<body>`. A keep inside this one owns each loss in its root.
		const keep = () => {
			const last = lastRef.current

			if (!last || last.element.isConnected || last.owner !== root) return

			lastRef.current = null

			if (focusDropped(doc)) giveBack(root, last.element)
		}

		const track = (event: FocusEvent) => {
			const element = event.target

			if (!(element instanceof Element)) return

			lastRef.current = holds(root, element) ? { element, owner: findOwner(element, root) } : null
		}

		const forget = (event: FocusEvent) => {
			const element = event.target

			if (event.relatedTarget !== null || lastRef.current?.element !== element) return

			// The removal of an element sends this blur too, before the element
			// leaves the DOM. See the remarks.
			queueMicrotask(() => {
				if (
					element instanceof Element &&
					element.isConnected &&
					element.checkVisibility({ visibilityProperty: true }) &&
					lastRef.current?.element === element
				) {
					lastRef.current = null
				}
			})
		}

		// A press outside the root, and outside each surface that opened from it.
		// The blur that follows it is not a loss.
		const leave = ({ target: pressed }: PointerEvent) => {
			if (!(pressed instanceof Element) || !containsThroughPortals(root, pressed)) {
				lastRef.current = null
			}
		}

		const active = doc.activeElement

		// A new root gives back the focus that the old root lost.
		if (lastRef.current && !lastRef.current.element.isConnected) {
			lastRef.current = { ...lastRef.current, owner: root }

			keep()
		} else if (active && holds(root, active)) {
			lastRef.current = { element: active, owner: findOwner(active, root) }
		}

		const observer = new MutationObserver(keep)

		doc.addEventListener('focusin', track)

		doc.addEventListener('focusout', forget)

		doc.addEventListener('pointerdown', leave, true)

		observer.observe(root, { childList: true, subtree: true })

		return () => {
			doc.removeEventListener('focusin', track)

			doc.removeEventListener('focusout', forget)

			doc.removeEventListener('pointerdown', leave, true)

			observer.disconnect()

			keeps.delete(root)

			root.removeAttribute(KEEP)

			// The keep ends while it holds an element, as when its root unmounts. The
			// keep around it then holds the element. React can remove the root before
			// this cleanup, so the search starts at the parent of the mount.
			const last = lastRef.current

			if (!returnsFocus && last) {
				const outer = parent?.closest(`[${KEEP}]`)

				if (outer) keeps.get(outer)?.adopt(last.element)
			}
		}
	}, [root, target, returnsFocus])
}
