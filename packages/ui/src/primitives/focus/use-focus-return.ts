'use client'

import { useIsPresent } from 'motion/react'
import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useInsertionEffect, useLayoutEffect, useRef } from 'react'
import { topModalTarget } from '../../utilities/layer-stack'
import { focusDropped } from './focus-dropped'
import { takesText } from './focus-keyboard'
import { returnFocus, returnPath } from './focus-return'

/** A modal overlay, from its mount to its unmount. */
type Entry = {
	/** The order of the mount. A higher number mounted later. */
	order: number
	/**
	 * The default target: the element that had the focus as the overlay
	 * opened, or the target that an overlay below it gave at its unmount.
	 */
	target: Element | null
	/**
	 * The ancestors of the element that had the focus as the overlay opened,
	 * nearest first, below `<body>`. When the target is gone at the close, the
	 * focus goes into the nearest one that is still in the page.
	 */
	path: Element[]
	/** Whether the overlay is open: mounted, and not in its exit. */
	open: boolean
	/** Ends the hold of the activation keys ({@link holdKeys}), if any. */
	release?: () => void
}

/** The mounted modal overlays. */
const entries = new Set<Entry>()

let mounts = 0

/** Adds the entry of an overlay that mounts, with `target` as its default target. */
function mount(target: Element | null): Entry {
	mounts += 1

	const entry: Entry = { order: mounts, target, path: returnPath(target), open: true }

	entries.add(entry)

	return entry
}

/** Whether `target` is not an element that can get the focus back. */
function missing(target: Element | null): boolean {
	return (
		!(target instanceof HTMLElement) || !target.isConnected || target === target.ownerDocument.body
	)
}

/**
 * Stops the keys that activate `element` until the release: Enter, and Space
 * when `element` takes no text. A key that the hold stops goes to no handler,
 * and has no default action. Its release is stopped too, because a button
 * takes a Space press on the release of the key. The other keys, such as Tab
 * and the arrows, go on.
 *
 * @returns The release.
 */
function holdKeys(element: HTMLElement): () => void {
	const doc = element.ownerDocument

	const held = new Set<string>()

	const onKey = (event: KeyboardEvent) => {
		if (event.target !== element) return

		const activates = event.key === 'Enter' || (event.key === ' ' && !takesText(element))

		if (event.type === 'keydown' && activates) held.add(event.key)
		else if (!held.delete(event.key)) return

		event.preventDefault()

		event.stopImmediatePropagation()
	}

	doc.addEventListener('keydown', onKey, true)

	doc.addEventListener('keyup', onKey, true)

	return () => {
		doc.removeEventListener('keydown', onKey, true)

		doc.removeEventListener('keyup', onKey, true)
	}
}

/**
 * Whether `target` is in a floating surface that is hidden, such as a Popover
 * under the overlay that opened from it. The surface shows again when the
 * overlay unmounts (`isCoveredByOverlay`).
 */
function inHiddenSurface(target: Element | null): boolean {
	const surface = target?.closest('[data-slot="floating-surface"]')

	return surface != null && getComputedStyle(surface).visibility === 'hidden'
}

/**
 * Gives the focus to `target`, or, when it is gone, near its old place. With a target of `<body>`,
 * nothing had the focus as the overlay opened, as when the page opens with the overlay. The top
 * modal overlay that stays open then gets the focus, if any.
 */
function focusTarget(entry: Entry, target: Element | null): void {
	const none = target !== null && target === target.ownerDocument.body

	returnFocus(none ? (topModalTarget() ?? target) : target, entry.path, { preventScroll: true })
}

/**
 * Gives the focus back to `target` for `entry`, which closed. An overlay that
 * mounted after it and is open owns the focus, so the focus stays. The element
 * that gets the focus takes no activation key until the overlay unmounts or
 * opens again ({@link holdKeys}). A target in a hidden floating surface gets
 * the focus at the unmount ({@link giveBack}).
 */
function giveBackAtClose(entry: Entry, target: Element | null): void {
	if ([...entries].some((other) => other.order > entry.order && other.open)) return

	const doc = (target ?? entry.path[0])?.ownerDocument

	if (!doc || !focusDropped(doc) || inHiddenSurface(target)) return

	focusTarget(entry, target)

	const active = doc.activeElement

	if (active instanceof HTMLElement && active !== doc.body) entry.release = holdKeys(active)
}

/**
 * Gives the focus back to `target` for `entry`, which unmounted. An overlay
 * that mounted after it takes the target instead, if its own target is
 * missing.
 */
function giveBack(entry: Entry, target: Element | null): void {
	const above = [...entries].filter((other) => other.order > entry.order)

	if (above.length > 0) {
		for (const other of above) {
			if (!missing(other.target)) continue

			other.target = target

			other.path = entry.path
		}

		return
	}

	const doc = (target ?? entry.path[0])?.ownerDocument

	if (!doc || !focusDropped(doc)) return

	focusTarget(entry, target)
}

