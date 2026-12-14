'use client'

import type { ComponentProps, KeyboardEvent, Ref, RefObject } from 'react'
import { useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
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
} from './calendar-utilities'
import { useCalendarField } from './use-calendar-field'
import { dayTabStop, useCalendarFocus } from './use-calendar-focus'
import { useCalendarMonth } from './use-calendar-month'

/** The day cells of a calendar that shows no month yet. @internal */
const NO_DAYS: Date[] = []

/** Identifies the currently active (roving-focus) cell across the calendar's header, grid, or footer zones. */
export type CalendarActive =
	| { zone: 'header'; index: 0 | 1 | 2 }
	| { zone: 'grid'; date: Date }
	| { zone: 'footer'; index: number }

/** Imperative handle exposed via {@link Calendar}'s `ref`: month navigation, the entry day of the day grid, picker, and footer key routing for parent-driven control. */
export type CalendarHandle = {
	prevMonth: () => void
	nextMonth: () => void
	openPicker: () => void
	/**
	 * Runs the footer key handler of the calendar: the arrow keys, Home, and End
	 * move focus between the footer buttons, and ArrowUp moves it into the day
	 * grid. It does nothing while
	 * the parent steers the calendar (`active` is set), because the parent then
	 * owns the footer keys.
	 */
	footerKeyDown: (event: KeyboardEvent) => void
	/**
	 * The day where the focus enters the day grid of the shown month, as local
	 * midnight. It is the day that holds the Tab stop of the grid: the selected
	 * day when it is between `min` and `max`, else today when it is between them
	 * and in the month, else the first day between them. A day that
	 * `isDayDisabled` disables can hold the stop, because it keeps the focus. When `getDayProps` selects more than one day,
	 * as {@link CalendarRange} does, the selected day is the earliest of them in
	 * the month. A parent that moves its own highlight into the grid reads it,
	 * because the month buttons, the month picker, and the Page keys can move
	 * the shown month away from the value.
	 *
	 * @returns The day, or `null` when the shown month holds no day between `min` and `max`, or when the calendar is disabled.
	 */
	getEntryDate: () => Date | null
}

/** Per-day state passed to a {@link CalendarProps.getDayProps} callback so it can style or decorate individual cells. */
export type CalendarDayContextValue = {
	date: Date
	/** The day cannot be picked: it is outside `min` and `max`, `isDayDisabled` disables it, or the calendar is disabled. */
	disabled: boolean
	today: boolean
	selected: boolean
	active: boolean
}

/** Per-day overrides returned from {@link CalendarProps.getDayProps}: selection, button variant/color, hover and focus handlers, and classes. */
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

/** Props for {@link Calendar}: value binding, the lock props, range bounds, the `isDayDisabled` day rule, locale/size, the `getDayProps` cell hook, the imperative `ref`, and the native `<div>` attributes of the root. */
export type CalendarProps = Omit<
	ComponentProps<'div'>,
	'ref' | 'defaultValue' | 'onChange' | 'children'
