'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, KeyboardEvent } from 'react'
import { useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useKeyedStore } from '../../hooks/use-keyed-store'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage } from '../../primitives/intl/intl-messages'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { k } from '../../recipes/kata/json-tree'
import { toggleItem } from '../../utilities/toggle-item'
import { ContextMenu } from '../context-menu'
import { treeMoveTarget } from '../tree/tree-keyboard'
import { JsonTreeContext } from './context'
import { TREE_ITEM_SELECTOR } from './json-tree-constants'
import { isBranchToggle, jsonTreeMoveForKey } from './json-tree-keyboard'
import { JsonTreeRoot } from './json-tree-root'
import type { JsonTreeCollapsible, JsonTreeSearch } from './json-tree-utilities'
import { collectMatchPaths, hasMoreNodes, normalizeSearch } from './json-tree-utilities'
import { JsonTreeVirtualized } from './json-tree-virtualized'
import type { JsonValue } from './types'
import { useJsonTreeCopy } from './use-json-tree-copy'
import { NO_PATHS, unionExpandedSet } from './use-json-tree-expansion'
import { useSearchIndex, useSearchStore } from './use-json-tree-search'
import { useJsonTreeSearchSeed } from './use-json-tree-search-seed'

/** The name of a tree with no `rootKey`. */
const labelMessage = defineMessage({
	id: 'ui.jsonTree.label',
	defaultMessage: 'JSON',
	description: 'The accessible name of a tree that shows a JSON value, when no key names its root.',
})

/**
 * Props for {@link JsonTree}: the `data` value, expansion controls, `search`, and an optional `maxHeight` scroll region.
 * The `<div>` of the tree takes the rest. The tree sets its `role` after the rest.
 */
export type JsonTreeProps = Omit<ComponentProps<'div'>, 'children' | 'contextMenu'> & {
	/** The JSON value to render. */
	data: JsonValue
	/** Root label (renders as the root key). */
	rootKey?: string
	/**
	 * Nested levels open by default. Pass `Infinity` to expand everything.
	 * @defaultValue 1
	 */
	defaultExpandDepth?: number
	/**
	 * Which branches the reader can open and close: `true` for each branch,
	 * `false` for none, `'root'` for the root only, and `'children'` for each
	 * branch under the root.
	 *
	 * @remarks
	 * A branch that does not collapse stays open, whatever `defaultExpandDepth`,
	 * `expanded`, or `search` gives. Its row has no chevron, and the reader
	 * cannot toggle it. Use `false` when a surrounding control, such as a
	 * `Collapse`, already shows and hides the tree.
	 *
	 * @defaultValue true
	 */
	collapsible?: JsonTreeCollapsible
	/**
	 * Controlled set of expanded node paths. When provided, the tree becomes
	 * controlled and `onExpandedChange` fires on toggle. The tree stays
	 * controlled for its mount, and a later `undefined` reads as an empty set.
	 * A `search` term adds the branches that hold a match to the set through
	 * `onExpandedChange`.
	 */
	expanded?: Set<string>
	/** Fires when the expanded set changes (controlled mode). */
	onExpandedChange?: (expanded: Set<string>) => void
	/**
	 * Search term to highlight and auto-expand matching nodes. Pass a string to
	 * highlight, or `{ value, filter: true }` to also hide the nodes that do not
	 * match.
	 *
	 * @remarks
	 * A controlled tree opens a match through `onExpandedChange`: the tree adds
	 * the branches that hold a match to `expanded`. It does this one time for
	 * each new term or `data` value, so a seeded branch stays collapsible.
	 */
	search?: JsonTreeSearch
	/**
	 * Puts the tree in a scroll region, and caps the height of that region. The
	 * value is a CSS length, such as `'320px'` or `'50vh'`, or `'fill'`, which
	 * takes the height of the parent. A percentage binds only in a parent with
	 * a fixed height, so use `'fill'` in another parent. The tree sizes itself
	 * from its content, up to the cap, and then scrolls. Without `maxHeight`,
	 * the tree scrolls with the page and renders each row.
	 *
	 * @remarks
	 * Under `maxHeight`, a tree of more than 100 nodes renders only the rows in
	 * view, plus overscan. The count includes each node of `data`, open or
	 * closed, so an expand or a collapse does not change how the tree renders.
	 * The window flattens the open rows to a linear list, so expand and collapse
	 * are instant there (no animation). Each rendered row measures its real
	 * height, and a long value that wraps makes a taller row. A window is never
	 * taller than the screen, so `'fill'` in a parent with no height still binds.
	 * A print renders each row.
	 */
	maxHeight?: string
	/**
	 * Opens a menu on a right-click or a long press on a row, and on the
	 * ContextMenu key or Shift+F10 on the focused row. Its items are Copy value
	 * and Copy path. `false` keeps the native menu of the browser.
	 *
	 * @remarks
	 * A string copies with no quotes, and an object or an array copies as
	 * formatted JSON, with the entries that a `search` filter hides. A path
	 * copies as `items[0].name`, or as `["my key"]` for a key that is not an
	 * identifier. It starts below the root, so it holds no `rootKey`, and the
	 * root has no Copy path.
	 *
	 * @defaultValue true
	 */
	contextMenu?: boolean
	/**
	 * Accessible name for the tree.
	 *
	 * @defaultValue The `rootKey`, or `'JSON'` in the language of the reader with no `rootKey`.
	 */
	'aria-label'?: string
	/** Id of a visible element that names the tree. It replaces the default `aria-label`. */
	'aria-labelledby'?: string
}

