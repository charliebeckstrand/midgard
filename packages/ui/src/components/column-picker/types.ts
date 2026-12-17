import type { ComponentProps, ReactNode } from 'react'
import type { AccessibleName } from '../../types/accessible-name'
import type { HeadingLevel } from '../heading'

/** Tri-state selection of one {@link ColumnPicker} row, as the consumer reports it through `getState`. */
export type ColumnPickerCheckState = 'checked' | 'unchecked' | 'indeterminate'

/**
 * What a column's {@link ColumnPickerLevel.count} renderer receives.
 *
 * @typeParam T - Node type.
 */
export type ColumnPickerCountInfo<T> = {
	/** The viewed node whose children fill this column; `undefined` for the first column. */
	parent: T | undefined
	/** Every row in the column. */
	total: number
	/** Rows left after the column's search. */
	visible: number
	/** The column's search text, trimmed. */
	query: string
}

/**
 * One column of a {@link ColumnPicker}: the configuration for a single tree level.
 *
 * @typeParam T - Node type.
 */
export type ColumnPickerLevel<T> = {
	/**
	 * The plural noun of the level, such as "Companies". It is the heading of
	 * the first column, and the search box of each column of the level gets
	 * the accessible name "Search" and this label.
	 */
	label: string
	/** The heading of the column. Defaults to the label of the open parent, or to {@link label} in the first column. */
	title?: (parent: T | undefined) => ReactNode
	/** The text beside the heading. Defaults to the number of rows, or to "3 of 12" while a search is set. */
	count?: (info: ColumnPickerCountInfo<T>) => ReactNode
	/** The placeholder of the search box. @defaultValue `"Search"` */
	searchPlaceholder?: string
	/**
	 * The content between the toolbar of the column and its list, such as a
	 * control that selects all of the open parent. The column does not show it
	 * while no row of the previous column is open.
	 */
	slot?: (parent: T | undefined) => ReactNode
	/** The text of the column when it has no rows. @defaultValue `"No items"` */
	empty?: ReactNode
	/** The text of the column when its search finds no rows. @defaultValue `"No results"` */
	noMatches?: (query: string) => ReactNode
	/**
	 * The text of the column while no row of the previous column is open,
	 * such as "Select a company to see its divisions.".
	 * @defaultValue `"Select a row in the previous column."`
	 */
	prompt?: ReactNode
}

/**
 * Props for {@link ColumnPicker}. Requires `aria-label` or `aria-labelledby`
 * for the picker as a whole.
 *
 * Selection is fully controlled: the picker never decides what a check means.
 * It asks `getState` / `isDisabled` per row and reports clicks through
 * `onToggle` / `onToggleMany`. {@link createCascadeSelection} implements the
 * common "a selected parent covers its descendants" model, if it fits.
 *
 * @typeParam T - Node type. Keys from `getKey` must be unique across the whole tree.
 */
