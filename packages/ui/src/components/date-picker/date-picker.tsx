'use client'

import type { ReactElement, ReactNode, Ref } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import type { scale } from '../../recipes/kata/date-picker'
import type { DateText } from '../../server/date-text'
import type { DateInputProps } from '../date-input'
import { DateInput } from '../date-input'
import type { DateInputFormat } from '../date-input/date-input-utilities'
import type { ClearableOptions } from '../input/input-clearable'
import { DatePickerRange } from './date-picker-range'
import { DatePickerRelative } from './date-picker-relative'
import type {
	DatePickerRelativeOptions,
	DatePickerRelativeValue,
} from './date-picker-relative-utilities'
import { DatePickerSingle } from './date-picker-single'

/** Single-date arm of {@link DatePickerProps} (`range` and `relative` absent or `false`). */
export type DatePickerSingleProps = {
	/**
	 * Selects a `[Date, Date]` range in place of one date ({@link DatePickerRangeProps}).
	 * @defaultValue false
	 */
	range?: false
	/**
	 * Shows the relative presets in place of the calendar ({@link DatePickerRelativeProps}).
	 * @defaultValue false
	 */
	relative?: false
	/** Controlled date. `undefined` leaves the picker uncontrolled; `null` keeps it controlled with no date (CONVENTIONS §7.3). */
	value?: Date | null
	/** Initial date when uncontrolled and not form-bound. */
	defaultValue?: Date
	/**
	 * The text that a server wrote for the date, from `formatDateText` in
	 * `ui/server`. The trigger shows it from the first paint while the value is
	 * that date and the picker reads the locale of the text. Else the picker
	 * writes its own label. Write the day in UTC, in the locale and the format of the
	 * label, such as `formatDateText('2026-06-15', { dateStyle: 'medium', timeZone: 'UTC' })`.
	 * The typed field of `input` shows its own text, so `input` does not read it.
	 * A pinned `format` paints on the server with no text, and a text wins over it.
	 */
	dateText?: DateText
	/** Fires when the value changes, with the new value. */
	onValueChange?: (value: Date | null) => void
	/**
	 * Renders a typed DateInput in place of the popover trigger. The calendar
	 * icon becomes a labeled suffix button that opens the calendar, and a
	 * selected date writes back into the input. Opening keeps focus on the input.
	 * ArrowDown opens, and the arrow keys then rove the grid through the input's
	 * `aria-activedescendant`. Enter commits the highlighted day.
	 * @defaultValue false
	 */
	input?: boolean
	/**
	 * Pattern for the date: the typed date while `input` is set, and the
	 * trigger label without `input`.
	 *
	 * @defaultValue Unset. The typed field takes the layout of the locale, as on
	 * {@link DateInput}, which is `'MM/DD/YYYY'` in an `en-US` locale. The
	 * trigger label takes the date format of the locale, as the Calendar does.
	 */
	format?: DateInputFormat
	/**
	 * The `autocomplete` token of the typed field while `input` is set, such as
	 * `bday`. The prop wins over the `autoComplete` of an enclosing `<Control>`.
	 * Without `input`, the trigger is a button and takes no token.
	 * @defaultValue the `autoComplete` of the enclosing `<Control>`, else `'off'`.
	 */
	autoComplete?: DateInputProps['autoComplete']
	/**
	 * The ref of the element that takes the focus: the trigger button, or the
	 * typed input while `input` is set. Give it as the `initialFocus` of a
	 * `DialogPanel`, or focus it on mount.
	 */
	ref?: Ref<HTMLButtonElement | HTMLInputElement>
}

