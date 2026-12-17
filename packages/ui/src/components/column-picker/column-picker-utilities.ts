import type { ReactNode } from 'react'
import { foldText } from '../../core/fold-text'
import type {
	CascadeSelection,
	CascadeSelectionOptions,
	ColumnPickerCheckState,
	ColumnPickerLevel,
} from './types'

/**
 * Default {@link ColumnPickerProps.matches}: a substring match of `query`
 * against `label` that ignores case and accents.
 *
 * @internal
 */
export function matchesLabel(label: string, query: string): boolean {
	return foldText(label).includes(foldText(query))
}

/**
 * Build the "a selected parent covers its descendants" model over a tree and
 * a set of selected keys. It is the selection rule that an access picker
 * usually wants, offered for {@link ColumnPicker}'s `getState` / `onToggle` /
 * `onToggleMany`, so the picker does not hard-code it.
 *
 * Only explicitly selected keys are stored, and the set never holds a key
 * whose ancestor is also in it. A node is `checked` when it or an ancestor is
 * selected, `indeterminate` when any loaded descendant is, and `unchecked`
 * otherwise. Each node stays available: an uncheck of a covered node
 * unselects its selected ancestor and selects each loaded node beside the path
 * from that ancestor down to the node, so each node on the path that still
 * holds a selected descendant becomes `indeterminate`. When a check selects
 * each loaded child of a parent, the parent takes the place of its children.
 *
 * Walks every loaded node once to index parents; memoize the result on
 * `roots` and `selected`.
 *
 * @param roots - First-level nodes.
 * @param selected - Keys of explicitly selected nodes.
 * @param options - Tree accessors.
 * @returns The bound selection: state reads plus toggles that return a new set.
 * @example
 *   const selection = useMemo(
 *     () => createCascadeSelection(customers, selected, { getKey, getChildren }),
 *     [customers, selected],
 *   )
 *   <ColumnPicker
 *     getState={selection.getState}
 *     onToggle={(node, checked) => setSelected(selection.toggle(node, checked))}
 *     onToggleMany={(nodes, checked) => setSelected(selection.toggleMany(nodes, checked))}
 *     …
 *   />
 */
export function createCascadeSelection<T>(
	roots: readonly T[],
	selected: ReadonlySet<string>,
	{ getKey, getChildren }: CascadeSelectionOptions<T>,
): CascadeSelection<T> {
	const parentByKey = new Map<string, string>()

	const nodeByKey = new Map<string, T>()

	const stack: T[] = [...roots]

	while (stack.length > 0) {
		const node = stack.pop() as T

		const key = getKey(node)

		nodeByKey.set(key, node)

		for (const child of getChildren(node) ?? []) {
			parentByKey.set(getKey(child), key)

			stack.push(child)
		}
	}

	// Every ancestor of a selected key holds a selected descendant.
	const partial = new Set<string>()

	for (const key of selected) {
		for (let up = parentByKey.get(key); up !== undefined; up = parentByKey.get(up)) {
			if (partial.has(up)) break

			partial.add(up)
		}
	}

	/** The ancestor of `key` that is in `keys` (by default the selection as given), or `undefined`. */
	const coveringKey = (key: string, keys: ReadonlySet<string> = selected): string | undefined => {
		for (let up = parentByKey.get(key); up !== undefined; up = parentByKey.get(up)) {
			if (keys.has(up)) return up
		}

		return undefined
	}

	const childKeys = (key: string): string[] => {
		const node = nodeByKey.get(key)

		return node === undefined ? [] : (getChildren(node) ?? []).map(getKey)
	}

	const getState = (node: T): ColumnPickerCheckState => {
		const key = getKey(node)

		if (selected.has(key) || coveringKey(key) !== undefined) return 'checked'

		return partial.has(key) ? 'indeterminate' : 'unchecked'
	}

	const dropDescendants = (next: Set<string>, node: T) => {
		const below: T[] = [...(getChildren(node) ?? [])]

		while (below.length > 0) {
			const child = below.pop() as T

			next.delete(getKey(child))

			below.push(...(getChildren(child) ?? []))
		}
	}

	// Unselect the covered `key`: on each step from `key` up to the selected `top`, select the siblings.
	const uncover = (next: Set<string>, key: string, top: string) => {
		next.delete(top)

		let node = key

		for (let up = parentByKey.get(node); up !== undefined; up = parentByKey.get(up)) {
			for (const sibling of childKeys(up)) if (sibling !== node) next.add(sibling)

			if (up === top) return

			node = up
		}
	}

	// Select each ancestor of `key` whose loaded children are all selected, in place of its children.
	const collapse = (next: Set<string>, key: string) => {
		for (let up = parentByKey.get(key); up !== undefined; up = parentByKey.get(up)) {
			const children = childKeys(up)

			if (!children.every((child) => next.has(child))) return

			for (const child of children) next.delete(child)

			next.add(up)
		}
	}

	const apply = (next: Set<string>, node: T, checked: boolean) => {
		const key = getKey(node)

		// Against the set that this call builds, so a batch with a parent and its child gives the same answer in either order.
		const top = coveringKey(key, next)

		if (top !== undefined) {
			if (!checked) uncover(next, key, top)

			return
		}

		dropDescendants(next, nodeByKey.get(key) ?? node)

		if (checked) next.add(key)
		else next.delete(key)
	}

	const toggleMany = (nodes: readonly T[], checked: boolean) => {
		const next = new Set(selected)

		for (const node of nodes) apply(next, node, checked)

		if (!checked) return next

		// After the batch, once for each parent, so a Select all over a long column reads its children once.
		const parents = new Set<string>()

		for (const node of nodes) {
			const key = getKey(node)

			const parent = parentByKey.get(key)

			if (parent === undefined || parents.has(parent)) continue

			parents.add(parent)

			collapse(next, key)
		}

		return next
	}

	return {
		getState,
		toggle: (node, checked) => toggleMany([node], checked),
		toggleMany,
	}
}