/** The scroll region that `maxHeight` makes (see `k.region`). */
function resolveRegion(maxHeight: string | undefined): 'none' | 'cap' | 'fill' {
	if (maxHeight === undefined) return 'none'

	return maxHeight === 'fill' ? 'fill' : 'cap'
}

/** Reads whether a path is in the controlled expanded set. */
function expansionReader(expanded: ReadonlySet<string> | undefined): (path: string) => boolean {
	return (path) => expanded?.has(path) ?? false
}

/**
 * A collapsible tree view of a JSON value. It is a `role="tree"` over an
 * arbitrary {@link JsonValue}. Expands to `defaultExpandDepth` by default, or
 * runs controlled via `expanded` / `onExpandedChange`; `collapsible` keeps some
 * or all branches open; `search` highlights and auto-expands matching nodes
 * (and hides non-matches in filter mode). Roving-focus keyboard navigation
 * moves between tree items. `ArrowRight` opens a closed branch or moves to the
 * first child of an open one. `ArrowLeft` closes an open branch or moves to the
 * parent. On a branch that does not collapse, `ArrowRight` moves to the first
 * child and `ArrowLeft` moves to the parent. The two keys swap in a
 * right-to-left layout.
 *
 * Ctrl+C or Cmd+C copies the value of the focused row, when no text is
 * selected. The menu of a row also copies its path (see
 * {@link JsonTreeProps.contextMenu}).
 *
 * In a window of rows (see {@link JsonTreeProps.maxHeight}), Home, End and the
 * arrows also reach rows outside the window: the tree scrolls the row in and
 * focuses it when it mounts. When the focused row scrolls out of the window,
 * the focus stays in the tree, and the next key moves on from that row. The row
 * takes the focus again when it scrolls back in. Tab enters the tree on the
 * first row in view.
 *
 * @remarks
 * Client component.
 */
