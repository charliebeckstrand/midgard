'use client'

import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	type FocusEvent,
	type KeyboardEvent,
	type KeyboardEventHandler,
	type PointerEvent,
	type RefCallback,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusDropped } from '../../primitives/focus/focus-dropped'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { k } from '../../recipes/kata/json-tree'
import { nextIndexForKey } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { DEFAULT_OVERSCAN, DEFAULT_ROW_HEIGHT, TREE_ITEM_SELECTOR } from './json-tree-constants'
import {
	flatTreeMoveTarget,
	isBranchToggle,
	jsonTreeMoveForKey,
	parkedTarget,
	windowTabStop,
} from './json-tree-keyboard'
import { JsonTreeNodeRow } from './json-tree-node-row'
import {
	type FlatNode,
	flattenTree,
	isCollapsibleDepth,
	type JsonTreeCollapsible,
	type SearchIndex,
} from './json-tree-utilities'
import type { JsonValue } from './types'
import { useJsonTreeExpansion } from './use-json-tree-expansion'

/** The stable key of a flat row. A branch has an open row and a close row on one path. */
function rowKey(node: FlatNode): string {
	return `${node.type}:${node.path}`
}

/** The mounted treeitem of the row at flat `index`, or null when windowing keeps the row out of the DOM. */
function rowAt(container: HTMLElement, index: number): HTMLElement | null {
	return container.querySelector<HTMLElement>(`[data-index="${index}"] ${TREE_ITEM_SELECTOR}`)
}

/** The flat index of the row whose treeitem has focus, or null when focus is not on a row. */
function focusedRowIndex(container: HTMLElement): number | null {
	const active = document.activeElement

	if (!(active instanceof HTMLElement) || !active.matches(TREE_ITEM_SELECTOR)) return null

	const row = active.closest<HTMLElement>('[data-index]')

	return row && container.contains(row) ? Number(row.dataset.index) : null
}

/**
 * The flat index that a navigation key reaches when that row is outside the window.
 *
 * @returns Null when focus is not on a row, when the key does not navigate, or when the target
 * row is mounted. In the last case, the roving handler moves focus over the DOM.
 */
function offWindowTarget(
	container: HTMLElement,
	key: string,
	focusable: readonly number[],
): number | null {
	const active = document.activeElement

	if (!(active instanceof HTMLElement) || !container.contains(active)) return null

	if (!active.matches(TREE_ITEM_SELECTOR)) return null

	const row = active.closest<HTMLElement>('[data-index]')

	const position = row ? focusable.indexOf(Number(row.dataset.index)) : -1

	if (position === -1) return null

	const next = nextIndexForKey(key, position, focusable.length, { orientation: 'vertical' })

	const target = next === null ? undefined : focusable[next]

	if (target === undefined || rowAt(container, target)) return null

	return target
}

/**
 * The flat index that a horizontal arrow reaches in the tree model: the first child of
 * an open branch, or the parent of a closed branch or a leaf. A fixed branch row takes
 * the two moves.
 *
 * @returns Null when focus is not on a row, when the key makes no tree move, or when
 * the move has no target. A branch row that opens or closes itself cancels the event
 * first, so it does not reach this function.
 */
function treeMoveIndex(
	container: HTMLElement,
	event: KeyboardEvent<HTMLDivElement>,
	nodes: readonly FlatNode[],
): number | null {
	const item = event.target

	if (!(item instanceof HTMLElement) || !item.matches(TREE_ITEM_SELECTOR)) return null

	const row = item.closest<HTMLElement>('[data-index]')

	if (!row || !container.contains(row)) return null

	const move = jsonTreeMoveForKey(event, item)

	return move === null ? null : flatTreeMoveTarget(nodes, Number(row.dataset.index), move)
}

/**
 * The flat index that a key reaches from focus parked on the container, see {@link parkedTarget}.
 *
 * @returns Null when focus is not parked, or when the key does not navigate.
 */
function parkedKeyTarget(
	container: HTMLElement,
	key: string,
	stored: number | null,
	focusable: readonly number[],
): number | null {
	if (stored === null || document.activeElement !== container) return null

	return parkedTarget(key, stored, focusable)
}

/**
 * Gives parked focus back to the row at flat index `stored` when the row mounts again.
 * Focus parks on the container when the focused row leaves the window: the focus keep
 * of the tree gives it to the container.
 *
 * @returns The flat index to store: the focused row, or `stored`. Null clears the index
 * when the flat list is new (`nodesChanged`).
 */
function settleFocus(
	container: HTMLElement,
	stored: number | null,
	nodesChanged: boolean,
): number | null {
	// A row that keeps focus can get a new flat index when the rows above it change.
	const focused = focusedRowIndex(container)

	if (focused !== null) return focused

	// A new flat list can put another row at the stored index.
	if (stored === null || nodesChanged) return null

	const row = rowAt(container, stored)

	if (row && document.activeElement === container) focusFromInput(row, { preventScroll: true })

	return stored
}