/**
 * Gives the focus back when a modal overlay closes, and again when it
 * unmounts if the focus fell to `<body>` in the exit. The target is
 * `returnFocusTo`, else the element that had the focus as the overlay opened.
 *
 * @remarks The focus manager of Floating UI returns the focus when it is
 * disabled, and the overlay disables it at the close. The focus manager would
 * return it before it gives the page back, and the page can be `inert` then.
 * Thus the overlay gives the focus manager no return focus and returns the
 * focus itself, in an effect after the commit of the close. React runs the
 * cleanup of each effect of that commit before the effect, so the page is not
 * sealed at that time. The focus thus does not stay on `<body>` for the exit
 * (WCAG 2.4.3). React runs the effect in the task of the commit, so no frame
 * shows the focus on `<body>`. A close from a key or a press commits in a sync
 * lane. At a close from other code, such as the end of a request, the focus
 * manager sets state in a layout effect. That sync update makes React run the
 * passive effects first, in the same task
 * (`overlay-code-close-focus.test.tsx`).
 *
 * A target in a Popover under the overlay is the exception. The Popover stays
 * hidden until the overlay unmounts, and a hidden element takes no focus. The
 * focus thus stays on `<body>` for the exit, and the target gets it at the
 * unmount.
 *
 * The element that gets the focus at the close takes no Enter, and no Space
 * unless it takes text, until the overlay unmounts or opens again. A fast
 * second Enter on a button of the panel thus does not press the trigger and
 * open the overlay again.
 *
 * When the target is gone, the focus goes into the nearest ancestor of the
 * old focus that is still in the page. When nothing had the focus as the
 * overlay opened, the focus goes to the top modal overlay that stays open, if
 * any (`topModalTarget`). The page can open with two overlays, and the one above then
 * opens before the one below takes the focus.
 *
 * After a press of a pointer, the focus comes back without a focus ring. After
 * a key press, the ring shows.
 *
 * The focus comes back only from `<body>`. The overlay moves the focus there
 * at the close, and the browser moves it there when the focused element of an
 * open overlay unmounts. A focus that went anywhere else stays.
 *
 * An overlay can open as another overlay closes, such as a Drawer that opens
 * from a pick in a command palette. The focus then belongs to the overlay that
 * mounted later. Thus an overlay does not move the focus while an overlay that
 * mounted after it is open, or at its unmount while an overlay that mounted
 * after it is on screen. Each such overlay whose target is gone, or is no
 * element, takes the target of the overlay that unmounts. The target of the
 * Drawer is the pick, which unmounts with the palette, so the focus goes back
 * to the trigger of the palette when the Drawer closes.
 *
 * The call must be in the subtree that unmounts at the end of the exit. An
 * overlay that unmounts with no exit gives the focus back at the unmount.
 *
 * The hook reads `returnFocusTo` after the commit that closes the overlay, and
 * after the commit that unmounts it. A ref that the same commit sets, or a
 * getter that finds an element that the commit mounts, thus gives the target.
 *
 * @param returnFocusTo - The element to focus at the close, if any.
 * @internal
 */
export function useFocusReturn(returnFocusTo: RefObject<HTMLElement | null> | undefined): void {
	// The target after the commit that closes or unmounts the overlay. A
	// `returnFocusTo` that the commit sets counts, and so does an element that
	// mounts in that commit.
	const targetFor = useEffectEvent((entry: Entry) => returnFocusTo?.current ?? entry.target)

	const present = useIsPresent()

	const entryRef = useRef<Entry | null>(null)

	// The element that had the focus as the overlay opened. React runs an
	// insertion effect before each layout effect of the commit, and it focuses a
	// field with `autoFocus` with the layout effects. The panel mounts in a later
	// commit than the open, so a menu that closed at the open, such as the menu of
	// the row that opened the overlay, has given the focus to its trigger already.
	const openerRef = useRef<Element | null>(null)

	useInsertionEffect(() => {
		openerRef.current = document.activeElement
	}, [])

	useLayoutEffect(() => {
		const entry = mount(openerRef.current)

		entryRef.current = entry

		return () => {
			entries.delete(entry)

			entry.release?.()

			// The microtask runs after the commit removes the overlay from the DOM,
			// and after the layout effects of an overlay that mounts in the same
			// commit add its entry.
			queueMicrotask(() => giveBack(entry, targetFor(entry)))
		}
	}, [])

	// A passive effect, so the focus manager has cleared the marks of the page
	// (an effect cleanup of the same commit), and each overlay that mounts in
	// the commit has its entry (a layout effect).
	useEffect(() => {
		const entry = entryRef.current

		if (!entry) return

		entry.open = present

		if (!present) {
			giveBackAtClose(entry, targetFor(entry))

			return
		}

		// A reopen during the exit: the overlay takes the focus again.
		entry.release?.()

		entry.release = undefined
	}, [present])
}
