'use client'

import type { KeyboardEvent, Ref, RefObject } from 'react'
import { useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { fromCalendarDate, toCalendarDate } from '../../core/iso-day'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useHydrated } from '../../hooks/use-hydrated'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useToday } from '../../hooks/use-today'
import { useDensityScale } from '../../primitives/density/use-density-scale'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useLocale } from '../../providers/locale/context'
import type { ButtonVariants } from '../../recipes/kata/button'
import { k, scale } from '../../recipes/kata/calendar'
import { Box } from '../../structure/box'
import { resolveLocale } from '../../utilities/resolve-locale'
import type { ButtonProps } from '../button'
import { useControlProps } from '../control/use-control-props'
import type { CalendarHandle, CalendarProps } from './calendar'
import { CalendarGrid } from './calendar-grid'
import { CalendarHeader } from './calendar-header'
import {
	formatMonthName,
	getCalendarDays,
	getDayState,
	getFirstDayColumn,
	getMonthLabels,
	getWeekdayLabels,
	isDayInRange,
	sameDay,
	stepDay,
} from './calendar-utilities'
import { useCalendarField } from './use-calendar-field'
import { dayTabStop, useCalendarFocus } from './use-calendar-focus'
import { useCalendarMonth } from './use-calendar-month'

/** The day cells of a calendar that shows no month yet. @internal */
const NO_DAYS: Date[] = []

/** Identifies the currently active (roving-focus) cell across the calendar's header, grid, or footer zones. @internal */
export type CalendarActive =
	| { zone: 'header'; index: 0 | 1 | 2 }
	| { zone: 'grid'; date: Date }
	| { zone: 'footer'; index: number }

/**
 * The handle of {@link CalendarInternal}: the handle of {@link Calendar}, the
 * entry day of the day grid, and the footer key handler. DatePicker reads it
 * when it steers the calendar.
 *
 * @internal
 */
export type CalendarInternalHandle = CalendarHandle & {
	/**
	 * Runs the footer key handler of the calendar: the arrow keys, Home, and End
	 * move focus between the footer buttons, and ArrowUp moves it into the day
	 * grid. It does nothing while
	 * the parent steers the calendar (`active` is set), because the parent then
	 * owns the footer keys.
	 */
	footerKeyDown: (event: KeyboardEvent) => void
	/**
	 * The day where the focus enters the days of the shown months, as local
	 * midnight. It is `entryDate` while a shown month holds that day and it is
	 * between `min` and `max`. Else it is the day that holds the Tab stop of the grid: the selected
	 * day when it is between `min` and `max`, else today when it is between them
	 * and in the shown months, else the first day between them. A day that
	 * `isDayDisabled` disables can hold the stop, because it keeps the focus. When `getDayProps` selects more than one day,
	 * as {@link CalendarRange} does, the selected day is the earliest of them in
	 * the shown months. A parent that moves its own highlight into the grid reads it,
	 * because the month buttons, the month picker, and the Page keys can move
	 * the shown months away from the value.
	 *
	 * @returns The day, or `null` when the shown months hold no day between `min` and `max`, or when the calendar is disabled.
	 */
	getEntryDate: () => Date | null
}

/** Per-day state passed to a {@link CalendarInternalProps.getDayProps} callback so it can style or decorate individual cells. @internal */
export type CalendarDayContextValue = {
	date: Date
	/** The day cannot be picked: it is outside `min` and `max`, `isDayDisabled` disables it, or the calendar is disabled. */
	disabled: boolean
	today: boolean
	selected: boolean
	active: boolean
}

/** Per-day overrides returned from {@link CalendarInternalProps.getDayProps}: selection, button variant/color, hover and focus handlers, and classes. @internal */
export type CalendarDayProps = {
	selected?: boolean
	variant?: ButtonProps['variant']
	color?: ButtonVariants['color']
	className?: string
	onMouseEnter?: () => void
	onMouseLeave?: () => void
	/** Fires when the day button gets DOM focus, as when an arrow key moves to it. */
	onFocus?: () => void
}

/**
 * Props for {@link CalendarInternal}: the props of {@link Calendar}, and the
 * props that steer the calendar or paint its days. DatePicker and
 * {@link CalendarRange} set them.
 *
 * @internal
 */
