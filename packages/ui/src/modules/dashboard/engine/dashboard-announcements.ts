/**
 * The live-region text for the dashboard gestures. Each function is pure, so a
 * test reads the exact sentence that a screen reader speaks. Each takes the
 * intl of the reader and speaks in its language.
 */

import { defineMessages } from '../../../primitives/intl/intl-messages'
import type { IntlShape } from '../../../primitives/intl/types'
import { sortableMessages } from '../../../primitives/sortable/sortable-messages'
import type { DashboardDragKind } from './dashboard-drag'
import type { DashboardCell } from './dashboard-layout'
import { sameGeometry } from './dashboard-layout'

// The values of a message that names a tile at a cell.
type TileAtCell = { item: string; cell: string }

const messages = defineMessages<{
	cell: { column: number; columns: number; row: number; width: number }
	position: DashboardStackPlace
	dragStart: TileAtCell
	cannotGo: { item: string }
	atStart: TileAtCell
	swaps: TileAtCell & { partner: string }
	shifts: TileAtCell & { partner: string }
	moves: TileAtCell
	droppedAt: TileAtCell
	moved: TileAtCell
	widthStep: { item: string; count: number }
	heightStep: { item: string; count: number }
	droppedUnchanged: { item: string }
	canceled: TileAtCell
	removed: { item: string }
	duplicated: { item: string }
	tidied: { moved: number }
	others: { count: number }
}>({
	position: {
		id: 'ui.dashboard.position',
		defaultMessage: 'position {position, number} of {total, number}',
		description:
			'The place of a dashboard tile when the narrow board stacks the tiles: its place in reading order, and the count of tiles.',
	},
	cell: {
		id: 'ui.dashboard.cell',
		defaultMessage:
			'column {column, number} of {columns, number}, row {row, number}, {width, plural, one {# column} other {# columns}} wide',
		description:
			'The place of a dashboard tile: its first column, the count of columns, its row, and its width.',
	},
	dragStart: {
		id: 'ui.dashboard.dragStart',
		defaultMessage: 'Picked up {item} at {cell}.',
		description:
			'Spoken when the reader picks up a dashboard tile. The cell is the place of the tile.',
	},
	cannotGo: {
		id: 'ui.dashboard.cannotGo',
		defaultMessage: '{item} cannot go here. A drop now changes nothing.',
		description: 'Spoken while a dragged tile is over a place where it cannot go.',
	},
	atStart: {
		id: 'ui.dashboard.atStart',
		defaultMessage: '{item} is over its start place, {cell}. A drop now changes nothing.',
		description:
			'Spoken while a dragged tile is over the place where the drag started. The cell is that place: a grid cell, such as "column 3 of 24, row 2, 8 columns wide", or a place in the stack of a narrow board, such as "position 2 of 5".',
	},
	swaps: {
		id: 'ui.dashboard.swaps',
		defaultMessage: '{item} swaps with {partner}, to {cell}.',
		description:
			'Spoken while a dragged tile is over a place where a drop swaps it with another tile.',
	},
	shifts: {
		id: 'ui.dashboard.shifts',
		defaultMessage: '{item} moves before or after {partner}, to {cell}.',
		description:
			'Spoken while a dragged tile is over a place where a drop moves it next to another tile.',
	},
	moves: {
		id: 'ui.dashboard.moves',
		defaultMessage: '{item} moves to {cell}.',
		description:
			'Spoken while a dragged tile is over a place that it can take. The cell is that place.',
	},
	droppedAt: {
		id: 'ui.dashboard.droppedAt',
		defaultMessage: 'Dropped {item} at {cell}.',
		description: 'Spoken when a dragged tile drops at a new place.',
	},
	moved: {
		id: 'ui.dashboard.moved',
		defaultMessage: '{item} moved to {cell}.',
		description:
			'Spoken when an item of the menu of a dashboard tile moves the tile to a new place.',
	},
	widthStep: {
		id: 'ui.dashboard.widthStep',
		defaultMessage: '{item} resized to {count, plural, one {# column} other {# columns}} wide.',
		description:
			'Spoken when an item of the menu of a dashboard tile changes the width of the tile. The count is the new width in columns.',
	},
	heightStep: {
		id: 'ui.dashboard.heightStep',
		defaultMessage: '{item} resized to {count, plural, one {# row} other {# rows}} high.',
		description:
			'Spoken when an item of the menu of a dashboard tile changes the height of the tile. The count is the new height in rows.',
	},
	droppedUnchanged: {
		id: 'ui.dashboard.droppedUnchanged',
		defaultMessage: 'Dropped {item}. The board did not change.',
		description: 'Spoken when a dragged tile drops and nothing moves.',
	},
	canceled: {
		id: 'ui.dashboard.canceled',
		defaultMessage: 'Canceled. {item} returned to {cell}.',
		description: 'Spoken when a canceled drag puts a tile back at its place.',
	},
	removed: {
		id: 'ui.dashboard.removed',
		defaultMessage: 'Removed {item}.',
		description: 'Spoken when a tile action removes a tile.',
	},
	duplicated: {
		id: 'ui.dashboard.duplicated',
		defaultMessage: 'Duplicated {item}.',
		description: 'Spoken when a tile action makes a copy of a tile.',
	},
	tidied: {
		id: 'ui.dashboard.tidied',
		defaultMessage:
			'{moved, plural, =0 {The board is already tidy.} one {Tidied the board. Moved # tile up.} other {Tidied the board. Moved # tiles up.}}',
		description: 'Spoken when a tidy packs the board. The count is the number of tiles that moved.',
	},
	others: {
		id: 'ui.dashboard.others',
		defaultMessage: '{count, plural, one {# other tile changed.} other {# other tiles changed.}}',
		description:
			'Spoken after the sentence for a tile that moved or changed its size. The count is the number of other tiles that moved or changed their size with it.',
	},
})