/** Range arm of {@link DatePickerProps} (`range: true`); value is a `[Date, Date]` pair. */
export type DatePickerRangeProps = {
	/**
	 * Selects a `[Date, Date]` range. The popover shows two months on a viewport
	 * of the `md` breakpoint or wider, and one month below it. The arrow keys and
	 * the Page keys cross the two months, and Home and End go to the first and the
	 * last day of the two.
	 */
	range: true
	relative?: false
	/** Controlled range: the start and the end. `undefined` leaves the picker uncontrolled; `null` keeps it controlled with no range. */
	value?: [Date, Date] | null
	/** Initial range when uncontrolled and not form-bound. */
	defaultValue?: [Date, Date]
	/**
	 * The text that a server wrote for the range, from `formatDateText` in
	 * `ui/server` with the pair of days. The trigger shows it from the first paint
	 * while the value is that range and the picker reads the locale of the text.
	 * Else the picker writes its own label. Write the days in UTC, in the locale and the format of the
	 * label, such as `formatDateText(['2026-06-15', '2026-06-20'], { dateStyle: 'medium', timeZone: 'UTC' })`.
	 */
	dateText?: DateText
	/** Fires when the value changes, with the new value. */
	onValueChange?: (value: [Date, Date] | null) => void
	/**
	 * Renders a typed start field and a typed end field in place of the popover
	 * trigger. The button in each field opens the calendar to change the day of
	 * that field, and so do ArrowDown and ArrowUp in it. The open moves the focus
	 * to that day, and one press changes it. While the other field is empty, the
	 * calendar takes a start and an end.
	 *
	 * The value changes when the two fields hold a date. Dates in the wrong order
	 * make the same range, and the fields show them in order when the focus leaves
	 * them. While only one field holds a date, the value is empty. When the focus
	 * then leaves the fields, the empty field shows an error, and an enclosing
	 * `Form` refuses a submit.
	 *
	 * Each field has its own clear button (`clearable`). The fields show the
	 * pattern of the date as their placeholder, so `placeholder`, `truncate`, and
	 * `dateText` have no effect.
	 * @defaultValue false
	 */
	input?: boolean
	/**
	 * Pattern of the typed dates while `input` is set. The trigger label does not
	 * read it.
	 * @defaultValue the layout of the locale, as on {@link DateInput}.
	 */
	format?: DateInputFormat
	/**
	 * The ref of the element that takes the focus: the trigger button, or the
	 * start field while `input` is set. Give it as the `initialFocus` of a
	 * `DialogPanel`, or focus it on mount.
	 */
	ref?: Ref<HTMLButtonElement | HTMLInputElement>
}

/**
 * Relative arm of {@link DatePickerProps}; value is always an array of resolved
 * {@link DatePickerRelativeValue} spans (`{ from, to }`).
 *
 * The popover opens to a list of relative presets ("Last 7 days", "This year",
 * …). Single-select by default (the array holds one span; selecting another
 * preset replaces it and selecting it again clears), while `relative={{ multiple: true }}`
 * lets several stack. A "Custom range" row swaps to Start/End date fields (typed
 * or selected in the calendar) for an arbitrary absolute span, mutually exclusive with the
 * presets. Each field has its own clear button, and the clear of both fields clears
 * the span. Pass `relative` (bare `true`) for the built-in presets. Pass a
 * {@link DatePickerRelativeOptions} to override the list, enable `multiple`, or
 * turn the trigger's chips off.
 *
 * The trigger shows the selection as chips, which wrap and grow it a row at a
 * time. `chips: false` shows one line of text instead (the lone span's label,
 * or a `"N selected"` count past one), so the trigger keeps a control's height.
 *
 * @example
 * ```tsx
 * <DatePicker relative value={value} onValueChange={setValue} />
 * ```
 *
 * @example
 * ```tsx
 * <DatePicker relative={{ multiple: true, chips: false }} value={value} onValueChange={setValue} />
 * ```
 */
export type DatePickerRelativeProps = {
	relative: true | DatePickerRelativeOptions
	range?: false
	/** Controlled relative dates. `undefined` leaves the picker uncontrolled; `null` keeps it controlled with none. */
	value?: DatePickerRelativeValue[] | null
	/** Initial relative dates when uncontrolled and not form-bound. */
	defaultValue?: DatePickerRelativeValue[]
	/**
	 * The text that a server wrote for each custom span, from `formatDateText` in
	 * `ui/server` with the pair of days. The chip of a span with a text shows it
	 * from the first paint while the picker reads the locale of the text, and
	 * the browser writes another label. A preset chip shows the name of
	 * the preset, so it needs no text. Write the days in UTC, in the locale and
	 * the format of the label.
	 */
	dateText?: DateText[]
	/** Fires when the value changes, with the new value. */
	onValueChange?: (value: DatePickerRelativeValue[] | null) => void
	/**
	 * The ref of the element that takes the focus: the trigger button. Give it as
	 * the `initialFocus` of a `DialogPanel`, or focus it on mount. The Start and
	 * End fields of a custom range do not take it.
	 */
	ref?: Ref<HTMLButtonElement>
}