/**
 * The row a navigation key moves a column's Tab stop to, clamped to the rows,
 * or `null` for any other key.
 *
 * @param key - `KeyboardEvent.key`.
 * @param index - The focused row.
 * @param last - Index of the column's last row.
 * @param page - Rows a PageUp / PageDown moves.
 * @internal
 */
export function nextRowIndex(
	key: string,
	index: number,
	last: number,
	page: number,
): number | null {
	switch (key) {
		case 'ArrowDown':
			return Math.min(index + 1, last)
		case 'ArrowUp':
			return Math.max(index - 1, 0)
		case 'Home':
			return 0
		case 'End':
			return last
		case 'PageDown':
			return Math.min(index + page, last)
		case 'PageUp':
			return Math.max(index - page, 0)
		default:
			return null
	}
}

/** One resolved {@link ColumnPicker} column: what it lists, and what is opened in it. @internal */
export type ResolvedColumn<T> = {
	level: number
	/** The opened node whose children the column lists; `undefined` for the first column. */
	parent: T | undefined
	/** Rows; `undefined` while they load. */
	items: readonly T[] | undefined
	/** Nothing is opened in the previous column, so this one has nothing to list. */
	awaitingParent: boolean
	/** Key of the row opened in this column, when it resolves to a row. */
	viewedKey: string | undefined
}

/** What {@link resolveColumns} walks. @internal */
type ResolveColumnsInput<T> = {
	levelCount: number
	/** First-level rows; `undefined` while they load. */
	items: readonly T[] | undefined
	path: readonly string[]
	getKey: (node: T) => string
	getChildren: ((node: T, level: number) => readonly T[] | undefined) | undefined
	openable: (node: T, level: number) => boolean
}

/**
 * Walk the viewed `path` down the levels, and resolve what each column lists. A
 * key that no longer resolves (its row gone from the data, or not loaded yet)
 * ends the walk: every column after it waits for a parent.
 *
 * @internal
 */
export function resolveColumns<T>({
	levelCount,
	items,
	path,
	getKey,
	getChildren,
	openable,
}: ResolveColumnsInput<T>): ResolvedColumn<T>[] {
	const columns: ResolvedColumn<T>[] = []

	let parent: T | undefined

	let rows: readonly T[] | undefined = items

	for (let level = 0; level < levelCount; level++) {
		const awaitingParent = level > 0 && parent === undefined

		const key = path[level]

		const viewed = key === undefined ? undefined : rows?.find((node) => getKey(node) === key)

		columns.push({
			level,
			parent,
			items: rows,
			awaitingParent,
			viewedKey: viewed === undefined ? undefined : key,
		})

		parent = viewed !== undefined && openable(viewed, level) ? viewed : undefined

		if (parent === undefined) rows = undefined
		else rows = getChildren ? getChildren(parent, level) : []
	}

	return columns
}

/**
 * The heading of a column: the `title` of its level, else the label of the
 * open parent, else the label of the level. The narrow layout also gives it
 * to the crumb of the column.
 *
 * @internal
 */
export function columnTitle<T>(
	config: ColumnPickerLevel<T>,
	parent: T | undefined,
	getLabel: (node: T) => string,
): ReactNode {
	if (config.title) return config.title(parent)

	return parent === undefined ? config.label : getLabel(parent)
}
