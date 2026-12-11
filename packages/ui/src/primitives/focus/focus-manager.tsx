'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import { FloatingFocusManager } from '@floating-ui/react'
import { useIsPresent } from 'motion/react'
import type { ReactElement } from 'react'
import { liveLayers } from '../../utilities/live-layer'

/**
 * How a {@link FocusManager} manages the focus while its surface is present.
 *
 * - `'modal'`: the page outside is sealed, and Tab cycles in the surface,
 *   unless `tabOut` lets it leave.
 * - `'tab-order'`: the surface is in the tab order right after its trigger. Tab
 *   goes from the trigger into the surface, and from the surface on to the
 *   element after the trigger.
 * - `'off'`: the manager stays mounted but does nothing. Use it to turn a
 *   manager off for a time. A manager that goes away remounts the surface.
 *
 * @internal
 */
export type FocusManagerMode = 'modal' | 'tab-order' | 'off'

/**
 * Props for {@link FocusManager}.
 *
 * @internal
 */
export type FocusManagerProps = {
	/** The floating-ui root context of the surface. */
	context: FloatingRootContext
	mode: FocusManagerMode
	/**
	 * Gives the elements outside the surface that a `'modal'` manager keeps
	 * reachable. The live layers of the document stay reachable without it.
	 */
	inside?: () => Element[]
	/**
	 * Whether a `'modal'` manager seals the page outside as `inert`, in place of
	 * `aria-hidden`. The tab order then skips the sealed page, and a press does
	 * not get to it.
	 * @defaultValue false
	 */
	outsideInert?: boolean
	/**
	 * Whether Tab can leave a `'modal'` surface for the elements that `inside`
	 * gives. The manager then has no Tab guards, so Tab goes on in DOM order and
	 * does not cycle in the surface. It needs `outsideInert`, which holds the tab
	 * order off the sealed page with no guard.
	 * @defaultValue false
	 */
	tabOut?: boolean
	/** The surface. */
	children: ReactElement
}

/**
 * The focus manager of the floating and overlay shells: a
 * `FloatingFocusManager` that manages the focus only while its surface is
 * present.
 *
 * `AnimatePresence` holds an exiting subtree at the props of its last open
 * render, so a manager in that subtree does not see the close. A live manager
 * keeps the page `aria-hidden` and keeps its Tab guards through the exit, while
 * the surface is `inert` and the focus goes back to the trigger. Thus the
 * manager reads the presence of its surface (`useIsPresent`), and it turns off
 * at the close. It then clears its marks, and the page is back in the
 * accessibility tree for the exit. A reopen during the exit turns it on again.
 * A manager outside `AnimatePresence` is always present.
 *
 * The manager moves no focus. `initialFocus={-1}`: the shell gives the arrival
 * focus. `returnFocus={false}`: a manager that turns off returns the focus at
 * once, which is too early, and the shell gives the focus back by its own
 * rule. A manager that is off renders neither guards nor listeners.
 *
 * A `'modal'` manager keeps the live layers of the document, such as the toast
 * viewport, out of the sealed page (`liveLayers`), so a toast that comes while
 * the surface is open is spoken.
 *
 * @internal
 */
export function FocusManager({
	context,
	mode,
	inside,
	outsideInert = false,
	tabOut = false,
	children,
}: FocusManagerProps) {
	const present = useIsPresent()

	const modal = mode === 'modal'

	const insideElements = modal ? () => [...liveLayers(), ...(inside?.() ?? [])] : inside

	return (
		<FloatingFocusManager
			context={context}
			modal={modal}
			disabled={mode === 'off' || !present}
			initialFocus={-1}
			returnFocus={false}
			// `guards={false}` alone already forces the `inert` marking in 0.27.
			// `outsideElementsInert` states the intent, because no version promises
			// to keep that side effect.
			guards={!tabOut}
			outsideElementsInert={outsideInert}
			getInsideElements={insideElements}
		>
			{children}
		</FloatingFocusManager>
	)
}
