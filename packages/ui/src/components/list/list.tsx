'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useControlLock } from '../../primitives/control/context'
import { IntlMessage } from '../../primitives/intl'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { useInScrollRegion } from '../../primitives/virtual/context'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import type { ListVariant } from '../../recipes/kata/list'
import { k } from '../../recipes/kata/list'
import type { Orientation } from '../../types/orientation'
import type { ReorderDetail } from '../../types/reorder-detail'
import { ListContext } from './context'
import { ListItemReorder } from './list-item-reorder'
import { ListItemStatic } from './list-item-static'
import { useListDnd } from './use-list-dnd'
import { useListKeepFocus } from './use-list-keep-focus'
import { listItemName, useListKeyboard } from './use-list-keyboard'
import { useListWindow } from './use-list-window'

type BaseListProps<T> = Omit<ComponentProps<'ul'>, 'children'> & {
	/** Ordered items. */
	items: readonly T[]
	/** Visual variant. `separated` spaces cards apart; `outline` draws one border around the whole list with dividers; `plain` uses dividers only; `solid` renders tinted cards; `bare` spaces rows apart with no chrome, for rows of form controls. @defaultValue 'separated' */
	variant?: ListVariant
	/**
	 * Layout axis. A horizontal list stays on one row, which scrolls when it is
	 * wider than its parent.
	 * @defaultValue 'vertical'
	 */
	orientation?: Orientation
	/**
	 * Disables all drag and keyboard reorder interaction. A disabled list with
	 * `onReorder` stamps `data-disabled` on the list and on each row. A read-only
	 * list has no reorder to disable, and stamps neither.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * Keeps the focus in the list when the focused row leaves it. The same control
	 * of the row that takes its place gets the focus, such as the next Remove
	 * button. After the last row, the next tab stop after the list gets it. Set
	 * it for a list whose rows the reader removes, and give the list a `getKey`.
	 * Keep the list mounted while it is empty.
	 * @defaultValue false
	 */
	keepFocusOnRemove?: boolean
	/** Render function for each item. */
	children: (item: T, index: number) => ReactNode
}

/**
 * The key extractor of {@link List}. Each arm of {@link ListProps} takes this one
 * declaration, so the API shows one type and one description.
 */
type ListKey<T> = {
	/**
	 * Stable key extractor. A reorderable list requires it to track each row in a drag. A
	 * read-only list can omit it, and then keys each item by its index.
	 */
	getKey?: (item: T) => string
}

/**
 * The move of one row in a reorder of a {@link List}. It gives the key of the
 * row, and the index of the row before and after the move.
 */
export type ListReorderDetail = ReorderDetail

/** The reorder callbacks of {@link List}. Two arms of {@link ListProps} take this one declaration. */
type ListReorder<T> = {
	/**
	 * Fires when the reader reorders the list, with the next ordering and the move.
	 * Omit it to render a list that does not reorder. With `handle: false`, render
	 * a `<ListHandle>` in each item. A pointer drag calls it once, on the drop.
	 * Each step of a keyboard lift calls it. Escape calls it with the move of the
	 * row back to its place at the start of the lift. Each other change to `items`
	 * since then stays, such as a new row.
	 */
	onReorder?: (next: T[], detail: ListReorderDetail) => void
	/**
	 * Fires when a pointer drag or a keyboard lift starts, with the key of the
	 * row. Pair it with `onReorderEnd` to bracket the reorder. A move from the
	 * menu of a row is not a drag, and fires neither.
	 */
	onReorderStart?: (key: string) => void
	/**
	 * Fires when a pointer drag or a keyboard lift ends, with the key of the row.
	 * A drop ends it, whether or not the order changed, and so does a cancel or
	 * an unmount of the list. A lift also ends when `items` no longer holds its
	 * row, as when the app removes the row. Each start has exactly one end. It
	 * fires after the last `onReorder` of the drag or the lift.
	 */
	onReorderEnd?: (key: string) => void
}

