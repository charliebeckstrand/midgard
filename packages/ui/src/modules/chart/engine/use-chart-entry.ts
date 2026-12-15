'use client'

import type { TargetAndTransition } from 'motion/react'
import { visualElementStore } from 'motion/react'
import type { RefObject } from 'react'
import { use, useEffect, useLayoutEffect, useState } from 'react'
import { createContext } from '../../../core/create-context'
import type { EntryWindow } from '../../../hooks/use-entry-window'
import { ENTRY_PROPERTIES, useEntryWindow } from '../../../hooks/use-entry-window'
import { useHydrated } from '../../../hooks/use-hydrated'
import { hasVisiblePrepaint } from './chart-prepaint/drawing'

/**
 * The entry of a group of marks that mounts now ({@link ChartMarkEntry}). The
 * frame reads the hydration one time, at its mount ({@link useChartEntry}).
 * Thus the first marks of a chart that the client mounts enter through CSS,
 * and the first marks of a chart whose marks the server painted rest. After the
 * first drawing, each group enters through Motion. Outside a frame, the marks
 * rest.
 *
 * @internal
 */
export const [ChartEntryContext] = createContext<ChartMarkEntry>('ChartEntry', {
	default: 'rest',
})

/**
 * The value of {@link ChartEntryContext} for a frame. The marks of a chart
 * that the server rendered rest where the reader saw them: in the server
 * drawing, or in a prepaint that shows a drawing at the width of the box
 * ({@link hasVisiblePrepaint}). The reader saw no marks of a chart that shows no
 * drawing, such as a fluid chart with no prepaint, or a prepaint with no step
 * at that width. Its first marks enter through CSS after the measure, as in a
 * chart that the client mounted.
 *
 * @param drawn - Whether the frame shows its drawing. Each group that mounts
 * after the first drawing enters through Motion.
 * @param plot - The plot region, which holds the prepaint.
 * @internal
 */
export function useChartEntry(drawn: boolean, plot: RefObject<HTMLElement | null>): ChartMarkEntry {
	const hydrated = useHydrated()

	const [entry, setEntry] = useState<ChartMarkEntry>(hydrated ? 'css' : 'rest')

	// The hydration commit reads the prepaint before the measure draws the first
	// marks, so the first groups read the result.
	useLayoutEffect(() => {
		if (entry === 'rest' && !drawn && plot.current && !hasVisiblePrepaint(plot.current)) {
			setEntry('css')
		}
	}, [entry, drawn, plot])

	useEffect(() => {
		if (drawn) setEntry('motion')
	}, [drawn])

	return entry
}

/**
 * How a mark mounts:
 *
 * - `css`: a first mark that the page did not show before, as in a chart
 *   that the client mounted. It mounts at rest, and the CSS of its entry
 *   window plays its entry.
 * - `rest`: a first mark of a chart whose marks the server painted. It mounts
 *   at rest and plays no entry.
 * - `motion`: a mark that mounts after the first marks, such as a series that a
 *   toggle shows again, or the marks of a new generation. Motion plays its
 *   entry.
 *
 * @internal
 */
export type ChartMarkEntry = 'css' | 'rest' | 'motion'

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

/**
 * Hands one CSS entry value of a mark to Motion. It writes the value where
 * Motion writes the property, so the mark shows it until the next frame of
 * Motion, and gives the value of each motion value that starts there.
 */
function handOffValue(node: HTMLElement | SVGElement, property: string, value: string) {
	const numbers = value.split(/[\s,]+/).map(Number.parseFloat)

	if (property === 'opacity' || property === 'clip-path') {
		node.style.setProperty(property, value)

		return property === 'opacity' ? { opacity: numbers[0] } : { clipPath: value }
	}

	// The stroke has a `pathLength` of 1, so the dash is the drawn share.
	if (property === 'stroke-dasharray') {
		const share = numbers[0] ?? 0

		node.setAttribute('stroke-dasharray', `${share} 1`)

		return { pathLength: share }
	}

	// A point scales on both axes, and a bar on one.
	if (property === 'scale') {
		const [x = 1, y = x] = value === 'none' ? [] : numbers

		node.style.setProperty('transform', `scaleX(${x}) scaleY(${y})`)

		return x === y ? { scale: x } : { scaleX: x, scaleY: y }
	}

	return {}
}