export type CalendarInternalProps = Omit<CalendarProps, 'ref'> & {
	/**
	 * The cell that a parent, such as DatePicker, highlights. A parent that sets
	 * it steers the calendar and owns the keys of the header, the grid, and the
	 * footer. The calendar then moves no focus for these keys and calls no
	 * `preventDefault`. The parent also owns the month steps and the Page keys,
	 * and passes `null` while no cell is active. Leave it unset, and the calendar
	 * moves the focus itself, and the day grid steps the month.
	 */
	active?: CalendarActive | null
	/** Per-cell decorator invoked for every day; returns selection, button variant/color, hover handlers, and classes. @see {@link CalendarDayProps} */
	getDayProps?: (context: CalendarDayContextValue) => CalendarDayProps
	/**
	 * Element that holds the footer controls of the calendar, in a zone that the
	 * parent owns. The day grid reaches the footer by Tab, not by an arrow. When
	 * a parent steers `active`, the parent owns the arrow keys of the footer too.
	 */
	footerRef?: RefObject<HTMLElement | null>
	/**
	 * Id for the day `role="listbox"`, so a parent that keeps DOM focus on its
	 * own input (e.g. DatePicker `input` mode) can point that input's
	 * `aria-controls` at the grid the roving cursor moves through.
	 *
	 * With an id, each day cell has the id `<listboxId>-<YYYY-MM-DD>`, from the
	 * local day of the cell. A calendar with a `name` and no `listboxId` takes
	 * the id of the Field, or a generated id. A calendar with neither has no
	 * listbox id and no day ids. The id of a day does not move to another cell. The
	 * parent sets the `aria-activedescendant` of its input to the id of the day
	 * that `active` highlights. That is the active-descendant pattern.
	 */
	listboxId?: string
	/** How many months show, side by side. @defaultValue 1 */
	months?: 1 | 2
	/**
	 * The day that `getEntryDate` gives while a shown month holds it and it is
	 * between `min` and `max`. Without it, the entry day is the day that holds
	 * the Tab stop of the grid.
	 */
	entryDate?: Date | null
	/**
	 * Marks the day listbox `aria-multiselectable`. Set it when `getDayProps`
	 * selects more than one day, as {@link CalendarRange} does for its two
	 * endpoints.
	 * @defaultValue false
	 */
	multiselectable?: boolean
	/** The imperative handle, with the entry day and the footer keys (`CalendarInternalHandle`). */
	ref?: Ref<CalendarInternalHandle>
}

/**
 * The calendar of {@link Calendar}, with the props by which a parent in `ui`
 * steers it or paints its days ({@link CalendarInternalProps}).
 *
 * When a parent steers `active`, the parent owns the keys of the header, the
 * grid, and the footer, and the calendar moves no focus for them. Tab still
 * reaches each header button and the one Tab stop of the grid. A calendar that
 * is `multiselectable` gives no mark, and a day that `getDayProps` gives a
 * `variant`, a `color`, or a `className` keeps its own look.
 *
 * @internal
 */