> & {
	/**
	 * Binds the selected date to an enclosing Form field. `Form.defaultValues`
	 * must seed `Date | null`. The day listbox is the control of the field: an
	 * error of the field marks it `aria-invalid`, a `FormErrorSummary` links to
	 * it, and a refused submit moves the focus to the Tab stop of its days. The
	 * listbox takes the id of the Field, and the Label, the description, and
	 * the error of the Field name and describe it, and the month label stays in
	 * the name. A calendar with no `name` takes no validation state and no
	 * identity of the Field.
	 */
	name?: string
	/**
	 * The selected date of a controlled calendar. `null` selects no day.
	 *
	 * @remarks The calendar reads the day of the date in the time zone of the
	 * side that renders it. The server markup shows the month of the date. On a
	 * page that renders on a server, build the date from local parts
	 * (`new Date(year, monthIndex, day)`), so the two sides read the same day.
	 * An ISO date such as `new Date('2025-07-01')` is midnight in UTC, which is
	 * the day before in a zone west of UTC.
	 */
	value?: Date | null
	/**
	 * The initially selected date of an uncontrolled calendar. It also seeds the
	 * month that the calendar shows first. A controlled or a bound calendar
	 * ignores it. With no value, such a calendar shows the month of the clock.
	 *
	 * @remarks As for `value`, build the date from local parts on a page that
	 * renders on a server.
	 */
	defaultValue?: Date
	/** Fires when the selected date changes. A press of the day that is already selected changes nothing, so it does not fire. */
	onValueChange?: (value: Date | null) => void
	/**
	 * Fires when the reader presses a day, by pointer or by keyboard, with that day.
	 * It fires also for the day that is already selected. It is an event, not a
	 * change report. Use it to act on a selection, as a parent that commits a range or
	 * closes a popover does.
	 */
	onDayClick?: (date: Date) => void
	/**
	 * Disables the calendar. No button of the header and no day takes a press,
	 * and Tab reaches none of them. The day listbox sets `aria-disabled`, and
	 * the root sets `data-disabled`. A disabled `Fieldset` has the same effect,
	 * whatever the prop says.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Shows the selected day and takes no pick. The reader can still move
	 * through the months and the days. A press of a day fires no
	 * `onValueChange` and no `onDayClick`. The day listbox sets
	 * `aria-readonly`, and the root sets `data-readonly`. A locked scope, such
	 * as a `Form` while a submit runs, makes the calendar read-only, whatever
	 * the prop says.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/** The first day that a reader can select. Earlier days are disabled. */
	min?: Date
	/** The last day that a reader can select. Later days are disabled. */
	max?: Date
	/**
	 * Disables single days between `min` and `max`. The calendar calls it for
	 * each day that it shows. A day for which it returns `true` cannot be
	 * picked: a press fires no `onValueChange` and no `onDayClick`.
	 *
	 * Such a day is `aria-disabled`, not natively disabled. It keeps the focus,
	 * so the arrows and the Page keys move across it, and a screen reader reads
	 * it as disabled. Thus a reader can move through a month that has few days
	 * to pick. A day outside `min` and `max` cannot take the focus. `getDayProps`
	 * gets `disabled: true` for the two kinds of day.
	 *
	 * Omitted, each day between `min` and `max` can be picked.
	 */
	isDayDisabled?: (date: Date) => boolean
	/**
	 * The cell that a parent, such as DatePicker, highlights. A parent that sets
	 * it steers the calendar and owns the keys of the header, the grid, and the
	 * footer. The calendar then moves no focus for these keys and calls no
	 * `preventDefault`. The parent also owns the month steps and the Page keys,
	 * and passes `null` while no cell is active. Leave it unset, and the calendar
	 * moves the focus itself, and the day grid steps the month.
	 */
	active?: CalendarActive | null
	/**
	 * The month that a controlled calendar shows: any day of that month. The
	 * calendar then shows this month and does not move it. The header buttons,
	 * the month picker, and the keys ask for the next month through
	 * `onMonthChange`, and the parent passes it back. A `value` in another month
	 * does not move the view.
	 *
	 * @remarks As for `value`, build the date from local parts on a page that
	 * renders on a server.
	 */
	month?: Date
	/**
	 * The month that an uncontrolled calendar shows first: any day of that
	 * month. It wins over the month of `value` or `defaultValue`. A controlled
	 * calendar ignores it.
	 */
	defaultMonth?: Date
	/**
	 * Fires when the month of the grid changes, with the first of that month.
	 *
	 * The calendar owns the rendered month outright, and `onValueChange` reports a
	 * selection rather than a view. A consumer that fetches per-month data therefore
	 * had to reverse-derive the month from `getDayProps` calls. The header arrows, the
	 * month and year pickers, keyboard roving across a month edge, and a `value`
	 * that lands elsewhere all report here. Mounting reports nothing. That
	 * includes the month that a calendar with no seed date shows after
	 * hydration. With `month`, it asks for the next month, and the calendar
	 * moves only when `month` moves. A refused step asks again on the next
	 * press.
	 */
	onMonthChange?: (month: Date) => void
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
	/**
	 * Marks the day listbox `aria-multiselectable`. Set it when `getDayProps`
	 * selects more than one day, as {@link CalendarRange} does for its two
	 * endpoints.
	 * @defaultValue false
	 */
	multiselectable?: boolean
	/**
	 * Whether the mark of the selected day moves: it travels to the next
	 * selected day. Set `false` to paint it at its day with no motion. Under
	 * reduced motion, it fades to the next item and does not travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
	/** The imperative handle: the month steps, the picker, and the footer keys (`CalendarHandle`). */
	ref?: Ref<CalendarHandle>
	/**
	 * BCP 47 locale tag driving the first day of the week and the weekday /
	 * month labels. The labels name Gregorian months and years, as the grid
	 * does, also for a locale that defaults to another calendar. Resolution
	 * order: explicit prop, then enclosing `LocaleProvider`, then the runtime
	 * default.
	 *
	 * The runtime default is the default of the side that renders. The server
	 * and the browser can have different defaults, and the server markup holds
	 * the weekday row. On a page that renders on a server, set `locale` or an
	 * enclosing `LocaleProvider`, so the two sides agree.
	 *
	 * @defaultValue enclosing `LocaleProvider` locale, else the runtime default.
	 */
	locale?: string
	/**
	 * The density step of the width, the padding, and the weekday labels: `sm`,
	 * `md`, or `lg`. Omit it to take the step of the nearest density scope, or
	 * its inner neighbor in an `xs` or `xl` scope. A step makes the calendar
	 * a density scope, so the navigation buttons and the day cells take the step
	 * too.
	 */
	size?: ScaleStep<typeof scale>
}