export type ColumnPickerProps<T> = AccessibleName &
	Omit<ComponentProps<'div'>, 'aria-label' | 'aria-labelledby' | 'children' | 'onToggle'> & {
		/** First-level rows, in display order. */
		items: readonly T[]
		/** One entry per column, first level first. Its length is the tree's depth. */
		levels: readonly ColumnPickerLevel<T>[]
		/** Stable key, unique across every level. */
		getKey: (node: T) => string
		/** Row text; also what the default search matches. */
		getLabel: (node: T) => string
		/**
		 * Children of `node`, which sits at `level` (0-based). Return `undefined`
		 * while they load: the next column shows skeleton rows until a list arrives.
		 */
		getChildren?: (node: T, level: number) => readonly T[] | undefined
		/**
		 * Whether `node` can be opened into the next column. Rows in the last
		 * column never can. @defaultValue every row above the last level
		 */
		hasChildren?: (node: T, level: number) => boolean
		/** The row's checkbox state. */
		getState: (node: T, level: number) => ColumnPickerCheckState
		/**
		 * Whether the row's checkbox is unavailable, such as a row that the user
		 * cannot change. The row can still be opened. Select all and
		 * Deselect all skip these rows, and are disabled when every listed row is
		 * unavailable.
		 */
		isDisabled?: (node: T, level: number) => boolean
		/** Trailing meta for a row, such as a count or a badge ("3 of 7", "All"). */
		meta?: (node: T, level: number) => ReactNode
		/** Fires when the user toggles the checkbox of a row. `checked` is the state that the user asks for. */
		onToggle: (node: T, checked: boolean, level: number) => void
		/**
		 * Fires when the user presses Select all or Deselect all in a column, with
		 * the enabled rows that the search of the column shows.
		 */
		onToggleMany: (nodes: readonly T[], checked: boolean, level: number) => void
		/**
		 * Viewed path, controlled: `path[i]` is the key of the row opened in
		 * column `i`. Opening a row replaces everything from its column on.
		 */
		path?: readonly string[]
		/** Initial viewed path, uncontrolled. @defaultValue [] */
		defaultPath?: readonly string[]
		/** Fires when the viewed path changes, with the new path. */
		onPathChange?: (path: readonly string[]) => void
		/**
		 * Search predicate, given the trimmed query. @defaultValue a substring
		 * match on `getLabel` that ignores case and accents
		 */
		matches?: (node: T, query: string) => boolean
		/** Shows skeleton rows in the first column while `items` loads. @defaultValue false */
		loading?: boolean
		/** Whether each column shows a search box. @defaultValue true */
		search?: boolean
		/**
		 * Whether each column shows Select all and Deselect all. Select all is
		 * disabled while each enabled row that the column shows is checked, and
		 * Deselect all while each one is unchecked. @defaultValue true
		 */
		selectAll?: boolean
		/**
		 * Row height in pixels; every row renders at exactly this height. On a
		 * coarse pointer, a row is at least 44 px tall. @defaultValue 38
		 */
		rowHeight?: number
		/** Heading level of each column's title. @defaultValue 3 */
		titleLevel?: HeadingLevel
		/**
		 * The smallest width of a column, in pixels. When the picker is narrower than
		 * this times the number of levels, it shows one column at a time, with a
		 * breadcrumb trail of the columns before it in place of its heading. The content of the picker does not size it. In a box that
		 * sizes to its content, the picker takes this width times the number of
		 * levels. @defaultValue 176
		 */
		minColumnWidth?: number
		/**
		 * Whether the mark of the open row moves: it travels to the next row that
		 * opens in its column. Set `false` to paint it at its row with no motion.
		 * Under reduced motion, it fades to the next row and does not travel.
		 *
		 * @defaultValue true
		 */
		animate?: boolean
	}

/**
 * The tree accessors {@link createCascadeSelection} walks.
 *
 * @typeParam T - Node type.
 */
export type CascadeSelectionOptions<T> = {
	/** Stable key, unique across the whole tree. */
	getKey: (node: T) => string
	/**
	 * Loaded children; `undefined` for a leaf or for children not loaded yet.
	 * A loaded list must hold each child: a check of each listed child selects
	 * the parent, and an uncheck below a selected parent selects only the
	 * listed nodes beside the path.
	 */
	getChildren: (node: T) => readonly T[] | undefined
}

/**
 * The read and write side of an "a selected parent covers its descendants"
 * selection, bound to one selected-key set. Writes return a new set and never
 * mutate the one the selection was built from.
 *
 * @typeParam T - Node type.
 */
export type CascadeSelection<T> = {
	/** `checked` when the node or an ancestor is selected, `indeterminate` when a descendant is, else `unchecked`. */
	getState: (node: T) => ColumnPickerCheckState
	/**
	 * Checking adds the node and drops its now-covered descendants. A parent
	 * whose loaded children are then all selected takes their place. Unchecking
	 * drops the node and every selected descendant. Unchecking a covered node
	 * unselects its selected ancestor and selects each loaded node beside the
	 * path from that ancestor down to the node, so each node on the path that
	 * still holds a selected descendant becomes indeterminate.
	 */
	toggle: (node: T, checked: boolean) => Set<string>
	/** {@link toggle} over several nodes at once. */
	toggleMany: (nodes: readonly T[], checked: boolean) => Set<string>
}

/** Accessors and callbacks a {@link ColumnPicker} column shares with its rows. @internal */
export type ColumnPickerShared<T> = Pick<
	ColumnPickerProps<T>,
	'getKey' | 'getLabel' | 'getState' | 'isDisabled' | 'meta' | 'onToggle' | 'onToggleMany'
> & {
	animate: boolean
	search: boolean
	selectAll: boolean
	hasChildren: (node: T, level: number) => boolean
	matches: (node: T, query: string) => boolean
	rowHeight: number
	titleLevel: HeadingLevel
}
