'use client'

import type { CompositionEvent, FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { Fragment, useCallback, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import { pitchLength, useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { OVERSCAN, WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { k } from '../../recipes/kata/column-picker'
import { CHECK_SELECTOR, ROW_SELECTOR } from './column-picker-constants'
import type { ColumnPickerCrumb } from './column-picker-header'
import { ColumnPickerHeader } from './column-picker-header'
import { ColumnPickerList } from './column-picker-list'
import { columnPickerMessages as messages } from './column-picker-messages'
import { ColumnPickerRow } from './column-picker-row'
import { columnTitle, nextRowIndex } from './column-picker-utilities'
import type { ColumnPickerCountInfo, ColumnPickerLevel, ColumnPickerShared } from './types'
import { useColumnPickerFocus } from './use-column-picker-focus'
import { useColumnPickerInitialScroll } from './use-column-picker-initial-scroll'

/**
 * Props for {@link ColumnPickerColumn}.
 *
 * @internal
 */
type ColumnPickerColumnProps<T> = {
	level: number
	config: ColumnPickerLevel<T>
	/** The viewed node whose children fill this column; `undefined` for the first column. */
	parent: T | undefined
	/** Rows; `undefined` while they load. */
	items: readonly T[] | undefined
	/** Nothing is viewed in the previous column yet, so this one has no rows to show. */
	awaitingParent: boolean
	/** Key of the row opened into the next column. */
	viewedKey: string | undefined
	/** Prefix for this column's element ids. */
	id: string
	/** Id of the next column's list while it is on screen, for the open row's `aria-controls`. */
	nextListId: string | undefined
	shared: ColumnPickerShared<T>
	/** Open `node`; `focusNext` moves focus into the column it opens. */
	onView: (node: T, level: number, focusNext: boolean) => void
	/** Close the open row of `level` and the columns after it. */
	onClose: (level: number) => void
	/** Narrow layout only: a crumb for each column before this one. */
	trail?: readonly ColumnPickerCrumb[]
	/** ArrowLeft from a row: hand focus to the previous column. */
	onFocusPrevious?: () => void
	/** The picker asks this column to take focus (its active row, else its search box, else its last crumb). */
	wantsFocus: boolean
	onFocusHandled: () => void
}

/**
 * The height of a row, as CSS gives it (`kata/column-picker.ts`). The spacers
 * count the rows outside the window at this pitch. Thus a server render paints
 * the scroll height and the place of each row that hydration gives.
 */
const ROW_PITCH = 'var(--column-picker-pitch)'

/** The text that a column shows in place of rows, or `null` when it has rows to show. */
function columnMessage<T>(
	config: ColumnPickerLevel<T>,
	{ awaitingParent, total, visible, query, intl }: ColumnMessageInput,
): ReactNode {
	if (awaitingParent) return config.prompt ?? intl.formatMessage(messages.prompt)

	if (visible > 0) return null

	if (query && total > 0) return config.noMatches?.(query) ?? intl.formatMessage(messages.noMatches)

	return config.empty ?? intl.formatMessage(messages.empty)
}

type ColumnMessageInput = {
	awaitingParent: boolean
	total: number
	visible: number
	query: string
	intl: IntlShape
}

/** The text beside the heading: the level's `count`, else the number of rows, of the rows that the search finds too while it is set. */
function columnCount<T>(
	config: ColumnPickerLevel<T>,
	info: ColumnPickerCountInfo<T>,
	intl: IntlShape,
): ReactNode {
	if (config.count) return config.count(info)

	const { visible, total, query } = info

	return query
		? intl.formatMessage(messages.filteredCount, { visible, total })
		: intl.formatMessage(messages.count, { total })
}

/**
 * One column of a {@link ColumnPicker}: header (heading, count, search, Select
 * all / Deselect all), the level's slot, and the checkable rows, with
 * skeleton, empty, no-match and prompt states. Past 100 rows, the column
 * renders only the rows in its window.
 *
 * Owns its search text and a roving Tab stop (one tabbable row; arrows, Home,
 * End, PageUp/PageDown move it). The picker keys a column by its parent, so
 * both reset when a different parent is opened.
 *
 * @internal
 */
export function ColumnPickerColumn<T>({
	level,
	config,
	parent,
	items,
	awaitingParent,
	viewedKey,
	id,
	nextListId,
	shared,
	onView,
	onClose,
	trail,
	onFocusPrevious,
	wantsFocus,
	onFocusHandled,
}: ColumnPickerColumnProps<T>) {
	const intl = useIntl()

	const { getKey, getLabel, getState, isDisabled, meta, onToggle, onToggleMany } = shared

	const { hasChildren, matches, rowHeight } = shared

	const [query, setQuery] = useState('')

	const [activeKey, setActiveKey] = useState<string | null>(null)

	const listRef = useRef<HTMLDivElement>(null)

	const headerRef = useRef<HTMLDivElement>(null)

	// A column with no search box has no query, also when `search` turns off after the user typed one.
	const trimmed = shared.search ? query.trim() : ''

	// An input method reports each step of a composition as a change of the query. A step can hide the open row that
	// the committed text finds again, so the check waits for the commit.
	const composing = useRef(false)

	// A search that hides the open row closes it, so the next columns do not list the children of a hidden row. The
	// checks stay as they are.
	const closeIfHidden = (next: string) => {
		const nextTrimmed = next.trim()

		if (viewedKey === undefined || !nextTrimmed) return

		const open = items?.find((node) => getKey(node) === viewedKey)

		if (open !== undefined && !matches(open, nextTrimmed)) onClose(level)
	}

	const search = (next: string) => {
		setQuery(next)

		if (!composing.current) closeIfHidden(next)
	}

	const startComposition = () => {
		composing.current = true
	}

	const endComposition = (event: CompositionEvent<HTMLInputElement>) => {
		composing.current = false

		closeIfHidden(event.currentTarget.value)
	}

	const visible = useMemo(
		() => (items && trimmed ? items.filter((node) => matches(node, trimmed)) : (items ?? [])),
		[items, trimmed, matches],
	)

	const loading = items === undefined && !awaitingParent

	const virtualize = visible.length > WINDOW_ABOVE

	const getScrollElement = useCallback(() => listRef.current, [])

	const indexOfKey = (key: string | null | undefined) =>
		key == null ? -1 : visible.findIndex((node) => getKey(node) === key)

	// The Tab stop: the last row focused, else the opened row, else the first.
	const activeIndex =
		[indexOfKey(activeKey), indexOfKey(viewedKey), visible.length > 0 ? 0 : -1].find(
			(index) => index >= 0,
		) ?? -1

	// The window keeps the active row out of view too, so the Tab stop and the focus never unmount.
	const keep = useMemo(() => (activeIndex >= 0 ? [activeIndex] : []), [activeIndex])

	const { virtualItems, topSpacer, bottomSpacer, scrollToIndex } = useVirtualWindow({
		count: virtualize ? visible.length : 0,
		getScrollElement,
		estimateSize: rowHeight,
		overscan: OVERSCAN,
		pitch: ROW_PITCH,
		keep,
	})

	useColumnPickerInitialScroll({
		listRef,
		loaded: items !== undefined,
		openedIndex: indexOfKey(viewedKey),
		rowHeight,
	})

	const focusIndex = useColumnPickerFocus({
		listRef,
		headerRef,
		activeIndex,
		loading,
		virtualize,
		scrollToIndex,
		wantsFocus,
		onFocusHandled,
	})

	const moveTo = (index: number) => {
		const node = visible[index]

		if (node === undefined) return

		setActiveKey(getKey(node))

		focusIndex(index)
	}

	const findRow = (target: EventTarget): { index: number; node: T } | null => {
		const row = target instanceof Element ? target.closest<HTMLElement>(ROW_SELECTOR) : null

		const index = Number(row?.dataset.index)

		const node = row ? visible[index] : undefined

		return node === undefined ? null : { index, node }
	}

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const hit = findRow(event.target)

		if (!hit) return

		const page = Math.max(1, Math.floor((listRef.current?.clientHeight ?? 0) / rowHeight) - 1)

		// The next column sits after this one in the reading order, so the arrows mirror in a right-to-left layout.
		const key = logicalArrowKey(event.key, event.currentTarget)

		const next = nextRowIndex(key, hit.index, visible.length - 1, page)

		if (next !== null) {
			event.preventDefault()

			moveTo(next)
		} else if ((key === 'Enter' || key === 'ArrowRight') && hasChildren(hit.node, level)) {
			event.preventDefault()

			onView(hit.node, level, true)
		} else if (key === 'ArrowLeft' && onFocusPrevious) {
			event.preventDefault()

			onFocusPrevious()
		}
	}

	// A press anywhere on a row but the cell of its checkbox opens the row (a leaf's label
	// toggles its checkbox natively instead) and moves the column's focus to
	// it, so the arrow keys carry on from where the pointer left off.
	const handleClick = (event: MouseEvent<HTMLDivElement>) => {
		if (event.target instanceof Element && event.target.closest(CHECK_SELECTOR)) return

		const hit = findRow(event.target)

		if (!hit) return

		moveTo(hit.index)

		if (!hasChildren(hit.node, level)) return

		// While the next column is on screen, a press on the open row closes it. Else the press shows that column.
		if (nextListId !== undefined && getKey(hit.node) === viewedKey) onClose(level)
		else onView(hit.node, level, false)
	}

	const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
		const hit = findRow(event.target)

		if (hit) setActiveKey(getKey(hit.node))
	}

	// Select all / Deselect all act on these, so they are disabled when there are none.
	const enabled = useMemo(
		() => (isDisabled ? visible.filter((node) => !isDisabled(node, level)) : visible),
		[visible, isDisabled, level],
	)

	// Select all has nothing to do when each of these rows is checked, and Deselect all when each one is unchecked.
	const { anyChecked, anyUnchecked } = useMemo(() => {
		if (!shared.selectAll) return { anyChecked: false, anyUnchecked: false }

		const states = enabled.map((node) => getState(node, level))

		return {
			anyChecked: states.some((state) => state !== 'unchecked'),
			anyUnchecked: states.some((state) => state !== 'checked'),
		}
	}, [shared.selectAll, enabled, getState, level])

	const toggleVisible = (checked: boolean) => onToggleMany(enabled, checked, level)

	const total = items?.length ?? 0

	const countInfo = { parent, total, visible: visible.length, query: trimmed }

	const count = awaitingParent || loading ? null : columnCount(config, countInfo, intl)

	const headingId = `${id}-heading`

	const listId = `${id}-list`

	const renderRow = (node: T, index: number) => {
		const key = getKey(node)

		return (
			<ColumnPickerRow
				key={key}
				id={`${id}-row-${index}`}
				index={index}
				label={getLabel(node)}
				meta={meta?.(node, level)}
				state={getState(node, level)}
				disabled={isDisabled?.(node, level) ?? false}
				// The mark shows which row fills the next column, so it shows only while that column is on screen. In
				// the narrow layout, a column that shows again keeps its open row without a mark.
				current={nextListId !== undefined && key === viewedKey}
				openable={hasChildren(node, level)}
				tabbable={index === activeIndex}
				controls={nextListId}
				onCheckedChange={(checked) => onToggle(node, checked, level)}
			/>
		)
	}

	// A kept row out of the window sits apart from it, with a spacer for the rows
	// between. The spacer counts them at the pitch, as the other spacers do.
	const rows = virtualize
		? virtualItems.map(({ index }, position) => {
				const node = visible[index]

				if (node === undefined) return null

				const before = virtualItems[position - 1]

				const gap = before ? pitchLength(index - before.index - 1, ROW_PITCH) : 0

				// One element type at each key, so a row that gains a spacer does not
				// mount again and keeps the focus.
				return (
					<Fragment key={getKey(node)}>
						{gap !== 0 && <div data-slot="column-picker-spacer" style={{ height: gap }} />}
						{renderRow(node, index)}
					</Fragment>
				)
			})
		: visible.map(renderRow)

	return (
		<div data-slot="column-picker-column" data-level={level} className={cn(k.column.base)}>
			<ColumnPickerHeader
				headingId={headingId}
				titleLevel={shared.titleLevel}
				title={columnTitle(config, parent, getLabel)}
				count={count}
				trail={trail}
				query={query}
				onQueryChange={search}
				onCompositionStart={startComposition}
				onCompositionEnd={endComposition}
				ref={headerRef}
				searchLabel={intl.formatMessage(messages.search, { label: config.label })}
				searchPlaceholder={
					config.searchPlaceholder ?? intl.formatMessage(messages.searchPlaceholder)
				}
				listId={listId}
				search={shared.search}
				searchDisabled={awaitingParent || loading}
				selectAll={shared.selectAll}
				selectAllDisabled={awaitingParent || loading || !anyUnchecked}
				deselectAllDisabled={awaitingParent || loading || !anyChecked}
				onSelectAll={() => toggleVisible(true)}
				onDeselectAll={() => toggleVisible(false)}
			/>
			{!awaitingParent && config.slot && (
				<div data-slot="column-picker-slot" className={cn(k.column.slot)}>
					{config.slot(parent)}
				</div>
			)}
			<ColumnPickerList
				ref={listRef}
				id={listId}
				headingId={headingId}
				loading={loading}
				message={columnMessage(config, {
					awaitingParent,
					total,
					visible: visible.length,
					query: trimmed,
					intl,
				})}
				animate={shared.animate}
				topSpacer={topSpacer}
				bottomSpacer={bottomSpacer}
				onKeyDown={handleKeyDown}
				onClick={handleClick}
				onFocus={handleFocus}
			>
				{rows}
			</ColumnPickerList>
		</div>
	)
}
