'use client'

import type { RefCallback } from 'react'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { createContext } from '../../../core/create-context'
import { whenLanded } from '../../../utilities/transition-landed'

/**
 * Whether the chart mounted after hydration. The frame reads it one time, at
 * its mount. Thus the first marks of a chart that the client mounts enter, and
 * the first marks of a chart that the server painted rest. Outside a frame, the
 * marks rest.
 *
 * @internal
 */
export const [ChartEntryContext] = createContext<boolean>('ChartEntry', {
	default: false,
})

/**
 * How a mark mounts:
 *
 * - `enter`: a first mark of a chart that the client mounted. It mounts at
 *   rest, and the CSS of its entry window plays its entry.
 * - `rest`: a first mark of a chart that the server painted. It mounts at
 *   rest and plays no entry.
 * - `motion`: a mark that mounts after the first marks, such as a series that a
 *   toggle shows again, or the marks of a new generation. Motion plays its
 *   entry.
 *
 * @internal
 */
export type ChartMarkEntry = 'enter' | 'rest' | 'motion'

/**
 * The entry of the marks in a group with an entry window
 * ({@link useChartEntryWindow}). Outside such a group, a mark enters through
 * Motion.
 *
 * @internal
 */
export const [ChartMarkEntryContext, useChartMarkEntry] = createContext<ChartMarkEntry>(
	'ChartMarkEntry',
	{ default: 'motion' },
)

/** The state of an entry window: `open` is the window, and `rest` and `done` are not. @internal */
type WindowState = 'open' | 'rest' | 'done'

/**
 * The CSS properties that the entry of a mark moves (`k.entry`).
 * `chart-entry.test.ts` holds the list equal to the classes.
 *
 * @internal
 */
export const ENTRY_PROPERTIES = ['scale', 'clip-path', 'stroke-dasharray', 'opacity', 'translate']

/** What {@link useChartEntryWindow} gives its group. @internal */
export type ChartEntryWindow = {
	/** The entry of the marks that mount in the group now. */
	entry: ChartMarkEntry
	/** The props of the group element: its ref, and the window attribute while the window is open. */
	props: { ref: RefCallback<Element>; 'data-entry'?: '' }
}

/**
 * Whether a mark mounts at rest: a first mark, which the CSS of its window
 * enters or which the server painted, or any mark under reduced motion.
 *
 * @param entry - The entry of the mark ({@link useChartMarkEntry}).
 * @param still - Whether the reader asks for reduced motion.
 * @internal
 */
export function mountsAtRest(entry: ChartMarkEntry, still: boolean): boolean {
	return still || entry !== 'motion'
}

/**
 * The entry window of a group of marks: the `data-entry` attribute that the
 * CSS entry of each first mark reads (`k.entry`).
 *
 * A group that mounts in a chart that the client mounted ({@link ChartEntryContext})
 * opens the window. Its first marks mount in the window, so their
 * `@starting-style` applies, and they enter. When their entry transitions
 * have landed ({@link whenLanded}), the window closes. The marks then carry no
 * CSS transition, so Motion alone moves them on a later change. Under reduced
 * motion, no transition runs, so the window closes at once.
 *
 * A browser with no `@starting-style`, which the supported floor allows,
 * opens no window, so Motion enters the marks.
 *
 * A server mark is in the page before its stylesheet, so a `@starting-style`
 * does not apply to it. A window that the server markup opened would still
 * enter the marks that hydration mounts, so a group in a chart that the server
 * painted opens no window. A `display: none` ancestor, such as a hidden
 * `Activity`, cancels the transitions, so the window closes, and the marks do
 * not enter again when they show.
 *
 * @param opens - Whether the group can open a window: `false` for a group
 * whose marks Motion enters, such as a new generation. Its first render
 * decides, and a later `false` closes the window.
 * @internal
 */
export function useChartEntryWindow(opens: boolean): ChartEntryWindow {
	const enters = use(ChartEntryContext)

	const group = useRef<Element>(null)

	// A callback, so that each kind of group element takes it.
	const ref = useCallback((node: Element | null) => {
		group.current = node
	}, [])

	const [state, setState] = useState<WindowState>(() => {
		if (!opens) return 'done'

		if (!enters) return 'rest'

		// A browser with no `@starting-style` runs no CSS entry, so Motion enters
		// the marks. The client alone mounts such a group, so the hydration does
		// not read it.
		return typeof window.CSSStartingStyleRule === 'function' ? 'open' : 'done'
	})

	// The first marks mounted at rest, or their entry has landed. A mark that
	// mounts after them enters through Motion.
	useEffect(() => {
		if (state === 'rest') setState('done')

		if (state !== 'open') return

		return whenLanded(group.current, ENTRY_PROPERTIES, () => setState('done'))
	}, [state])

	if (!opens || state === 'done') return { entry: 'motion', props: { ref } }

	if (state === 'rest') return { entry: 'rest', props: { ref } }

	return { entry: 'enter', props: { ref, 'data-entry': '' } }
}
