'use client'

import type { ComponentProps, ReactNode, Ref } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/calendar'
import { useControlName } from '../control/use-control-name'
import { CalendarInternal } from './calendar-internal'

/** Imperative handle exposed via {@link Calendar}'s `ref`: month navigation and the picker, for a parent that steps the calendar with its own controls. */
export type CalendarHandle = {
	prevMonth: () => void
	nextMonth: () => void
	openPicker: () => void
}

/** Props for {@link Calendar}: value binding, the lock props, range bounds, the `isDayDisabled` day rule, the shown month, locale/size, the imperative `ref`, and the native `<div>` attributes of the root. */
export type CalendarProps = Omit<
	ComponentProps<'div'>,
	'ref' | 'defaultValue' | 'onChange' | 'children'
> & {
	/**
	 * Binds the selected date to an enclosing Form field. `Form.defaultValues`
	 * must seed `Date | null`. The day listbox is the control of the field.
	 * An error of the field marks it `aria-invalid`, and a refused submit moves
	 * the focus to the Tab stop of its days. The listbox takes the id of the
	 * Field, and the Label, the description, and the error of the Field name and
	 * describe it, and the month label stays in the name. A calendar that binds no field takes no validation state and no
	 * identity of the Field.
	 * @defaultValue The `name` of the enclosing Field.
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
	 * to pick. A day outside `min` and `max` cannot take the focus.
	 *
	 * Omitted, each day between `min` and `max` can be picked.
	 */
	isDayDisabled?: (date: Date) => boolean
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
	 * The calendar owns the rendered month, and `onValueChange` reports a
	 * selection, not a view. A consumer that fetches data for each month reads
	 * the month here. The header arrows, the
	 * month and year pickers, keyboard roving across a month edge, and a `value`
	 * that lands elsewhere all report here. Mounting reports nothing. That
	 * includes the month that a calendar with no seed date shows after
	 * hydration. With `month`, it asks for the next month, and the calendar
	 * moves only when `month` moves. A refused step asks again on the next
	 * press.
	 */
	onMonthChange?: (month: Date) => void
	/**
	 * Whether the mark of the selected day moves: it travels to the next
	 * selected day. Set `false` to paint it at its day with no motion. Under
	 * reduced motion, it fades to the next item and does not travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
	/** The imperative handle: the month steps and the picker (`CalendarHandle`). */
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

// The internal calendar with the public props: its handle holds more than `CalendarHandle`.
const CalendarRoot = CalendarInternal as (props: CalendarProps) => ReactNode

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
 * least 44 px. Month changes are announced to screen readers (WCAG 4.1.3).
 * Exposes navigation and picker control to a parent via the
 * {@link CalendarHandle} `ref`.
 *
 * The selected day holds a `Mark`, which travels to the next selected day.
 *
 * The day grid follows the WAI-ARIA APG date grid. An arrow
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
 * grid, and they never wrap. Tab and Shift+Tab reach the header.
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
 * With `locale` or a `LocaleProvider` locale, the weekday row and the month
 * label show from the first paint. The text of `Intl` comes from the date data
 * of the JavaScript engine, and two engines can write different text for one
 * format, such as Node on the server and Safari in the browser. The labels keep
 * the text of the server through hydration, so React does not render the tree
 * again. With no locale, the server render and the hydration render show a
 * skeleton of each label, which holds the label of the runtime as text that does
 * not show (see `DateTime`). The accessible name of each day is an attribute,
 * which hydration does not correct, so it waits for hydration. The day numbers
 * do not wait.
 */
export function Calendar({ name, ...props }: CalendarProps) {
	return <CalendarRoot {...props} name={useControlName(name)} />
}
