import type { MouseEvent } from 'react'

/**
 * The press that picked an item of a chart or a map. Every pick handler gets it
 * as its last argument.
 *
 * `pointerType` names the input: `'mouse'`, `'pen'`, `'touch'`, or
 * `'keyboard'` for Enter or Space. `count` is the number of quick presses in a
 * row on one spot, as the `detail` of a click counts them. A double-click or a
 * double tap is 2, and a key press is always 1. A handler can use it as a gate.
 * For example, a map that must not open a place on a stray tap returns early
 * while `pointerType` is `'touch'` and `count` is less than 2.
 */
export type ChartPress = {
	readonly pointerType: 'mouse' | 'pen' | 'touch' | 'keyboard'
	readonly count: number
}

/**
 * A click on one item of a chart: a category band, a pie slice, or a map
 * region. It carries the item's own identity, its data index, and the
 * {@link ChartPress} that picked it. It is the cross-filter hook: a dashboard
 * toggles a filter on what was clicked, and narrows its neighbors.
 *
 * One shape across the module, so a dashboard wires every chart the same way.
 */
export type ChartItemClick = (id: string, index: number, press: ChartPress) => void

/** The press of Enter or Space on a keyboard stop. @internal */
export const KEY_PRESS: ChartPress = { pointerType: 'keyboard', count: 1 }

/**
 * The press of a click of a mouse or a pen. The browser counts the clicks of a
 * run in `detail`. A click that no press made, such as `element.click()`,
 * counts 0, so it counts as one click. The click of a touch never reaches
 * here: the tap reports it (see `tapPress`). The marks of a chart or a map take
 * no focus, so a key makes no click on them: Enter and Space pick through the
 * keyboard cursor, with {@link KEY_PRESS}.
 *
 * @internal
 */
export function clickPress(event: MouseEvent): ChartPress {
	const { pointerType } = event.nativeEvent as Partial<PointerEvent>

	return { pointerType: pointerType === 'pen' ? 'pen' : 'mouse', count: Math.max(1, event.detail) }
}

/** The press of a touch tap, the `count`th of its run (see `useTouchTap`). @internal */
export function tapPress(count: number): ChartPress {
	return { pointerType: 'touch', count }
}
