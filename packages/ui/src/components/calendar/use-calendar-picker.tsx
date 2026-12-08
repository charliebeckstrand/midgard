'use client'

import { useComposedRefs } from 'motion/react'
import type { KeyboardEvent, Ref, RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { resolveFormat } from '../../utilities/format'
import { calendarMessages } from './calendar-messages'
import type { CalendarPickerGridProps } from './calendar-picker-grid'
import { calendarPickerReducer, initialCalendarPickerState } from './calendar-picker-reducer'
import { MAX_YEAR, MIN_YEAR, isYearInRange } from './calendar-utilities'
import { useCalendarFocus } from './use-calendar-focus'

/** The selected cell of the picker grid: its Tab stop, and the cell that an open focuses. @internal */
const SELECTED_CELL = '[data-selected]'

/** Options for {@link useCalendarPicker}: the calendar's current `year`/`month`, `today` for the current-marker, locale `monthLabels`, the `onNavigate` commit callback, and the open state. @internal */
type CalendarPickerOptions = {
	year: number
	month: number
	today: Date | null
	monthLabels: string[]
	/** The resolved BCP 47 tag of the calendar. The years use the digits of this locale, as `monthLabels` do. */
	localeTag: string
	onNavigate: (year: number, month: number) => void
	/** The calendar owns the open state, so its `openPicker` handle can open the picker. */
	open: boolean
	onOpenChange: (open: boolean) => void
}

/** Per-view render config for {@link CalendarPickerGrid}: toolbar labels/handlers, center label, the cell list, and whether cells render full-width. @internal */
type CalendarPickerViewConfig = Required<
	Pick<
		CalendarPickerGridProps,
		| 'gridLabel'
		| 'prevLabel'
		| 'nextLabel'
		| 'centerLabel'
		| 'onPrev'
		| 'onNext'
		| 'onCenter'
		| 'cells'
		| 'cellBlock'
	>
>

/** Return shape of {@link useCalendarPicker}. It holds the header/grid refs, their roving-focus keydown handlers, and the active view's render config. @internal */
type CalendarPickerResult = {
	headerRef: RefObject<HTMLDivElement | null>
	gridRef: Ref<HTMLDivElement>
	handleHeaderKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	handleGridKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	viewConfig: CalendarPickerViewConfig
}

/**
 * Drives the month/year picker behind {@link CalendarPicker}: owns the
 * month/decade view reducer and the sealed roving-focus wiring. It derives the
 * cell list and toolbar config of the view on screen.
 *
 * @returns A {@link CalendarPickerResult}: the `headerRef`/`gridRef`
 * zone refs, their `handleHeaderKeyDown`/`handleGridKeyDown` handlers, and the
 * active-view `viewConfig`.
 * @remarks Each open reseeds the view to the current year during render, so the
 * first open frame shows the fresh view. The grid attach focuses the grid
 * (selected cell first), and so does the commit of a new view. The grid is one Tab stop, on the selected cell. The focus
 * model is sealed (`stopPropagation`), so arrows don't leak to the calendar
 * underneath.
 */
export function useCalendarPicker({
	year,
	month,
	today,
	monthLabels,
	localeTag,
	onNavigate,
	open,
	onOpenChange,
}: CalendarPickerOptions): CalendarPickerResult {
	const intl = useIntl()

	const [state, dispatch] = useReducer(calendarPickerReducer, year, initialCalendarPickerState)

	// Each open transition reseeds the view on the calendar's year, during render.
	// The trigger and the `openPicker` handle both pass here, so the first frame
	// of each open shows a fresh view.
	const [wasOpen, setWasOpen] = useState(open)

	// The popover mounts the grid in its portal one commit after `open` turns on.
	// The grid ref callback sets `gridMounted` on each open, and each close clears
	// it, so the roving hook puts the Tab stop on the grid after the grid mounts.
	const [gridMounted, setGridMounted] = useState(false)

	if (open !== wasOpen) {
		setWasOpen(open)

		if (open) dispatch({ type: 'open', year })
		else setGridMounted(false)
	}

	const { view, pickerYear, decadeYear } = state

	// A year has no grouping separator: 2025, not "2,025". It uses the digits of
	// the locale, as the month labels and the day numbers do.
	const formatYear = useMemo(
		() =>
			resolveFormat(
				{ type: 'integer' },
				{ locale: localeTag, numberFormat: { useGrouping: false } },
			),
		[localeTag],
	)

	const headerRef = useRef<HTMLDivElement>(null)
	const gridRef = useRef<HTMLDivElement>(null)

	const { handleHeaderKeyDown, handleGridKeyDown } = useCalendarFocus({
		headerRef,
		gridRef,
		cols: 3,
		activeSelector: SELECTED_CELL,
		gridMounted,
		stopPropagation: true,
	})

	// Focuses the selected cell, else the first enabled cell. The focus scrolls
	// nothing: the popover mounts the grid at the origin of its wrapper, and
	// Floating UI places it a microtask later.
	const focusGrid = useCallback(() => {
		const grid = gridRef.current

		if (!grid) return

		const selected = grid.querySelector<HTMLElement>(SELECTED_CELL)

		focusFromInput(selected ?? grid.querySelector<HTMLElement>('button:not(:disabled)'), {
			preventScroll: true,
		})
	}, [])

	// The callback lists `open`, so React attaches the grid again on each open
	// and each close. A reopen during the exit animation keeps the same grid
	// node, and the open attach still focuses it and restores its Tab stop.
	// React attaches the grid after its cells, so the attach can focus a cell.
	// The callback returns no cleanup, so React calls the old callback with
	// `null` on each detach. A detach does nothing: the close clears
	// `gridMounted`, and a detach that set it again would seat no Tab stop on
	// the next grid.
	const attachGrid = useCallback(
		(node: HTMLDivElement | null) => {
			if (!open || !node) return

			setGridMounted(true)

			focusGrid()
		},
		[open, focusGrid],
	)

	// A change of view replaces the cells. A handler that changes the view sets
	// this flag, and the commit of the new cells focuses the grid.
	const focusAfterCommit = useRef(false)

	useLayoutEffect(() => {
		if (!focusAfterCommit.current) return

		focusAfterCommit.current = false

		focusGrid()
	})

	const composedGridRef = useComposedRefs(gridRef, attachGrid)

	let viewConfig: CalendarPickerViewConfig

	// The year or the decade that the view shows, as its center button writes it.
	let centerLabel: string

	if (view === 'months') {
		centerLabel = formatYear(pickerYear)

		viewConfig = {
			gridLabel: intl.formatMessage(calendarMessages.selectMonth, { year: centerLabel }),
			prevLabel: intl.formatMessage(calendarMessages.previousYear),
			nextLabel: intl.formatMessage(calendarMessages.nextYear),
			centerLabel,
			onPrev: () => dispatch({ type: 'stepYear', delta: -1 }),
			onNext: () => dispatch({ type: 'stepYear', delta: 1 }),
			onCenter: () => {
				dispatch({ type: 'showYears' })

				focusAfterCommit.current = true
			},
			cells: monthLabels.map((label, index) => ({
				key: label,
				label,
				selected: index === month && pickerYear === year,
				current: today != null && index === today.getMonth() && pickerYear === today.getFullYear(),
				onSelect: () => {
					onNavigate(pickerYear, index)

					onOpenChange(false)
				},
			})),
			cellBlock: true,
		}
	} else {
		const decadeStart = Math.floor(decadeYear / 10) * 10

		// The label names only the years that the calendar can show.
		centerLabel = [Math.max(decadeStart, MIN_YEAR), Math.min(decadeStart + 9, MAX_YEAR)]
			.map(formatYear)
			.join('–')

		viewConfig = {
			gridLabel: intl.formatMessage(calendarMessages.selectYear, { decade: centerLabel }),
			prevLabel: intl.formatMessage(calendarMessages.previousDecade),
			nextLabel: intl.formatMessage(calendarMessages.nextDecade),
			centerLabel,
			onPrev: () => dispatch({ type: 'stepDecade', delta: -10 }),
			onNext: () => dispatch({ type: 'stepDecade', delta: 10 }),
			onCenter: () => {
				dispatch({ type: 'showMonths' })

				focusAfterCommit.current = true
			},
			// The decade and one year on each side. A year outside 1 to 9999 stays in
			// the grid as a disabled cell. The grid then keeps its three columns and
			// four rows, and the arrow keys skip the cell.
			cells: Array.from({ length: 12 }, (_, index) => {
				const cellYear = decadeStart - 1 + index

				return {
					key: cellYear,
					label: formatYear(cellYear),
					selected: cellYear === pickerYear,
					current: today != null && cellYear === today.getFullYear(),
					disabled: !isYearInRange(cellYear),
					onSelect: () => {
						dispatch({ type: 'selectYear', year: cellYear })

						focusAfterCommit.current = true
					},
				}
			}),
			cellBlock: false,
		}
	}

	// A year step or a decade step changes only the text of the center button,
	// and the focus stays on the step button. The new year or decade is thus
	// announced (WCAG 4.1.3), as the calendar announces a new month. A change of
	// view announces its span too. Each grid also names its year or decade.
	useA11yAnnouncements(open ? centerLabel : null)

	return {
		headerRef,
		gridRef: composedGridRef,
		handleHeaderKeyDown,
		handleGridKeyDown,
		viewConfig,
	}
}
