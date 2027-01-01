'use client'

import type { RefCallback } from 'react'
import { useCallback } from 'react'
import { isScrollOverflow } from '../utilities/scroll-overflow'
import { FOCUSABLE_SELECTOR, isTabbable } from '../utilities/tabbable'
import { observeScrollExtent } from './observe-scroll-extent'

/**
 * Whether the user can scroll `node` on either axis. The scroll size counts
 * content past the edge also for `overflow: visible`, so each axis also asks
 * whether its overflow value scrolls. A parent can set a scroll container to
 * `visible` and scroll the content itself, as the Grid does with its Table.
 *
 * @internal
 */
function scrollsOn(node: HTMLElement): boolean {
	const style = getComputedStyle(node)

	return (
		(node.scrollWidth > node.clientWidth && isScrollOverflow(style.overflowX)) ||
		(node.scrollHeight > node.clientHeight && isScrollOverflow(style.overflowY))
	)
}

/**
 * Whether `node` holds an element in the tab order that renders. The keyboard
 * can scroll the container from such an element, so the container needs no
 * Tab stop of its own. A control in a hidden subtree does not count.
 *
 * @internal
 */
function holdsTabStop(node: HTMLElement): boolean {
	// The walk stops at the first stop, so a page of controls costs one match.
	for (const element of node.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) {
		if (isTabbable(element) && element.checkVisibility()) return true
	}

	return false
}

/** Options for {@link useScrollRegion}: the accessible name the region takes while it scrolls. */
export type ScrollRegionOptions = {
	/**
	 * The accessible name of the region. While the container overflows, it
	 * carries `role="region"` and this name.
	 */
	label?: string
	/**
	 * The id of the element that names the region. It replaces `label` when
	 * both are set.
	 */
	labelledBy?: string
	/**
	 * When `true`, the container is a Tab stop only while it holds no element in
	 * the tab order. The keyboard scrolls the container from each control in it,
	 * so the container adds a Tab stop only for content that has no control. A
	 * box that fills the page uses this, because its stop puts a ring around
	 * the whole page before the first control.
	 */
	onlyWithoutControls?: boolean
	/**
	 * When `true`, the container can take the focus from a script also while it
	 * does not scroll: it then carries `tabindex="-1"`, which adds no Tab stop.
	 * A container that is the target of a focus keep uses this.
	 */
	focusable?: boolean
}

/**
 * Makes a scroll container a keyboard tab stop while its content overflows on
 * either axis. A keyboard-only user can then focus the container and scroll it
 * with the arrow keys (WCAG 2.1.1, axe `scrollable-region-focusable`).
 *
 * While the container overflows, it carries `tabindex="0"`. With a `label` or
 * a `labelledBy`, it also carries `role="region"` and that name. When the
 * content fits again, the hook removes the attributes, so a container that
 * does not scroll adds no empty tab stop. A container that holds the focus then
 * carries `tabindex="-1"` until the focus leaves it, so the focus does not fall
 * to the page. With `onlyWithoutControls`, a
 * container that holds a control adds no tab stop either. With `focusable`, a
 * container that does not scroll carries `tabindex="-1"`, so a script can still
 * focus it.
 *
 * @param options - The accessible name of the region, and whether a control in it removes the stop.
 * @returns A callback ref to attach to the scroll container.
 *
 * @remarks
 * Chromium and Firefox make an overflowing scroller focusable without help,
 * but Safari does not. The hook gives all engines the same rule. A container
 * that already carries a `tabindex` when the ref attaches keeps it, and the
 * hook does not change it.
 *
 * The state updates on a resize of the node or of its direct children, on a
 * child addition or removal, and after the fonts load. The ref removes its
 * attributes on detach (React 19 ref cleanup). The attributes go on the node
 * directly, so a change in overflow does not render the component again.
 *
 * Give the container a visible focus style, such as the `focus.inset` ring,
 * because the browser paints only its own outline.
 *
 * @example
 * ```tsx
 * const scrollRegionRef = useScrollRegion({ label: 'Activity' })
 *
 * <div ref={scrollRegionRef} className="overflow-x-auto">
 * ```
 */
export function useScrollRegion(options: ScrollRegionOptions = {}): RefCallback<HTMLElement> {
	const { label, labelledBy, onlyWithoutControls = false, focusable = false } = options

	return useCallback(
		(node: HTMLElement | null) => {
			if (!node || node.hasAttribute('tabindex')) return

			// `labelledBy` wins over `label`, as `aria-labelledby` wins in the browser.
			const labelName: [string, string] | null = label ? ['aria-label', label] : null

			const name: [string, string] | null = labelledBy ? ['aria-labelledby', labelledBy] : labelName

			let scrolls = false

			const holdsFocus = () => node.ownerDocument.activeElement === node

			const apply = (on: boolean) => {
				if (!on) {
					// The browser takes the focus from a node that loses its `tabindex`.
					if (focusable || holdsFocus()) node.setAttribute('tabindex', '-1')
					else node.removeAttribute('tabindex')

					if (name) {
						node.removeAttribute('role')

						node.removeAttribute(name[0])
					}

					return
				}

				node.setAttribute('tabindex', '0')

				if (name) {
					node.setAttribute('role', 'region')

					node.setAttribute(...name)
				}
			}

			const update = () => {
				const next = scrollsOn(node) && !(onlyWithoutControls && holdsTabStop(node))

				if (next === scrolls) return

				scrolls = next

				apply(next)
			}

			if (focusable) apply(false)

			// A blur of the window keeps the node as the active element.
			const onBlur = () => {
				if (!scrolls && !focusable && !holdsFocus()) node.removeAttribute('tabindex')
			}

			node.addEventListener('blur', onBlur)

			// The first report of the resize observer comes after the layout of the
			// frame and before its paint, so the ref does not measure on attach.
			const stopObserving = observeScrollExtent(node, update)

			// A control can come, go, or change its tab order with no change of the
			// extent. The check runs once in a frame for a burst of changes.
			let controlsFrame = 0

			const controls = onlyWithoutControls
				? new MutationObserver(() => {
						if (controlsFrame) return

						controlsFrame = requestAnimationFrame(() => {
							controlsFrame = 0

							update()
						})
					})
				: null

			controls?.observe(node, {
				subtree: true,
				childList: true,
				attributes: true,
				attributeFilter: ['tabindex', 'disabled', 'href', 'hidden', 'inert', 'type'],
			})

			let fontsCanceled = false

			// A late font changes the width of the text, so the extent can change
			// with no resize of an observed box.
			document.fonts?.ready.then(() => {
				if (!fontsCanceled) update()
			})

			return () => {
				fontsCanceled = true

				controls?.disconnect()

				cancelAnimationFrame(controlsFrame)

				stopObserving()

				node.removeEventListener('blur', onBlur)

				if (scrolls) apply(false)

				node.removeAttribute('tabindex')
			}
		},
		[label, labelledBy, onlyWithoutControls, focusable],
	)
}
