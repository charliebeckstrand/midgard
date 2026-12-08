'use client'

import type { TransitionEvent } from 'react'
import { use, useEffect, useState } from 'react'
import { createContext } from '../../../core/create-context'
import { usePrefersReducedMotionReader } from '../../../hooks/use-prefers-reduced-motion'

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

/** The state of an entry window: `open` and `run` are the window, and `rest` and `done` are not. @internal */
type WindowState = 'open' | 'run' | 'rest' | 'done'

/** What {@link useChartEntryWindow} gives its group. @internal */
export type ChartEntryWindow = {
	/** The entry of the marks that mount in the group now. */
	entry: ChartMarkEntry
	/** The props of the group element: the window attribute and its transition handlers. */
	props: {
		'data-entry'?: 'open' | 'run'
		onTransitionRun?: (event: TransitionEvent) => void
		onTransitionEnd?: (event: TransitionEvent) => void
		onTransitionCancel?: (event: TransitionEvent) => void
	}
}

/** Whether a CSS transition still runs in the subtree of `group`. @internal */
function hasTransition(group: Element): boolean {
	return group
		.getAnimations({ subtree: true })
		.some((animation) => animation instanceof CSSTransition)
}

/**
 * The entry window of a group of marks: the `data-entry` attribute that the
 * CSS entry of each first mark reads (`k.entry`).
 *
 * A group that mounts in a chart that the client mounted ({@link ChartEntryContext})
 * opens the window: `data-entry="open"`. Its first marks mount in the window,
 * so their `@starting-style` applies, and they enter. The first
 * `transitionrun` moves the window to `run`, which keeps the transitions and
 * drops the `@starting-style`. When no CSS transition runs in the group, the
 * window closes. The marks then carry no CSS transition, so Motion alone moves
 * them on a later change.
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

	const [state, setState] = useState<WindowState>(() => {
		if (!opens) return 'done'

		if (!enters) return 'rest'

		// A browser with no `@starting-style` runs no CSS entry, so Motion enters
		// the marks. The client alone mounts such a group, so the hydration does
		// not read it.
		return typeof window.CSSStartingStyleRule === 'function' ? 'open' : 'done'
	})

	const reducedMotion = usePrefersReducedMotionReader()

	// The first marks mounted at rest. A mark that mounts after them enters
	// through Motion. Under reduced motion no entry runs, so no transition
	// closes the window, and it closes at once.
	useEffect(() => {
		if (state === 'rest' || (state === 'open' && reducedMotion())) setState('done')
	}, [state, reducedMotion])

	if (!opens || state === 'done') return { entry: 'motion', props: {} }

	if (state === 'rest') return { entry: 'rest', props: {} }

	const close = (event: TransitionEvent) => {
		if (!hasTransition(event.currentTarget)) setState('done')
	}

	return {
		entry: 'enter',
		props: {
			'data-entry': state,
			onTransitionRun: state === 'open' ? () => setState('run') : undefined,
			onTransitionEnd: close,
			onTransitionCancel: close,
		},
	}
}