/**
 * Focuses the row at flat `index` when it mounts. The virtualizer mounts a row on its own
 * schedule after `scrollToIndex`, so a `MutationObserver` waits for it.
 *
 * @returns The observer that still waits, or null when the row was already mounted.
 */
function focusRowOnMount(container: HTMLElement, index: number): MutationObserver | null {
	const focusRow = () => {
		const row = rowAt(container, index)

		// Focus that went outside the tree in the meantime stays there.
		const idle = focusDropped() || container.contains(document.activeElement)

		if (row && idle) focusFromInput(row)

		return row !== null
	}

	if (focusRow()) return null

	const observer = new MutationObserver(() => {
		if (focusRow()) observer.disconnect()
	})

	observer.observe(container, { childList: true, subtree: true })

	return observer
}

type JsonTreeVirtualizedProps = {
	/** The native props of the {@link JsonTree}. The tree element takes them before its own attributes. */
	rootProps: Omit<ComponentProps<'div'>, 'children'>
	ref: RefObject<HTMLDivElement | null>
	/** The ref of the tree element: `ref` joined with the consumer ref. */
	setRoot: RefCallback<HTMLDivElement> | null
	data: JsonValue
	rootKey: string | undefined
	defaultExpandDepth: number
	collapsible: JsonTreeCollapsible
	expanded: Set<string> | undefined
	onExpandedChange: ((expanded: Set<string>) => void) | undefined
	searchValue: string
	filter: boolean
	searchIndex: SearchIndex
	/** Every branch whose subtree holds a search match, or `undefined` with no term. */
	matchPaths: ReadonlySet<string> | undefined
	virtualize: { estimateSize?: number; overscan?: number }
	maxHeight: string
	onKeyDown: KeyboardEventHandler<HTMLDivElement>
	'aria-label': string | undefined
	'aria-labelledby': string | undefined
	className?: string
}

