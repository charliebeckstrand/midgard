'use client'

import type { TargetAndTransition } from 'motion/react'
import { visualElementStore } from 'motion/react'
import type { RefCallback } from 'react'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { createContext } from '../../../core/create-context'
import { dataAttr } from '../../../core/data-attr'
import { useHydrated } from '../../../hooks/use-hydrated'
import { whenLanded } from '../../../utilities/transition-landed'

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
 * The value of {@link ChartEntryContext} for a frame. The first render decides,
 * so the hydration of a chart whose marks the server painted never enters its
 * first marks. A chart that the server rendered with no marks, such as a fluid
 * chart with no prepaint, enters them through CSS after the measure.
 *
 * @param drawn - Whether the frame shows its drawing. Each group that mounts
 * after the first drawing enters through Motion.
 * @param prepainted - Whether the frame shows a prepaint of its marks.
 * @internal
 */
export function useChartEntry(drawn: boolean, prepainted: boolean): ChartMarkEntry {
	const hydrated = useHydrated()

	const [entry, setEntry] = useState<ChartMarkEntry>(
		hydrated || !(drawn || prepainted) ? 'css' : 'rest',
	)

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
 * The CSS properties that the entry of a mark moves (`k.entry`).
 * `chart-entry.test.ts` holds the list equal to the classes.
 *
 * @internal
 */
export const ENTRY_PROPERTIES = ['scale', 'clip-path', 'stroke-dasharray', 'opacity', 'translate']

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
	/** The props of the group element: its ref, and the window attribute while the window is open. */
	props: { ref: RefCallback<Element>; 'data-entry': '' | undefined }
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
 * A group of the first drawing of a chart that the client mounted
 * ({@link ChartEntryContext}) opens the window. Its first marks mount in the window, so their
 * `@starting-style` applies, and they enter. When no entry transition runs in
 * the group ({@link whenLanded}), the window closes. A mark that mounts in the
 * open window enters too, and holds the window open. The marks then carry no
 * CSS transition, so Motion alone moves them on a later change. Under reduced
 * motion, no transition runs, so the window closes at once.
 *
 * A browser with no `@starting-style`, which the supported floor allows,
 * opens no window, so Motion enters the marks.
 *
 * A group that mounts after the first drawing, such as value labels that a
 * later prop turns on, opens no window, and Motion enters its marks.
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
	const mount = use(ChartEntryContext)

	const group = useRef<Element>(null)

	// A callback, so that each kind of group element takes it.
	const ref = useCallback((node: Element | null) => {
		group.current = node
	}, [])

	// The window is open while the entry is `css`.
	const [entry, setEntry] = useState<ChartMarkEntry>(() => {
		if (!opens) return 'motion'

		if (mount !== 'css') return mount

		// A browser with no `@starting-style` runs no CSS entry, so Motion enters
		// the marks. The client alone mounts such a group, so the hydration does
		// not read it.
		return typeof window.CSSStartingStyleRule === 'function' ? 'css' : 'motion'
	})

	// The first marks mounted at rest, or their entry has landed. A mark that
	// mounts after them enters through Motion.
	useEffect(() => {
		if (entry === 'rest') setEntry('motion')

		if (entry !== 'css') return

		return whenEntered(group.current, () => setEntry('motion'))
	}, [entry])

	const mounts = opens ? entry : 'motion'

	return { entry: mounts, props: { ref, 'data-entry': dataAttr(mounts === 'css') } }
}

/**
 * Calls `land` when no entry transition runs in `group`. A mark that mounts in
 * the open window, such as a series that a toggle shows again after its exit,
 * starts its entry after a read, so the function reads the group again each
 * time that the transitions land.
 *
 * @returns A function that cancels the call.
 */
function whenEntered(group: Element | null, land: () => void): () => void {
	let cancel = () => {}

	const read = () => {
		let waited = false

		cancel = whenLanded(group, ENTRY_PROPERTIES, () => (waited ? read() : land()))

		waited = true
	}

	read()

	return () => cancel()
}