/**
 * The options of the footer of a {@link DatePicker}, for its `footer` prop.
 * Each flag defaults to `true`; set one `false` to hide that button. `today`
 * applies to the single-date variant and to the calendars of the Start and End
 * fields of a `relative` custom range. The range variant has no Today shortcut,
 * so it is a no-op there.
 *
 * @example
 * ```tsx
 * <DatePicker footer={{ today: false }} /> // keep Clear, drop the Today shortcut
 * ```
 */
export type DatePickerFooterOptions = {
	/**
	 * Shows the "Today" shortcut in the calendar footer of a single date.
	 *
	 * @defaultValue true
	 */
	today?: boolean
	/**
	 * Shows the "Clear" action in the calendar footer once a value is set.
	 *
	 * @defaultValue true
	 */
	clear?: boolean
}

/**
 * Range-agnostic {@link DatePicker} props shared by both arms (single and
 * range); intersected with the discriminated value/handler shape in
 * {@link DatePickerProps}.
 */
export type DatePickerBaseProps = {
	/** Binds the value to an enclosing Form field. Seed `Form.defaultValues` with a `Date` (single), `[Date, Date]` (range), or a {@link DatePickerRelativeValue}`[]` (relative). */
	name?: string
	/**
	 * Fires when the month of the grid changes, with the first of that month. The
	 * prop passes through to the calendar.
	 *
	 * Use it to fetch per-month data behind an open picker. The relative variant
	 * shows no grid until the reader opens a custom range, so it reports only from
	 * there.
	 */
	onMonthChange?: (month: Date) => void
	/** The first day that a reader can select. Earlier days are disabled. */
	min?: Date
	/** The last day that a reader can select. Later days are disabled. */
	max?: Date
	/**
	 * Disables single days between `min` and `max`. The prop passes through to
	 * the calendar, which calls it with the start of each day that it shows. A
	 * press, Enter, or Space selects no day for which it returns `true`. The
	 * footer shows no Today button while today is such a day. The day keeps the
	 * focus, so the keys move across it, and a screen reader reads it as
	 * disabled.
	 *
	 * In `input` mode, the typed field rejects such a day, as it rejects a day
	 * outside `min` and `max`. A range can hold such a day between its two
	 * ends; only an end cannot be one. The Start and End fields of a `relative`
	 * custom range take the same rule.
	 *
	 * Omitted, the reader can select each day between `min` and `max`.
	 */
	isDayDisabled?: (date: Date) => boolean
	/**
	 * The text of the empty field.
	 * @defaultValue "Select a date", "Select dates" for a range, or "Select range" for relative dates, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * The side and the alignment of the panel. A `<side>-auto` value aligns the panel to the
	 * edge of the trigger that is nearer to the edge of the viewport.
	 * @defaultValue 'bottom-start'
	 */
	placement?: FloatingPlacement
	/**
	 * Opens the panel as a Dialog in the middle of the screen on a phone, which
	 * is a narrow viewport with no hover. The dialog holds the same calendar,
	 * presets, and footer, with an X close at the end of its title. The X,
	 * a selection, the backdrop, or `Escape` closes it. Set `false` for a
	 * picker that must stay next to its trigger. The Start and End fields of a
	 * `relative` custom range take the same value.
	 * @defaultValue true
	 * @media phone
	 */
	dialog?: boolean
	/**
	 * The density step of the trigger padding, the text, the calendar icon, and
	 * the panel. Omit it to take the step of the nearest density scope. A step
	 * makes the trigger and the panel density scopes.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Truncates the date label when the parent is narrower than the trigger
	 * content. Set `false` to show the full label in that case.
	 *
	 * @defaultValue true
	 */
	truncate?: boolean
	/**
	 * Renders a clear button in place of the calendar icon once a value is set,
	 * matching the `clearable` affordance on Listbox/Combobox. In `input` mode the
	 * typed {@link DateInput} owns the clear button instead. The `label` option
	 * names the button, by default `'Clear selection'`, or `'Clear date'` in
	 * `input` mode, in the language of the reader.
	 *
	 * With `range` and `input`, each of the two fields has its own clear button,
	 * by default `'Clear start date'` and `'Clear end date'`. A `label` takes the
	 * name of the field after it.
	 *
	 * With `relative`, the prop applies to the trigger. The Start and End fields of
	 * a custom range always have their own clear buttons.
	 *
	 * @defaultValue `true` for a `range`, else `false`.
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Content before the value, inside the control frame, such as an icon or a
	 * status dot. In `input` mode, it comes before the typed date. Plain text,
	 * such as `'Due'`, also describes the field. An element is not part of the
	 * name or the description of the field. To have a screen reader speak a
	 * status in it, pass its id in `aria-describedby`.
	 */
	prefix?: ReactNode
	/**
	 * Shows the action buttons of the calendar footer. `false` hides the footer.
	 * An object toggles each button: each key defaults to `true`, and a key set
	 * to `false` hides that button (e.g. `footer={{ today: false }}` keeps Clear
	 * but drops the Today shortcut). The calendars of the
	 * Start and End fields of a `relative` custom range take only its `today`,
	 * because each field has its own clear button. The field of a `range` has
	 * its own clear button, so its calendar shows no footer by default; `true`
	 * shows Clear there.
	 *
	 * @defaultValue `false` for a `range`, else `true`.
	 */
	footer?: boolean | DatePickerFooterOptions
	className?: string
	/**
	 * Disables the picker.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Keeps the trigger focusable and the value submitted, but blocks opening the
	 * calendar and changing the value. The trigger clear button does not show,
	 * and the typed `input` field is read-only. A controlled `open` still shows
	 * the calendar, but without the footer Clear and Today buttons.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Marks the field required. It sets `aria-required` on the trigger, or the
	 * native `required` on the typed field in `input` mode.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	required?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Controlled calendar open state. Pair it with `onOpenChange`.
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial calendar open state when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/** Fires when the calendar opens or closes (trigger, dismiss, Escape, selection). */
	onOpenChange?: (open: boolean) => void
	/**
	 * The name of the trigger when no label names it. A Label of the enclosing
	 * Field wins over it.
	 * @defaultValue `'Date'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * The id of the trigger, or of the typed field in `input` mode. It wins over
	 * the id of an enclosing `<Control>` or `<Field>`.
	 */
	id?: string
	/**
	 * Ids of the elements that describe the field, merged ahead of the
	 * description and error ids of the enclosing Field.
	 */
	'aria-describedby'?: string
	/**
	 * Ids of the elements that name the field, merged after the label of the
	 * enclosing Field. While it is set, `aria-label` does not name the field.
	 */
	'aria-labelledby'?: string
}