/**
 * A month grid that selects one date. Binds to an enclosing Form field by
 * `name` (value-typed cascade) or falls back to controlled/uncontrolled
 * `value`; `min`/`max` bound the selectable range, and `isDayDisabled` disables
 * single days in it. Resolves `disabled` and `readOnly` from an enclosing
 * `<Control>` or `<Field>`, a disabled `Fieldset`, and a locked `Form`, as
 * `useControlProps` does. An explicit prop wins over the Control. Resolves
 * `locale` against an enclosing Locale provider.
 * The header, grid, and day cells take the step of the nearest density scope,
 * and a set `size` makes the calendar that scope. The calendar has three steps:
 * `sm`, `md`, and `lg`. In an `xs` or `xl` scope, it renders at `sm` or `lg`.
 * On a coarse pointer, each day fills a square cell of 40, 44, or 48 px, so the
 * calendar is 280, 308, or 336 px wide. The `sm` cell is under the 44 px floor
 * of `TouchTarget`, so that the cell steps with the density. The hit areas of
 * the days tile the grid, and each month or year of the picker has a cell of at
 * least 44 px. When a parent steers `active`, the parent owns the keys of the
 * header, the grid, and the footer, and the calendar moves no focus for them.
 * Tab still reaches each header button and the one Tab stop of the grid. Month
 * changes are announced to screen readers (WCAG 4.1.3). Exposes navigation and
 * picker control to a parent via the {@link CalendarHandle} `ref` for embedded
 * use (e.g. DatePicker).
 *
 * The selected day holds a `Mark`, which travels to the next selected day. A
 * calendar that is `multiselectable` gives no mark, and a day that
 * `getDayProps` gives a `variant`, a `color`, or a `className` keeps its own
 * look.
 *
 * With no `active`, the day grid follows the WAI-ARIA APG date grid. An arrow
 * that leaves the month steps the month. That includes ArrowUp on the top row
 * and ArrowDown on the bottom row. PageUp and PageDown step a month, and Shift
 * with a Page key steps a year. Home and End go to the first and the last
 * day of the shown month between `min` and `max`. ArrowDown from the header
 * enters the grid on its Tab stop, as Tab does. After a rove, that is the
 * roved day. Else it is the selected day, else today, else the first day
 * between `min` and `max`.
 *
 * The focused day stays between `min` and `max`. An arrow or a Page key toward
 * a day outside them moves the focus to the nearest day inside them. When that
 * is the focused day, the focus stays. Thus the arrows never leave the day
 * grid, and they never wrap. Tab and Shift+Tab reach the header and the footer.
 * A day that `isDayDisabled` disables keeps the focus, so the keys move to it
 * as to any other day.
 *
 * The root is a `role="group"`, so an `aria-label` or an `aria-labelledby` on
 * the calendar names the header and the grid together.
 *
 * @remarks
 * Client component (`'use client'`). "Today" waits for hydration, so a
 * server-rendered today can never mismatch the client across a day boundary
 * or timezone offset. It moves to the new day at local midnight. Use
 * {@link CalendarRange} for two-endpoint selection.
 *
 * The calendar puts no value in a native form, so a native form reset does not
 * change it. The reset of a `<Form>` sets a bound calendar back to the default
 * of its field.
 *
 * With no seed date, the month waits for hydration too. The seed is `month`,
 * else `defaultMonth`, else the selected date, or the `defaultValue` of an
 * uncontrolled, unbound calendar.
 * The server and the hydration render draw the header and the weekday row,
 * with no month label and no days. The month of the client clock follows in
 * the next render, and it reports and announces nothing. A client-only mount,
 * such as a DatePicker popover, shows the month in its first render.
 *
 * The locale and a seeded month do not wait for hydration. On a page that
 * renders on a server, set `locale` or a `LocaleProvider`, and build the seed
 * from local parts. Then the two sides agree. See `locale` and `value`.
 *
 * The text of the labels waits for hydration: the weekday row, the month label,
 * and the accessible name of each day. The text of `Intl` comes from the date
 * data of the JavaScript engine, and two engines can write different text for
 * one format, such as Node on the server and Safari in the browser. Text from
 * the server would then differ from the text of the hydration render, and
 * React would render the tree again from the start. So the server render and
 * the hydration render show a skeleton of each label, which has about the size
 * of the label, because it holds the label of the locale as text that does not
 * show (see `DateTime`). The day numbers do not wait.
 */
