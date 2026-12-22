import type { KeyboardEvent } from 'react'
import { clamp } from '../../../../utilities/clamp'
import { isActivationKey } from '../../../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../../../utilities/modifier-keys'
import { readKeyPress, shortcutLetter } from '../grid-edit/utilities'
import type { GridCursorRow } from './order'
import type { Coord, CursorBounds } from './position'
import { bodySpan, fromPosition, toPosition } from './position'

/**
 * Resolves a movement key to the cursor's next coord (unclamped), or `null` when
 * the key doesn't move the cursor:
 *
 * - Arrows step one cell.
 * - Home/End jump to the row's edges, or the grid's first/last cell with
 *   Ctrl/Cmd (`toGrid`).
 * - PageUp/Down jump `pageStep` rows, a count that the caller measures from
 *   the viewport.
 *
 * @internal
 */
function navTarget(
	key: string,
	base: Coord,
	rowCount: number,
	colCount: number,
	toGrid: boolean,
	pageStep: number,
): Coord | null {
	// `base.row` and the result are places in the cursor's order here, not
	// cursor rows (see `toPosition`).
	switch (key) {
		case 'ArrowUp':
			return { row: base.row - 1, col: base.col }
		case 'ArrowDown':
			return { row: base.row + 1, col: base.col }
		case 'ArrowLeft':
			return { row: base.row, col: base.col - 1 }
		case 'ArrowRight':
			return { row: base.row, col: base.col + 1 }
		case 'Home':
			return toGrid ? { row: 0, col: 0 } : { row: base.row, col: 0 }
		case 'End':
			return toGrid
				? { row: rowCount - 1, col: colCount - 1 }
				: { row: base.row, col: colCount - 1 }
		case 'PageUp':
			return { row: base.row - pageStep, col: base.col }
		case 'PageDown':
			return { row: base.row + pageStep, col: base.col }
		default:
			return null
	}
}

/** The keys that move the cursor. @internal */
export const MOVEMENT_KEYS = new Set([
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
	'PageUp',
	'PageDown',
])

/**
 * Whether the browser keeps a movement key, an activation key, or Escape. It
 * keeps each of them with Alt (history). With Ctrl or Cmd, it keeps an arrow, a
 * page key, Enter, Space, and Escape (history, a tab switch). Two chords stay
 * the grid's. Ctrl or Cmd with Home and End jumps to its first or last cell,
 * and Ctrl with Space toggles the row.
 *
 * @internal
 */
export function browserOwnsKey(event: KeyboardEvent): boolean {
	const { key } = event

	if (!MOVEMENT_KEYS.has(key) && !isActivationKey(key) && key !== 'Escape') return false

	if (!hasBrowserModifier(event)) return false

	if (event.altKey) return true

	if (key === ' ') return event.metaKey

	return key !== 'Home' && key !== 'End'
}

/**
 * Whether a key is the select-all key: Ctrl or Cmd with A, and no other
 * modifier. The WAI-ARIA APG grid pattern names it for a grid that selects
 * cells. The letter is read as the undo and the fill read theirs
 * ({@link shortcutLetter}), so a layout with no Latin letters gives the A of
 * the physical key. A press that composes text is not the key. @internal
 */
export function isSelectAllKey(event: KeyboardEvent<HTMLTableElement>): boolean {
	const press = readKeyPress(event)

	if (press.composing || press.altKey || event.shiftKey) return false

	return press.metaKey !== press.ctrlKey && shortcutLetter(press) === 'a'
}

/**
 * The cursor coord a movement key moves to from `base`, or `null` when the key
 * does not move the cursor. The move runs over places in the cursor's order
 * (see {@link toPosition}), so the header row and the new-row slot are rows of
 * it. The result is clamped to the rows that exist. Only ArrowUp from the
 * first body row reaches the header row. Every other key keeps to the body,
 * or to the header row when the move starts there or the body is empty.
 * @internal
 */
export function keyTarget(
	key: string,
	base: Coord,
	bounds: CursorBounds,
	toGrid: boolean,
	pageStep: number,
): Coord | null {
	const { count, slot, colCount } = bounds

	const body = bodySpan(count, slot)

	const from = toPosition(base.row, count, slot)

	const target = navTarget(key, { row: from, col: base.col }, body + 1, colCount, toGrid, pageStep)

	if (!target) return null

	const floor = key === 'ArrowUp' || from === 0 || body === 0 ? 0 : 1

	return { row: fromPosition(clamp(target.row, floor, body), count, slot), col: target.col }
}

/** What a key does on a one-stop row (see {@link stopAction}). @internal */
type StopAction = 'toggle' | 'descend' | 'enter' | 'swallow'

/**
 * What a key does on a group header, for the keyboard cursor. Enter or Space toggles the group. ArrowRight opens a closed
 * group, and steps into an open one. ArrowLeft closes an open group. The
 * header has one cell, so ArrowLeft on a closed group does nothing
 * (`swallow`). The key is logical (see `logicalArrowKey` in `hooks/a11y`), so
 * a right-to-left grid mirrors it.
 *
 * @returns The action, or `null` for a key that the header does not take.
 * @internal
 */
export function groupKeyAction(
	key: string,
	open: boolean,
): 'toggle' | 'descend' | 'swallow' | null {
	if (isActivationKey(key)) return 'toggle'

	if (key === 'ArrowRight') return open ? 'descend' : 'toggle'

	if (key === 'ArrowLeft') return open ? 'toggle' : 'swallow'

	return null
}

/**
 * Resolves the action of a key on a one-stop row, or `null` when the cursor
 * takes the key.
 *
 * - A group header takes its keys from {@link groupKeyAction}.
 * - A detail panel takes focus into its controls on Enter or F2.
 * - A one-stop row has no cells, so the other keys that act on a cell do
 *   nothing there.
 *
 * @internal
 */
export function stopAction(key: string, entry: GridCursorRow): StopAction | null {
	if (entry.kind === 'group') return groupKeyAction(key, entry.expanded)

	if (entry.kind === 'detail' && (key === 'Enter' || key === 'F2')) return 'enter'

	const cellKey = key === 'ArrowLeft' || key === 'ArrowRight' || isActivationKey(key)

	return cellKey ? 'swallow' : null
}

/** Whether a key moves focus into a cell: Enter or F2, with no modifier. @internal */
export function isEntryKey(event: KeyboardEvent<HTMLTableElement>): boolean {
	if (event.key !== 'Enter' && event.key !== 'F2') return false

	return !event.shiftKey && !hasBrowserModifier(event)
}
