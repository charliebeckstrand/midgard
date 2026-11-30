'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, type KeyboardEvent, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useKeyedStore } from '../../hooks/use-keyed-store'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { defineMessage } from '../../primitives/intl/intl-messages'
import { useIntl } from '../../primitives/intl/use-intl'
import { k } from '../../recipes/kata/json-tree'
import { toggleItem } from '../../utilities/toggle-item'
import { treeMoveTarget } from '../tree/tree-keyboard'
import { JsonTreeContext } from './context'
import { TREE_ITEM_SELECTOR } from './json-tree-constants'
import { isBranchToggle, jsonTreeMoveForKey } from './json-tree-keyboard'
import { JsonTreeRoot } from './json-tree-root'
import {
	collectMatchPaths,
	type JsonTreeCollapsible,
	type JsonTreeSearch,
	normalizeSearch,
} from './json-tree-utilities'
import { JsonTreeVirtualized } from './json-tree-virtualized'
import type { JsonValue } from './types'
import { NO_PATHS, unionExpandedSet } from './use-json-tree-expansion'
import { useSearchIndex, useSearchStore } from './use-json-tree-search'
import { useJsonTreeSearchSeed } from './use-json-tree-search-seed'

/** Row-virtualization options for {@link JsonTree}: the required scroll-container `maxHeight`, plus optional windowing tuning. */
export type JsonTreeVirtualize = { maxHeight: string; estimateSize?: number; overscan?: number }

/** The name of a tree with no `rootKey`. */
const labelMessage = defineMessage({
	id: 'ui.jsonTree.label',
	defaultMessage: 'JSON',
	description: 'The accessible name of a tree that shows a JSON value, when no key names its root.',
})

/**
 * Props for {@link JsonTree}: the `data` value, expansion controls, `search`, and optional `virtualize` windowing.
 * The `<div>` of the tree takes the rest. The tree sets its `role` after the rest.
 */
export type JsonTreeProps = Omit<ComponentProps<'div'>, 'children'> & {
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
	 * Enables row virtualization with `{ maxHeight }` (the cap on the scroll
	 * container) plus optional `estimateSize` / `overscan`. Flattens the visible
	 * tree into a linear list and renders only the viewport slice plus overscan.
	 * Expand/collapse is instant (no animation); leave this off when the
	 * animation matters.
	 *
	 * @remarks
	 * `maxHeight` alone is enough. The tree sizes itself from its content, up to
	 * the cap, and then scrolls. A fixed height from `className` also works, under
	 * the same cap. Each rendered row measures its real height, and a long value
	 * that wraps makes a taller row. `estimateSize` is only the first guess for a
	 * row that has not rendered yet. A guess near the usual row height keeps the
	 * scrollbar steady.
	 */
	virtualize?: JsonTreeVirtualize
	/**
	 * Accessible name for the tree.
	 *
	 * @defaultValue The `rootKey`, or `'JSON'` in the language of the reader with no `rootKey`.
	 */
	'aria-label'?: string
	/** Id of a visible element that names the tree. It replaces the default `aria-label`. */
	'aria-labelledby'?: string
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
 * Under `virtualize`, the tree flattens the visible rows to a linear list and
 * renders only the viewport slice plus overscan. There, Home, End and the
 * arrows also reach rows outside the window: the tree scrolls the row in and
 * focuses it when it mounts. When the focused row scrolls out of the window,
 * the focus stays in the tree, and the next key moves on from that row. The row
 * takes the focus again when it scrolls back in. Tab enters the tree on the
 * first row in view.
 *
 * @remarks
 * Client component. `virtualize` carries its own `maxHeight` and
 * disables expand/collapse animation.
 */
export function JsonTree({
	data,
	rootKey,
	defaultExpandDepth = 1,
	collapsible = true,
	expanded,
	onExpandedChange,
	search,
	virtualize,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	className,
	ref: consumerRef,
	onKeyDown,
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

	const windowed = virtualize != null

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

	const handleRovingKeyDown = useA11yRoving(ref, {
		// An exiting group is inert, and roving skips its rows.
		itemSelector: TREE_ITEM_SELECTOR,
		orientation: 'vertical',
		// The recursive variant gives its one Tab stop to roving, which moves the
		// stop to the row that takes focus. Then Tab re-enters on the row that the
		// reader left. The windowed variant seats the stop on a mounted row itself.
		manageTabIndex: !windowed,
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

	if (windowed) {
		return (
			<JsonTreeVirtualized
				rootProps={props}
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
				virtualize={virtualize}
				maxHeight={virtualize.maxHeight}
				// Roving takes no gate: the consumer's handler runs first, then roving.
				onKeyDown={composeEventHandlers(onKeyDown, handleRovingKeyDown, {
					checkForDefaultPrevented: false,
				})}
				aria-label={label}
				aria-labelledby={ariaLabelledby}
				className={className}
			/>
		)
	}

	return (
		<JsonTreeContext value={contextValue}>
			<div
				data-slot="json-tree"
				{...props}
				ref={setRoot}
				role="tree"
				aria-label={label}
				aria-labelledby={ariaLabelledby}
				className={cn(k().base, className)}
				// Roving takes no gate: the consumer's handler runs first, then roving.
				onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown, {
					checkForDefaultPrevented: false,
				})}
			>
				<JsonTreeRoot keyName={rootKey} value={data} />
			</div>
		</JsonTreeContext>
	)
}