/**
 * Props for {@link DatePicker}: the shared base (`name`, `min`/`max`, `placement`,
 * `size`, `truncate`, `footer`, …) discriminated on `range`/`relative` into
 * single-`Date`, `[Date, Date]`, or {@link DatePickerRelativeValue}`[]`
 * value/handler shapes.
 */
export type DatePickerProps = DatePickerBaseProps &
	(DatePickerSingleProps | DatePickerRangeProps | DatePickerRelativeProps)

/**
 * A date field that opens a calendar in a popover. It switches between single
 * and range calendar selection on the `range` prop, or a relative-range picker
 * on the `relative` prop. The relative picker is single-select by default, and
 * multi-select with `multiple: true`. It supports controlled or uncontrolled
 * `value`. The picker takes the step of the nearest density scope, and an
 * explicit `size` opens a scope. With `input`, a typed DateInput replaces the
 * trigger and the calendar opens from its suffix button. A `clearable` clear
 * button replaces the calendar icon once a value is set, as on Listbox and
 * Combobox. It is on by default for a `range`, and off for the other variants.
 *
 * The trigger fills its parent, as each other control does. The parent, such
 * as a form column, sets the width. With `input`, the DateInput also fills its
 * parent.
 *
 * The picker puts no value in a native form, so a native form reset does not
 * change it. The reset of a `<Form>` sets a bound picker back to the default
 * of its field.
 *
 * @remarks
 * The calendar variants follow the WAI-ARIA APG date picker dialog. The open
 * moves DOM focus to a day: the selected day (the start of a range), else
 * today, else the first day of the month between `min` and `max`, which can be
 * a day that `isDayDisabled` disables. The calendar owns the keys,
 * as a standalone `Calendar` does. The arrow keys, Home, End, PageUp,
 * PageDown, and Shift with a Page key move the focus. Enter and Space select
 * the focused day. Escape closes the dialog and returns focus to the trigger.
 * After the first day of a range, a screen reader hears the start day and that
 * the next day sets the end.
 *
 * The `input` mode instead keeps DOM focus on the editable DateInput on open.
 * It drives the grid through the input's `aria-activedescendant`, the
 * active-descendant pattern, as on Combobox. ArrowUp and ArrowDown move the
 * highlight into the grid. ArrowLeft, ArrowRight, and Shift with ArrowUp or
 * ArrowDown stay with the text until a day is highlighted. A keyboard user
 * therefore never loses the field. It also keeps the reference group out of
 * the modal trap's `aria-hidden` marking, and closes its own Tab cycle. On a
 * phone, the dialog covers the field, so the dialog takes the focus as the
 * calendar variants do. A `range` with `input` has two fields, so its open
 * always moves the focus to the calendar. The `relative` variant's preset list uses real focusable toggle
 * buttons, shown as chips in the trigger. It swaps to Start/End `input`-mode
 * date fields for a custom range.
 *
 * The trigger is a select-only combobox with a dialog popup, as on Listbox. Its
 * content is its value, so a screen reader announces the selected date after
 * the name from `aria-labelledby`, a Field label, or `aria-label`. With none,
 * the trigger takes the name "Date", in the language of the reader, as
 * `DateInput` does.
 *
 * The trigger and the dialog stamp `data-open` while the dialog is open, and the
 * trigger stamps `data-disabled` while it is disabled.
 *
 * A `dateText` from `formatDateText` in `ui/server` gives the text of the
 * value. While the picker reads the locale of the text, the trigger shows it
 * in the server render and after, so the first paint is final.
 *
 * Without it, the value follows the labels of `Calendar`. With a
 * `LocaleProvider` locale, the server render shows the text of the value. On a
 * page that renders on a server, build the value from local parts, as for
 * `Calendar.value`, so the server and the browser read the same day. The text
 * of `Intl` comes from the date data of the JavaScript engine, and the engine
 * of a browser, such as Safari, can write other text than the engine of the
 * server. The trigger keeps the text of the server through hydration, so React
 * does not render the tree again. With no locale, the server render and the
 * hydration render show a skeleton of the value, with about its size. A pinned
 * `format` writes the value without `Intl`, so the server render shows it. The
 * label of a `relative` picker waits for hydration, because its presets read
 * the clock.
 *
 * @see {@link DatePickerProps} for the discriminated value/handler shapes.
 */
export function DatePicker(props: DatePickerProps) {
	let picker: ReactElement

	if (props.relative) {
		picker = <DatePickerRelative {...props} />
	} else if (props.range) {
		picker = <DatePickerRange {...props} />
	} else {
		picker = <DatePickerSingle {...props} />
	}

	// `display: contents` wrapper: while open, floating-ui's modal focus manager
	// imperatively inserts a hidden return-focus span as the reference's next
	// sibling (`domReference.insertAdjacentElement('afterend', …)`). Scoping that
	// span under this wrapper keeps the picker a single DOM child of its parent,
	// so a `space-y` container's `> :not(:last-child)` margin doesn't shift the
	// layout when the popover opens. `contents` adds no box of its own, so
	// flex/grid/block layout sees straight through to the control as before. One
	// wrapper here covers all three render paths (trigger, input, range). The
	// relative arm gives its custom pickers the same wrapper (`DatePickerFrame`).
	return (
		<div data-slot="datepicker" className="contents">
			{picker}
		</div>
	)
}