export function Calendar({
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
	multiselectable,
	animate = true,
	ref,
	locale,
	size,
	className,
	...props
}: CalendarProps) {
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
	})

	const days = useMemo(() => getCalendarDays(year, month), [year, month])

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
			getEntryDate: () => (shown ? dayTabStop(days, today, isDisabled, isSelected) : null),
		}),
		[
			prevMonth,
			nextMonth,
			openPicker,
			handleFooterKeyDown,
			shown,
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

	// The labels of `Intl` wait for hydration (see above).
	const hydrated = useHydrated()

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

	// Before hydration, the header shows the skeleton of the label, and the day
	// listbox has no name.
	const gridLabel = hydrated ? shownLabel : ''

	const shownDays = shown ? days : NO_DAYS

	const headerActiveIndex = active?.zone === 'header' ? active.index : null

	return (
		<Box
			{...props}
			role="group"
			data-slot="calendar"
			data-disabled={dataAttr(resolvedDisabled)}
			data-readonly={dataAttr(resolvedReadOnly)}
			density={density}
			className={cn(k().base, className)}
		>
			<CalendarHeader
				headerRef={headerRef}
				onHeaderKeyDown={handleHeaderKeyDown}
				activeIndex={headerActiveIndex}
				year={year}
				month={month}
				today={today}
				monthLabel={shownLabel}
				pending={!hydrated}
				monthLabels={monthLabels}
				localeTag={localeTag}
				disabled={resolvedDisabled}
				pickerOpen={pickerShown}
				onPickerOpenChange={setPickerOpen}
				onPickerNavigate={navigateTo}
				onPrevMonth={prevMonth}
				onNextMonth={nextMonth}
			/>

			<CalendarGrid
				gridRef={gridRef}
				onGridKeyDown={handleGridKeyDown}
				weekdays={weekdays}
				days={shownDays}
				firstDayColumn={firstDayColumn}
				today={today}
				value={value}
				activeGridDate={activeGridDate}
				isDisabled={isDisabled}
				isDayDisabled={isDayDisabled}
				getDayProps={getDayProps}
				onSelect={handleSelect}
				monthLabel={gridLabel}
				pending={!hydrated}
				localeTag={localeTag}
				listboxId={field.listboxId}
				labelledBy={field.labelledBy}
				describedBy={field.describedBy}
				multiselectable={multiselectable}
				animate={animate}
				disabled={resolvedDisabled}
				readOnly={resolvedReadOnly}
				validation={field.validation}
			/>
		</Box>
	)
}