/**
 * Props for {@link List}: the base list surface plus the reorder surface.
 *
 * @typeParam T - Shape of a single item.
 * @see {@link List} for the `getKey` requirement on a reorderable list.
 */
export type ListProps<T> = BaseListProps<T> &
	(
		| (Required<ListKey<T>> &
				ListReorder<T> & {
					/**
					 * Inserts a `<ListHandle>` as the first child of each `<ListItem>` of a
					 * list with `onReorder`. Set it to `false` to place a `<ListHandle>` in
					 * each item yourself.
					 * @defaultValue true
					 */
					handle?: boolean
				})
		| (ListKey<T> & {
				onReorder?: undefined
				onReorderStart?: undefined
				onReorderEnd?: undefined
				handle?: undefined
		  })
	)

/**
 * A list of `items`, each drawn by a `children` render function. It renders a
 * `<ul>`. It takes one of five `variant`s and either orientation. With
 * `onReorder` it becomes reorderable, by pointer drag
 * on the handle, by keyboard lift (Space then arrows, and Escape puts the item
 * back where the lift started), or from the move menu that a press on the handle
 * opens, which is the path with one pointer and no drag (WCAG 2.2 SC 2.5.7). It
 * auto-inserts a {@link ListHandle} per item unless `handle: false`. A read-only
 * list (no `onReorder`) shows none. A read-only list renders a plain `<ul>` with no
 * drag wiring. Compose {@link ListItem} (with {@link ListLabel} /
 * {@link ListDescription}) in the render function.
 *
 * @remarks
 * Client component. Reorderable lists require a stable `getKey`; the index
 * fallback remounts items mid-drag and breaks keyboard-move refocus. Each
 * reorderable row adds one Tab stop of its own, on its content area when that
 * area activates and on the `<li>` otherwise. A focusable child, such as a
 * checkbox or the handle, keeps its own stop (see {@link ListItem}). Only the
 * handle starts a pointer drag. The rows move as the pointer passes them, and the
 * list calls `onReorder` once, on the drop. The box of the list holds the dragged
 * row, so the row does not go over the content around the list. Escape and a
 * `pointercancel` cancel the drag. dnd-kit runs the drag. It loads in a chunk of
 * its own after a reorderable list mounts, so a page with only read-only lists
 * does not load it. Until the chunk arrives, the keyboard reorder works, and a
 * pointer drag does not start. When the chunk arrives, the rows mount again, and
 * the focus stays on the same control of its row.
 *
 * A read-only vertical list of more than 100 rows in a scroll region, such as
 * the body of a drawer, a sheet, or a dialog, renders only the rows in view,
 * plus a few on each side. The row that holds the focus also stays, so a
 * scroll does not take the focus out of the list. The list windows over the scroller of the region,
 * or over a box in the region that scrolls on its own, so content above the
 * list scrolls with it. Each row then has one height in CSS: by
 * default the height of a row with one {@link ListLabel} line and one
 * {@link ListDescription} line. For rows of other content, set the CSS
 * property `--list-row-content-height` of the list to the content height, such
 * as `[--list-row-content-height:4rem]`. Keep the content of each row in that
 * height. The row adds its padding and its border. The padding of the list
 * stands in for the rows outside the window, at the height of a row and the
 * gap. A server render thus paints the scroll height that the list has after
 * hydration. Each row carries `aria-posinset` and `aria-setsize`, because a screen reader cannot count rows that are not in the
 * DOM. A focused row scrolls into view, so Tab reaches the rows past the window.
 * In a server render
 * and in the hydration render, the rows that fill a tall screen render. A
 * server render thus paints the rows in view. A list that mounts after the hydration
 * renders the first twelve rows until the scroller lays out, before the paint.
 * Where the scroller measures zero, such as in jsdom, the first twelve rows
 * render too. Outside a scroll region, such as in a page that scrolls, every
 * row renders. A reorderable or horizontal list renders every row too, because
 * a drag needs every row it can pass over.
 *
 * A horizontal list does not wrap, because a drag moves a row along the
 * orientation axis only and cannot reach a row on a second line. The `<ul>` is
 * in a `list-rail` box that scrolls on the inline axis when the row is wider
 * than its parent. A dragged row near an edge of the rail scrolls it. While the
 * rail scrolls, it is a tab stop, and with an `aria-label` on the list it is
 * also a region of that name, so a keyboard user can scroll it.
 *
 * @typeParam T - Shape of a single item.
 */