export function JsonTree({
	data,
	rootKey,
	defaultExpandDepth = 1,
	collapsible = true,
	expanded,
	onExpandedChange,
	search,
	maxHeight,
	contextMenu = true,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	className,
	style,
	ref: consumerRef,
	onKeyDown,
	onContextMenu,
	...props
}: JsonTreeProps) {
	const intl = useIntl()

	const ref = useRef<HTMLDivElement>(null)

	// The roving model and the tree moves read `ref`, so a consumer `ref` joins it.
	const setRoot = useComposedRefs(ref, consumerRef)

	// A tree needs a name. A visible label replaces the default.
	const label =
		ariaLabelledby === undefined
			? (ariaLabel ?? rootKey ?? intl.formatMessage(labelMessage))
			: ariaLabel

	// Outlives the nodes that write it, so a collapsed-then-reopened branch
	// restores the expansions made inside it. See `JsonTreeContext.userOpen`.
	const userOpen = useRef(new Map<string, boolean>())

	const { value: searchValue, filter } = normalizeSearch(search)

	// The first set takes control for the mount, and a later `undefined` reads
	// as an empty set, as on `useControllable` (§7.3).
	const controlled = useControlledLatch(expanded)

	// The open state of each path in the controlled set. A node reads its own
	// path, so a new set renders only the nodes whose open state changed.
	const expansion = useKeyedStore(expanded, expansionReader)

	// Controlled without a handler is read-only, as a controlled input with no
	// `onChange` is.
	const toggleExpanded = useStableEvent((path: string) => {
		if (controlled && onExpandedChange) onExpandedChange(toggleItem(expanded ?? NO_PATHS, path))
	})

	// Keyed on `data` identity, so a structurally identical value with a new
	// identity rebuilds the whole index. Correct as written: a content equality
	// walk would cost more than the rebuild it avoids.
	const indexFor = useSearchIndex(data)

	const searchIndex = indexFor(searchValue)

	const printing = useMediaQuery('print')

	// Each node counts, open or closed, so an expand never swaps the variant.
	const long = useMemo(() => hasMoreNodes(data, WINDOW_ABOVE), [data])

	// A long tree in a scroll region renders only the rows in view. A print
	// renders each row.
	const windowed = maxHeight !== undefined && long && !printing

	const region = resolveRegion(maxHeight)

	// The cap of a length region. A window is never taller than the screen, so
	// its cap holds the screen too. `k.region` drops the cap in a print.
	const rootStyle =
		region === 'cap'
			? { ...style, maxHeight: windowed ? `min(${maxHeight}, 100dvh)` : maxHeight }
			: style

	const rootClassName = cn(k({ region, windowed }).base, className)

	// Every branch whose subtree holds a search match. Also keyed on `data`, so
	// the set follows a new payload. A controlled tree takes the set as a seed,
	// and the windowed variant also opens it when uncontrolled. The uncontrolled
	// recursive variant finds its matches per node, so it skips the walk.
	const matchPaths = useMemo(
		() =>
			searchValue && (controlled || windowed)
				? collectMatchPaths(data, rootKey, searchIndex)
				: undefined,
		[controlled, windowed, searchValue, data, rootKey, searchIndex],
	)

	// Union the paths into the controlled set. Reports nothing when the set
	// already holds each path, or when the tree has no handler.
	const expandControlled = useStableEvent((paths: ReadonlySet<string>) => {
		if (!controlled || !onExpandedChange) return

		const next = unionExpandedSet(expanded ?? NO_PATHS, paths)

		if (next) onExpandedChange(next)
	})

	// A controlled walk follows only `expanded`, so the match paths go into the
	// set as a seed. One seed serves both variants.
	useJsonTreeSearchSeed(controlled ? matchPaths : undefined, expandControlled)

	const searchStore = useSearchStore(searchValue, filter)

	// The windowed variant roves over its flat rows with a roving of its own.
	const handleRovingKeyDown = useA11yRoving(ref, {
		// An exiting group is inert, and roving skips its rows.
		itemSelector: TREE_ITEM_SELECTOR,
		orientation: 'vertical',
		enabled: !windowed,
		// The recursive variant gives its one Tab stop to roving, which moves the
		// stop to the row that takes focus. Then Tab re-enters on the row that the
		// reader left.
		manageTabIndex: true,
	})

	// The horizontal arrows of the tree model: to the first child of an open
	// branch, or to the parent of a closed branch or a leaf. A fixed branch row
	// takes the two moves. A branch row opens and closes itself first and
	// records the key, see `isBranchToggle`. The windowed variant moves
	// over its flat rows, because the target row can be outside the window.
	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const item = event.target

		if (isBranchToggle(event) || !(item instanceof HTMLElement)) return

		const move = jsonTreeMoveForKey(event, item)

		if (move === null) {
			handleRovingKeyDown(event)

			return
		}

		event.preventDefault()

		focusFromInput(treeMoveTarget(event.currentTarget, item, move))
	}

	// One identity until an input of the tree changes. A new value would render
	// each node, because each node reads the context.
	const contextValue = useMemo(
		() => ({
			depth: 0,
			defaultExpandDepth,
			collapsible,
			search: searchStore,
			searchIndex: indexFor,
			path: '',
			controlled,
			expansion,
			toggleExpanded,
			userOpen,
		}),
		[defaultExpandDepth, collapsible, searchStore, indexFor, controlled, expansion, toggleExpanded],
	)

	const { items, name, aimMenu } = useJsonTreeCopy({ ref, data, rootKey, contextMenu })

	// `aimMenu` reads a cancel itself, because a cancel must also stop the menu.
	const handleContextMenu = composeEventHandlers(onContextMenu, aimMenu, {
		checkForDefaultPrevented: false,
	})

	const tree = windowed ? (
		<JsonTreeVirtualized
			rootProps={{ ...props, onContextMenu: handleContextMenu, style: rootStyle }}
			ref={ref}
			setRoot={setRoot}
			data={data}
			rootKey={rootKey}
			defaultExpandDepth={defaultExpandDepth}
			collapsible={collapsible}
			expanded={expanded}
			onExpandedChange={onExpandedChange}
			searchValue={searchValue}
			filter={filter}
			searchIndex={searchIndex}
			matchPaths={matchPaths}
			userOpen={userOpen}
			onKeyDown={onKeyDown}
			aria-label={label}
			aria-labelledby={ariaLabelledby}
			className={rootClassName}
		/>
	) : (
		<JsonTreeContext value={contextValue}>
			<div
				data-slot="json-tree"
				{...props}
				ref={setRoot}
				role="tree"
				aria-label={label}
				aria-labelledby={ariaLabelledby}
				className={rootClassName}
				style={rootStyle}
				onContextMenu={handleContextMenu}
				// Roving takes no gate: the consumer's handler runs first, then roving.
				onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown, {
					checkForDefaultPrevented: false,
				})}
			>
				<JsonTreeRoot keyName={rootKey} value={data} />
			</div>
		</JsonTreeContext>
	)

	// The wrapper stays when the menu is off, so the rows keep their state.
	return (
		<ContextMenu defaults={items} disabled={!contextMenu} aria-label={name}>
			{tree}
		</ContextMenu>
	)
}