/** The position of a cell in words: its first column and its width in columns. */
function describeCell(intl: IntlShape, cell: DashboardCell, columns: number): string {
	return intl.formatMessage(messages.cell, {
		column: cell.x + 1,
		columns,
		row: cell.y + 1,
		width: cell.w,
	})
}

/** The text when a drag lifts a tile. */
export function describeDragStart(
	intl: IntlShape,
	label: string,
	cell: DashboardCell,
	columns: number,
): string {
	return intl.formatMessage(messages.dragStart, {
		item: label,
		cell: describeCell(intl, cell, columns),
	})
}

/** The text when a drag previews a new place, or no change. */
export function describeDragMove(
	intl: IntlShape,
	label: string,
	cell: DashboardCell | null,
	columns: number,
	kind: DashboardDragKind | null,
	partner: string | null,
): string {
	if (cell === null || kind === null) return intl.formatMessage(messages.cannotGo, { item: label })

	const place = describeCell(intl, cell, columns)

	if (kind === 'swap' && partner !== null) {
		return intl.formatMessage(messages.swaps, { item: label, partner, cell: place })
	}

	if (kind === 'shift' && partner !== null) {
		return intl.formatMessage(messages.shifts, { item: label, partner, cell: place })
	}

	return intl.formatMessage(messages.moves, { item: label, cell: place })
}

/** The text when a drag target is the start cell of the tile, where a drop changes nothing. */
export function describeDragAtStart(
	intl: IntlShape,
	label: string,
	cell: DashboardCell,
	columns: number,
): string {
	return intl.formatMessage(messages.atStart, {
		item: label,
		cell: describeCell(intl, cell, columns),
	})
}

/** The text when a drop commits, or changes nothing. */
export function describeDragEnd(
	intl: IntlShape,
	label: string,
	cell: DashboardCell,
	columns: number,
	moved: boolean,
): string {
	return moved
		? intl.formatMessage(messages.droppedAt, {
				item: label,
				cell: describeCell(intl, cell, columns),
			})
		: intl.formatMessage(messages.droppedUnchanged, { item: label })
}