export function List<T>({
	items,
	getKey,
	onReorder,
	onReorderStart,
	onReorderEnd,
	variant = 'separated',
	orientation = 'vertical',
	disabled,
	keepFocusOnRemove = false,
	handle = true,
	children,
	className,
	'aria-label': ariaLabel,
	...props
}: ListProps<T>) {
	const containerRef = useRef<HTMLUListElement>(null)

	const interactive = !disabled && onReorder !== undefined

	// Whether an item can move now. A lock, such as a `Form` while a submit runs,
	// stops a move as `disabled` does: it ends a lift, and a drag ends as a cancel
	// at its drop. The lock changes no render, so the grips stay.
	const locked = useControlLock()

	const moving = interactive && !locked

	// A read-only list has no reorder to disable, so it is never disabled.
	const reorderDisabled = !!disabled && onReorder !== undefined

	// The fallback reads the position, not the item, so duplicate primitives get
	// distinct keys. Only the read-only arm reaches it.
	const effectiveGetKey = useMemo<(item: T, index?: number) => string>(
		() => getKey ?? ((_item, index) => String(index)),
		[getKey],
	)

	const ids = useMemo(
		() => items.map((item, index) => effectiveGetKey(item, index)),
		[items, effectiveGetKey],
	)

	// A keyboard lift brackets a reorder as a pointer drag does.
	const bracket = useMemo(
		() => ({ onStart: onReorderStart, onEnd: onReorderEnd }),
		[onReorderStart, onReorderEnd],
	)

	const { liftedId, setLiftedId, onItemKeyDown, onItemBlur, menuMoves, menuMove } = useListKeyboard(
		{
			items,
			getKey: effectiveGetKey,
			orientation,
			onReorder,
			bracket,
			enabled: moving,
			containerRef,
		},
	)

	// Each item reads its own lift from the store, so a lift renders only the item
	// that lifts and the item that drops.
	const liftedStore = useKeyedStore(liftedId, keyMatcher)

	// The drag reports keys. The list maps them back to its items.
	const onReorderIds = useMemo(() => {
		if (onReorder === undefined) return undefined

		return (order: string[], detail: ListReorderDetail) => {
			const byKey = new Map(ids.map((id, index) => [id, items[index] as T]))

			onReorder(
				order.filter((id) => byKey.has(id)).map((id) => byKey.get(id) as T),
				detail,
			)
		}
	}, [ids, items, onReorder])

	// The drag names a row by its content area.
	const name = useCallback((id: string) => listItemName(containerRef.current, id), [])

	// A pointer drag drops a keyboard lift, which ends the reorder of the lift
	// before the drag starts its own.
	const startDrag = useCallback(
		(id: string) => {
			setLiftedId(null)

			onReorderStart?.(id)
		},
		[setLiftedId, onReorderStart],
	)

	const endDrag = useCallback((id: string) => onReorderEnd?.(id), [onReorderEnd])

	const describedBy = useId()

	const railRef = useScrollRegion({ label: ariaLabel })

	// dnd-kit loads in a chunk of its own, so a read-only list does not load it.
	const dnd = useListDnd(onReorder !== undefined)

	// The root changes when the parts arrive, so the focus keep reads it from state.
	const [listRoot, setListRoot] = useState<HTMLUListElement | null>(null)

	const setRoot = useComposedRefs(containerRef, setListRoot)

	// The arrival of the parts mounts the rows again, so the focus of a row
	// moves to its new row.
	useListKeepFocus(listRoot, { ids, onRemove: keepFocusOnRemove })

	// A read-only list has no reorder, so its items get no handle.
	const autoHandle = handle && onReorder !== undefined

	const contextValue = useMemo(
		() => ({
			variant,
			orientation,
			interactive,
			// A read-only list has no reorder to disable, so its handles stay hidden.
			disabled: reorderDisabled,
			liftedStore,
			itemCount: items.length,
			handle: autoHandle,
			onItemKeyDown,
			onItemBlur,
			menuMoves,
			menuMove,
			dnd,
		}),
		[
			variant,
			orientation,
			interactive,
			reorderDisabled,
			liftedStore,
			items.length,
			autoHandle,
			onItemKeyDown,
			onItemBlur,
			menuMoves,
			menuMove,
			dnd,
		],
	)

	// A long list in a scroll region renders the rows in view. Only a read-only
	// vertical list windows, because a drag needs every row that it can pass over.
	// A disabled reorderable list renders every row too, so it keeps its layout
	// when it turns enabled.
	const getItemKey = useCallback(
		(index: number) => effectiveGetKey(items[index] as T, index),
		[items, effectiveGetKey],
	)

	const inScrollRegion = useInScrollRegion()

	const windowed =
		inScrollRegion &&
		onReorder === undefined &&
		orientation === 'vertical' &&
		items.length > WINDOW_ABOVE

	const listWindow = useListWindow({
		enabled: windowed,
		count: items.length,
		getItemKey,
		listRef: containerRef,
	})

	// Memoized so a render that changes neither the order nor the rows does not
	// recreate every item element. Only the rows are held: the consumer rest spread is a fresh object every render, so
	// keeping the `<ul>` itself in here would make the memo miss every time.
	const rows = useMemo(() => {
		if (listWindow.rows !== null) {
			// The window counts the same items, so each index names one of them.
			return listWindow.rows.map((row) => {
				const { index } = row

				const item = items[index] as T

				const id = effectiveGetKey(item, index)

				return (
					<ListItemStatic key={id} id={id} index={index} position={row}>
						{children(item, index)}
					</ListItemStatic>
				)
			})
		}

		if (!interactive) {
			return items.map((item, index) => {
				const id = effectiveGetKey(item, index)

				return (
					<ListItemStatic key={id} id={id} index={index}>
						{children(item, index)}
					</ListItemStatic>
				)
			})
		}

		return items.map((item, index) => {
			const id = effectiveGetKey(item, index)

			return (
				<ListItemReorder key={id} id={id} describedBy={describedBy}>
					{children(item, index)}
				</ListItemReorder>
			)
		})
	}, [items, effectiveGetKey, interactive, children, describedBy, listWindow.rows])

	const style =
		listWindow.rows === null
			? props.style
			: {
					...props.style,
					paddingTop: listWindow.paddingTop,
					paddingBottom: listWindow.paddingBottom,
				}

	const ulProps = {
		...props,
		ref: setRoot,
		'aria-label': ariaLabel,
		'data-slot': 'list',
		'data-orientation': orientation,
		'data-disabled': dataAttr(reorderDisabled),
		className: cn(k({ variant, orientation, windowed }).base, className),
		style,
	}

	// The parts stay mounted while the list is disabled, so dnd-kit reads the
	// cancel of a drag that runs when the list turns disabled.
	const list = (
		<>
			{dnd && onReorderIds ? (
				<dnd.Group
					{...ulProps}
					ids={ids}
					orientation={orientation}
					enabled={moving}
					onReorder={onReorderIds}
					name={name}
					onStart={startDrag}
					onEnd={endDrag}
				>
					{rows}
				</dnd.Group>
			) : (
				<ul {...ulProps}>{rows}</ul>
			)}
			{interactive ? (
				<div hidden id={describedBy}>
					<IntlMessage message={sortableMessages.liftInstructions} />
				</div>
			) : null}
		</>
	)

	return (
		<ListContext value={contextValue}>
			{orientation === 'horizontal' ? (
				<div ref={railRef} data-slot="list-rail" className={k().rail}>
					{list}
				</div>
			) : (
				list
			)}
		</ListContext>
	)
}