export function CalendarInternal({
	name,
	value: valueProp,
	defaultValue,
	onValueChange,
	onDayClick,
	disabled,
	readOnly,
	min,
	max,
	isDayDisabled,
	active,
	month: monthProp,
	defaultMonth,
	onMonthChange,
	getDayProps,
	footerRef,
	listboxId,
	months = 1,
	entryDate,
	multiselectable,
	animate = true,
	ref,
	locale,
	size,
	className,
	...props
}: CalendarInternalProps) {
	const density = useDensityScale(scale, size)

	const ambient = useLocale()

	const localeTag = resolveLocale(locale ?? ambient.locale)

	// Binds the selected date to an enclosing Form field by `name` (value-typed
	// cascade); falls back to controlled/uncontrolled state. A DatePicker binds
	// its own field and gives its calendar no `name`.
	const {
		value,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<Date>(name, {
		value: valueProp,
		defaultValue,
		onValueChange,
	})

	// An explicit prop wins over the Control. A disabled Fieldset disables the
	// calendar, and a locked scope, such as a Form that submits, makes it
	// read-only.
	const control = useControlProps({ disabled, readOnly, invalid: boundInvalid })

	// The identity of the field follows the field that the calendar binds.
	const field = useCalendarField(name, listboxId, control)

	const resolvedDisabled = control.disabled === true

	const resolvedReadOnly = control.readOnly === true

	// The day is null until hydration, and it moves at each local midnight.
	const today = useToday()

	const activeGridDate = active?.zone === 'grid' ? active.date : null

	// The view seeds from the resolved `value`. The binding cascade of
	// `useFormValue` gives `defaultValue` to an uncontrolled, unbound calendar
	// only, so a controlled or a bound calendar with no value takes the month of
	// the clock, and that month waits for hydration.
	const { viewDate, year, month, shown, prevMonth, nextMonth, navigateTo } = useCalendarMonth({
		value,
		activeGridDate,
		month: monthProp,
		defaultMonth,
		onMonthChange,
		months,
	})

	// The last month that the calendar can show has no month after it, so it shows
	// alone.
	const second = useMemo(() => {
		const next = months === 2 ? stepDay(toCalendarDate(viewDate), { months: 1 }) : null

		return next && fromCalendarDate(next)
	}, [months, viewDate])

	const firstDays = useMemo(() => getCalendarDays(year, month), [year, month])

	const secondDays = useMemo(
		() => (second ? getCalendarDays(second.getFullYear(), second.getMonth()) : NO_DAYS),
		[second],
	)

	// The days of the two months are consecutive, so the roving steps cross from
	// one month to the other as in one grid.
	const days = useMemo(() => [...firstDays, ...secondDays], [firstDays, secondDays])

	const [pickerOpen, setPickerOpen] = useState(false)

	// The trigger of a disabled picker is disabled, so the picker does not stay open.
	const pickerShown = pickerOpen && !resolvedDisabled

	const openPicker = useCallback(() => {
		setPickerOpen(true)
	}, [])

	// A disabled calendar treats each day as a day outside `min` and `max`: the
	// day is natively disabled, it holds no Tab stop, and `getDayProps` reads it
	// as disabled.
	const isDisabled = useCallback(
		(date: Date) => resolvedDisabled || !isDayInRange(date, min, max),
		[resolvedDisabled, min, max],
	)

	const headerRef = useRef<HTMLDivElement>(null)
	const gridRef = useRef<HTMLDivElement>(null)

	// A calendar that no parent steers carries the date model of its day grid. A
	// parent that steers `active` owns the keys of the header, the grid, and the
	// footer, the month steps, and the Page keys.
	const steered = active !== undefined

	const dayGrid = useMemo(
		() => (steered ? undefined : { days, min, max, navigateTo }),
		[steered, days, min, max, navigateTo],
	)

	const { handleHeaderKeyDown, handleGridKeyDown, handleFooterKeyDown } = useCalendarFocus({
		headerRef,
		gridRef,
		footerRef,
		steered,
		dayGrid,
	})

	// A day is selected as the grid marks it, so the Tab stop of the grid that
	// `getEntryDate` gives is a day that the grid paints selected.
	const isSelected = useCallback(
		(date: Date) =>
			getDayState(date, { today, value, activeGridDate, isDisabled, isDayDisabled, getDayProps })
				.selected,
		[value, getDayProps, isDisabled, isDayDisabled, today, activeGridDate],
	)

	useImperativeHandle(
		ref,
		() => ({
			prevMonth,
			nextMonth,
			openPicker,
			footerKeyDown: handleFooterKeyDown,
			// A month that waits for hydration draws no day, so it holds no entry.
			getEntryDate: () => {
				if (!shown) return null

				const entry = entryDate && days.find((date) => sameDay(date, entryDate))

				if (entry && !isDisabled(entry)) return entry

				return dayTabStop(days, today, isDisabled, isSelected)
			},
		}),
		[
			prevMonth,
			nextMonth,
			openPicker,
			handleFooterKeyDown,
			shown,
			entryDate,
			days,
			today,
			isDisabled,
			isSelected,
		],
	)

	// A stable event, so `handleSelect` keeps its identity for the memo of each
	// day cell, though a parent passes an inline handler.
	const pressDay = useStableEvent((date: Date) => onDayClick?.(date))

	const handleSelect = useCallback(
		(date: Date) => {
			// A locked calendar writes nothing and reports no press.
			if (resolvedDisabled || resolvedReadOnly) return

			// The selected day stays as it is: a new date of the same day is no change.
			setValue((current) => (current != null && sameDay(current, date) ? current : date))

			pressDay(date)

			// Selecting a day is the field's interaction point: mark it touched
			// (no-op outside a Form) so validateOn="touched" rules can fire.
			setTouched()
		},
		[resolvedDisabled, resolvedReadOnly, setValue, pressDay, setTouched],
	)

	// A label of `Intl` shows from the first paint when the server knows the
	// locale. Else it waits for hydration (see `Calendar`).
	const hydrated = useHydrated()

	const pending = !hydrated && (locale ?? ambient.locale) === undefined

	const weekdays = useMemo(() => getWeekdayLabels(localeTag), [localeTag])

	const monthLabels = useMemo(() => getMonthLabels(localeTag), [localeTag])

	const firstDayColumn = useMemo(
		() => getFirstDayColumn(year, month, localeTag),
		[year, month, localeTag],
	)

	const monthLabel = useMemo(() => formatMonthName(viewDate, localeTag), [viewDate, localeTag])

	// Month navigation (header chevrons, picker, arrowing across a boundary)
	// re-renders the grid silently; this announces the new view to screen
	// readers (WCAG 4.1.3). The hook skips the initial value.
	useA11yAnnouncements(monthLabel)

	// A clock-seeded calendar draws no month on the server or in the hydration
	// render, so the two agree. The announcement above reads the month in state,
	// which stays the same when the markup shows it.
	const shownLabel = shown ? monthLabel : ''

	// The engine of the browser can write another name than the server, and
	// hydration does not correct an attribute. So the day listbox and each day
	// take their names after hydration.
	const gridLabel = hydrated ? shownLabel : ''

	const shownDays = shown ? firstDays : NO_DAYS

	const headerActiveIndex = active?.zone === 'header' ? active.index : null

	const grid = {
		weekdays,
		today,
		value,
		activeGridDate,
		isDisabled,
		isDayDisabled,
		getDayProps,
		onSelect: handleSelect,
		pending,
		named: hydrated,
		localeTag,
		labelledBy: field.labelledBy,
		describedBy: field.describedBy,
		multiselectable,
		animate,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		validation: field.validation,
	}

	return (
		<Box
			{...props}
			role="group"
			data-slot="calendar"
			data-disabled={dataAttr(resolvedDisabled)}
			data-readonly={dataAttr(resolvedReadOnly)}
			density={density}
			className={cn(k().base, second && k().pair.root, className)}
		>
			<CalendarHeader
				headerRef={headerRef}
				onHeaderKeyDown={handleHeaderKeyDown}
				activeIndex={headerActiveIndex}
				year={year}
				month={month}
				today={today}
				monthLabel={shownLabel}
				secondMonth={second}
				pending={pending}
				monthLabels={monthLabels}
				localeTag={localeTag}
				disabled={resolvedDisabled}
				pickerOpen={pickerShown}
				onPickerOpenChange={setPickerOpen}
				onPickerNavigate={navigateTo}
				onPrevMonth={prevMonth}
				onNextMonth={nextMonth}
			/>

			{second ? (
				// One roving zone over the two listboxes.
				<Box
					data-slot="calendar-months"
					ref={gridRef}
					onKeyDown={handleGridKeyDown}
					className={k().pair.months}
				>
					<div className={k().pair.month}>
						<CalendarGrid
							{...grid}
							days={shownDays}
							firstDayColumn={firstDayColumn}
							monthLabel={gridLabel}
							listboxId={field.listboxId}
						/>
					</div>
					<div className={k().pair.month}>
						<CalendarGrid
							{...grid}
							days={shown ? secondDays : NO_DAYS}
							firstDayColumn={getFirstDayColumn(second.getFullYear(), second.getMonth(), localeTag)}
							monthLabel={hydrated ? formatMonthName(second, localeTag) : ''}
							dayIdPrefix={field.listboxId}
						/>
					</div>
				</Box>
			) : (
				<CalendarGrid
					{...grid}
					gridRef={gridRef}
					onGridKeyDown={handleGridKeyDown}
					days={shownDays}
					firstDayColumn={firstDayColumn}
					monthLabel={gridLabel}
					listboxId={field.listboxId}
				/>
			)}
		</Box>
	)
}