/**
 * The exit of a mark, which starts where the CSS entry of the mark is. The
 * `exit` variant of the mark calls it, because Motion resolves a variant
 * function when the exit starts. When an entry transition of the mark runs
 * then, the function stops the CSS transitions of the mark. The motion values
 * of the mark jump to the values that the entry shows. Thus each exit target
 * starts there, each other entry value holds, and Motion alone moves the mark.
 * When no entry runs, the exit is as given.
 *
 * Motion resolves the exit more than once. The first call stops the entry, so
 * a later call finds none. The entry of a reference rule (`translate`) and of
 * the dashed-line wipe (`scale`) composes with their Motion exit (`transform`),
 * so they do not hand off.
 *
 * @param node - The element of the mark.
 * @param exit - The Motion exit of the mark.
 * @internal
 */
export function handOffExit(
	node: HTMLElement | SVGElement | null | undefined,
	exit: TargetAndTransition,
) {
	const running =
		node
			?.getAnimations?.()
			.filter(
				(animation): animation is CSSTransition =>
					animation instanceof CSSTransition &&
					ENTRY_PROPERTIES.includes(animation.transitionProperty),
			) ?? []

	if (!node || running.length === 0) return exit

	// Read before the transitions stop, which drops the mark to its rest value.
	const style = getComputedStyle(node)

	const values = running.map(({ transitionProperty: property }) => ({
		property,
		value: style.getPropertyValue(property),
	}))

	node.style.transition = 'none'

	const motion = visualElementStore.get(node)

	for (const { property, value } of values) {
		for (const [key, start] of Object.entries(handOffValue(node, property, value))) {
			motion?.getValue(key, start)?.jump(start)
		}
	}

	return exit
}

/** What {@link useChartEntryWindow} gives its group. @internal */
export type ChartEntryWindow = {
	/** The entry of the marks that mount in the group now. */
	entry: ChartMarkEntry
	/** The props of the group element ({@link EntryWindow}). */
	props: EntryWindow['props']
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
 * The entry window of a group of marks ({@link useEntryWindow}), and the
 * entry of the marks that mount in the group now.
 *
 * A group of the first drawing of a chart that the client mounted
 * ({@link ChartEntryContext}) opens the window, so its first marks enter
 * through CSS. A group of the first drawing of a chart that the server
 * painted opens no window, and its first marks rest. After the first marks,
 * and in a group that mounts after the first drawing, such as value labels
 * that a later prop turns on, Motion enters each mark.
 *
 * @param opens - Whether the group can open a window: `false` for a group
 * whose marks Motion enters, such as a new generation. Its first render
 * decides, and a later `false` closes the window.
 * @internal
 */
export function useChartEntryWindow(opens: boolean): ChartEntryWindow {
	// The frame goes on to `motion` after its first drawing, so the first render decides.
	const [mount] = useState(use(ChartEntryContext))

	const { open, props } = useEntryWindow(opens && mount === 'css')

	// The first marks of a chart that the server painted mounted at rest. A
	// mark that mounts after them enters through Motion.
	const [rests, setRests] = useState(opens && mount === 'rest')

	useEffect(() => {
		if (rests) setRests(false)
	}, [rests])

	return { entry: chartMarkEntry(open, rests), props }
}

/** The entry of the marks that mount in a group now. */
function chartMarkEntry(open: boolean, rests: boolean): ChartMarkEntry {
	if (open) return 'css'

	return rests ? 'rest' : 'motion'
}