export function JsonTreeVirtualized({
	rootProps,
	ref,
	setRoot,
	data,
	rootKey,
	defaultExpandDepth,
	collapsible,
	expanded,
	onExpandedChange,
	searchValue,
	filter,
	searchIndex,
	matchPaths,
	virtualize,
	maxHeight,
	onKeyDown,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	className,
}: JsonTreeVirtualizedProps) {
	// Uncontrolled, the open state resolves per render, as the recursive
	// variant does. A match opens its branch, and a user toggle wins over both.
	const { isOpen, toggle } = useJsonTreeExpansion({
		expanded,
		onExpandedChange,
		defaultExpandDepth,
		autoOpen: matchPaths,
	})

	// A branch that does not collapse stays open.
	const isOpenOrFixed = useCallback(
		(path: string, depth: number) => !isCollapsibleDepth(collapsible, depth) || isOpen(path, depth),
		[collapsible, isOpen],
	)

	const flatNodes = useMemo(
		() =>
			flattenTree({
				data,
				rootKey,
				isOpen: isOpenOrFixed,
				search: searchValue,
				filter,
				searchIndex,
			}),
		[data, rootKey, isOpenOrFixed, searchValue, filter, searchIndex],
	)

	// A row reports only its path. The flat walk already resolved its open state.
	const handleToggle = useCallback(
		(path: string) => {
			const row = flatNodes.find((node) => node.type === 'branch-open' && node.path === path)

			if (row?.type === 'branch-open') toggle(path, row.open)
		},
		[flatNodes, toggle],
	)

	const estimateSize = virtualize.estimateSize ?? DEFAULT_ROW_HEIGHT
	const overscan = virtualize.overscan ?? DEFAULT_OVERSCAN

	// A long value wraps, so each row measures its real height. The key holds a
	// measured height to its node when rows above it open or close.
	const getItemKey = useCallback(
		(index: number) => rowKey(flatNodes[index] as FlatNode),
		[flatNodes],
	)

	const { virtualItems, topSpacer, bottomSpacer, scrollToIndex, measureRef } = useVirtualWindow({
		count: flatNodes.length,
		getScrollElement: () => ref.current,
		estimateSize,
		overscan,
		getItemKey,
	})

	// The Tab stop rides a rendered row in view; windowing can scroll the depth-0 root out of
	// the DOM, and a stop in the overscan above the viewport scrolls the tree when it takes focus.
	const tabStop = useMemo(
		() =>
			windowTabStop(
				virtualItems.map((virtualItem) => virtualItem.index),
				flatNodes,
				overscan,
			),
		[virtualItems, flatNodes, overscan],
	)

	// The flat indices of the rows that take focus. A closing bracket is not a treeitem.
	const focusable = useMemo(
		() => flatNodes.flatMap((node, index) => (node.type === 'branch-close' ? [] : [index])),
		[flatNodes],
	)

	// One pending focus per tree. A newer navigation, or the unmount, cancels it.
	const pendingFocusRef = useRef<MutationObserver | null>(null)

	useEffect(() => () => pendingFocusRef.current?.disconnect(), [])

	// The flat index of the row that has focus. A row that scrolls past the overscan unmounts,
	// and focus then parks on the container until the row mounts again.
	const focusedIndexRef = useRef<number | null>(null)

	// The focus handlers write the index ref, so each is a stable event and not a
	// closure that render passes to a function.
	const recordFocus = useStableEvent((event: FocusEvent<HTMLDivElement>) => {
		const index = focusedRowIndex(event.currentTarget)

		if (index !== null) focusedIndexRef.current = index
	})

	// Focus that moves to an element outside the tree clears the index. A row that
	// unmounts loses focus to the body, and the focus keep parks it on the container,
	// so a blur with no next element keeps the index. The index counts only while
	// focus is parked.
	const clearFocus = useStableEvent((event: FocusEvent<HTMLDivElement>) => {
		const { currentTarget, relatedTarget } = event

		if (relatedTarget !== null && !currentTarget.contains(relatedTarget)) {
			focusedIndexRef.current = null
		}
	})

	// A press on the tree outside a row focuses the container, but it is no park. The press
	// clears the index, so the next commit and the next key do not go back to an old row,
	// as after a blur to the body.
	const clearOnPress = useStableEvent((event: PointerEvent<HTMLDivElement>) => {
		if (event.target instanceof Element && event.target.closest(TREE_ITEM_SELECTOR) === null) {
			focusedIndexRef.current = null
		}
	})

	// The tree keeps focus while the focused row is outside the window: the focus keep
	// parks it on the container, which is the default target.
	const [tree, setTree] = useState<HTMLDivElement | null>(null)

	useFocusKeep(tree)

	const setTreeRoot = useComposedRefs(setRoot, setTree)

	// The flat list of the last commit.
	const committedNodesRef = useRef(flatNodes)

	// After each commit, give parked focus back to the row when it mounts again.
	useLayoutEffect(() => {
		const nodesChanged = committedNodesRef.current !== flatNodes

		committedNodesRef.current = flatNodes

		const container = ref.current

		if (container) {
			focusedIndexRef.current = settleFocus(container, focusedIndexRef.current, nodesChanged)
		}
	})

	// The roving handler sees only the mounted rows. Home, End and the arrows that leave the
	// window take their target from the flat index, scroll it in, and focus it when it mounts.
	// The tree moves of the horizontal arrows also take their target from the flat index.
	const handleKeyDown = useCallback(
		(event: KeyboardEvent<HTMLDivElement>) => {
			// Each key press supersedes a focus that still waits for its row.
			pendingFocusRef.current?.disconnect()

			pendingFocusRef.current = null

			const container = ref.current

			// A branch row that opened or closed itself has handled the key.
			if (isBranchToggle(event)) return

			// Focus parked on the container moves from the stored row. A key with Ctrl,
			// Meta, or Alt is for the browser, so it goes to the roving handler, which
			// leaves it alone.
			const target =
				container && !hasBrowserModifier(event)
					? (parkedKeyTarget(container, event.key, focusedIndexRef.current, focusable) ??
						treeMoveIndex(container, event, flatNodes) ??
						offWindowTarget(container, event.key, focusable))
					: null

			if (container === null || target === null) {
				onKeyDown(event)

				return
			}

			event.preventDefault()

			// While focus is parked, the stored index moves to the target row.
			if (document.activeElement === container) focusedIndexRef.current = target

			// A tree move can land on a mounted row, which takes focus at once.
			const mounted = rowAt(container, target)

			if (mounted) {
				focusFromInput(mounted)

				return
			}

			scrollToIndex(target)

			pendingFocusRef.current = focusRowOnMount(container, target)
		},
		[ref, flatNodes, focusable, scrollToIndex, onKeyDown],
	)

	return (
		<div
			data-slot="json-tree"
			{...rootProps}
			ref={setTreeRoot}
			role="tree"
			aria-label={ariaLabel}
			aria-labelledby={ariaLabelledby}
			className={cn(k({ windowed: true }).base, className)}
			style={{ ...rootProps.style, maxHeight, overflow: 'auto' }}
			// Focus parks here while the focused row is outside the window.
			tabIndex={-1}
			onKeyDown={handleKeyDown}
			onFocus={composeEventHandlers(rootProps.onFocus, recordFocus)}
			onBlur={composeEventHandlers(rootProps.onBlur, clearFocus)}
			onPointerDown={composeEventHandlers(rootProps.onPointerDown, clearOnPress, {
				checkForDefaultPrevented: false,
			})}
		>
			{topSpacer > 0 && (
				<div
					role="presentation"
					data-slot="json-tree-spacer"
					className={k().spacer}
					style={{ height: topSpacer }}
				/>
			)}
			{virtualItems.map((virtualItem) => {
				const node = flatNodes[virtualItem.index]

				if (!node) return null

				return (
					<JsonTreeNodeRow
						key={virtualItem.key}
						ref={measureRef}
						node={node}
						index={virtualItem.index}
						collapsible={collapsible}
						onToggle={handleToggle}
						tabbable={virtualItem.index === tabStop}
					/>
				)
			})}
			{bottomSpacer > 0 && (
				<div
					role="presentation"
					data-slot="json-tree-spacer"
					className={k().spacer}
					style={{ height: bottomSpacer }}
				/>
			)}
		</div>
	)
}