/**
 * `text`, then the count of the other tiles that change from `before` to `after`
 * with the tile `id`. With no other tile, it is only `text`.
 */
export function describeOthers(
	intl: IntlShape,
	text: string,
	id: string,
	before: readonly DashboardCell[],
	after: readonly DashboardCell[],
): string {
	const starts = new Map(before.map((cell) => [cell.id, cell]))

	const count = after.filter((cell) => {
		const start = starts.get(cell.id)

		return cell.id !== id && start !== undefined && !sameGeometry([start], [cell])
	}).length

	return count === 0 ? text : `${text} ${intl.formatMessage(messages.others, { count })}`
}

/** The text when a step of the menu of a tile moves the tile to `cell`. */
export function describeMoved(
	intl: IntlShape,
	label: string,
	cell: DashboardCell,
	columns: number,
): string {
	return intl.formatMessage(messages.moved, {
		item: label,
		cell: describeCell(intl, cell, columns),
	})
}

/**
 * The text when a step of the menu of a tile changes its span: the new width
 * in columns, or the new height in rows.
 */
export function describeResized(
	intl: IntlShape,
	label: string,
	axis: 'columns' | 'rows',
	cell: DashboardCell,
): string {
	return axis === 'columns'
		? intl.formatMessage(messages.widthStep, { item: label, count: cell.w })
		: intl.formatMessage(messages.heightStep, { item: label, count: cell.h })
}

/** The text when a drag cancels. */
export function describeDragCancel(
	intl: IntlShape,
	label: string,
	cell: DashboardCell,
	columns: number,
): string {
	return intl.formatMessage(messages.canceled, {
		item: label,
		cell: describeCell(intl, cell, columns),
	})
}

/** The text when a tile action removes a tile. */
export function describeRemove(intl: IntlShape, label: string): string {
	return intl.formatMessage(messages.removed, { item: label })
}

/** The text when a tile action duplicates a tile. */
export function describeDuplicate(intl: IntlShape, label: string): string {
	return intl.formatMessage(messages.duplicated, { item: label })
}

/** The text when a tidy packs the board, or finds nothing to move. */
export function describeTidy(intl: IntlShape, moved: number): string {
	return intl.formatMessage(messages.tidied, { moved })
}

/** The place of a tile in the re-pack: its place in reading order from `1`, and the count of tiles. */
export type DashboardStackPlace = { position: number; total: number }

/** A tile and its place in the re-pack, inside a reorder text. */
function describeSubject(intl: IntlShape, label: string, place: DashboardStackPlace): string {
	return intl.formatMessage(sortableMessages.subject, { item: label, ...place })
}

/** The text when a drag in the re-pack lifts a tile. */
export function describeStackStart(
	intl: IntlShape,
	label: string,
	place: DashboardStackPlace,
): string {
	return intl.formatMessage(sortableMessages.pickedUp, {
		subject: describeSubject(intl, label, place),
	})
}

/** The text when a drag in the re-pack previews a new place. */
export function describeStackMove(
	intl: IntlShape,
	label: string,
	place: DashboardStackPlace,
): string {
	return intl.formatMessage(sortableMessages.moved, { item: label, ...place })
}

/** The text when a drag in the re-pack is over the start place, where a drop changes nothing. */
export function describeStackAtStart(
	intl: IntlShape,
	label: string,
	place: DashboardStackPlace,
): string {
	return intl.formatMessage(messages.atStart, {
		item: label,
		cell: intl.formatMessage(messages.position, place),
	})
}

/** The text when a drop in the re-pack commits, or changes nothing. */
export function describeStackEnd(
	intl: IntlShape,
	label: string,
	place: DashboardStackPlace,
): string {
	return intl.formatMessage(sortableMessages.dropped, {
		subject: describeSubject(intl, label, place),
	})
}

/** The text when a drag in the re-pack cancels. */
export function describeStackCancel(
	intl: IntlShape,
	label: string,
	place: DashboardStackPlace,
): string {
	return intl.formatMessage(sortableMessages.returned, { item: label, ...place })
}
