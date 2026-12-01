import { focusFromInput } from '../../primitives/focus/focus-from-input'

/** The root of a board, which takes the focus when no grip can. @internal */
const BOARD_SELECTOR = '[data-slot="dashboard"]'

/** The drag grip of a tile. @internal */
const GRIP_SELECTOR = '[data-slot="dashboard-handle"]'

/**
 * The grip of the first tile in `tiles` that shows one, else the board that
 * holds `within`.
 *
 * @internal
 */
export function gripOrBoard(
	tiles: readonly HTMLElement[],
	within: HTMLElement,
): HTMLElement | null {
	const grip = tiles
		.map((tile) => tile.querySelector<HTMLElement>(GRIP_SELECTOR))
		.find((element) => element !== null)

	return grip ?? within.closest<HTMLElement>(BOARD_SELECTOR)
}

/**
 * Moves the focus to the grip of the first tile in `tiles` that shows one, else
 * to the board that holds `within` ({@link gripOrBoard}). The focus therefore
 * never falls to the page.
 *
 * @internal
 */
export function focusGripOrBoard(tiles: readonly HTMLElement[], within: HTMLElement): void {
	focusFromInput(gripOrBoard(tiles, within))
}
