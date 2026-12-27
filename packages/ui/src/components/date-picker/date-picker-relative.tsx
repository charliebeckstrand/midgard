'use client'

import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { cn } from '../../core/cn'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/date-picker'
import { Badge } from '../badge'
import { Button } from '../button'
import { useControlPickerDialog } from '../control/use-control-picker-dialog'
import { DateInputResetContext, useDateInputResetScope } from '../date-input/context'
import { DateTimeText } from '../date-time/date-time-text'
import { Field, Label } from '../fieldset'
import { Icon } from '../icon'
import type { DatePickerBaseProps, DatePickerRelativeProps } from './date-picker'
import { DatePickerContent } from './date-picker-content'
import { DatePickerFrame } from './date-picker-frame'
import { datePickerMessages } from './date-picker-messages'
import { relativeListRows } from './date-picker-relative-utilities'
import { DatePickerSingle } from './date-picker-single'
import { DatePickerTrigger } from './date-picker-trigger'
import { resolveFooter } from './date-picker-utilities'
import { useDatePickerRelativeState } from './use-date-picker-relative-state'

/**
 * Relative variant of {@link DatePicker}: a multi-select list of relative-range
 * presets, plus a mutually-exclusive "Custom range" row that swaps the popover
 * to Start/End date fields. Each field is an `input`-mode picker: type or pick
 * from a calendar. The live selection shows as chips in the trigger (or as a one-line
 * summary under `chips: false`) and commits an array of `{ from, to }` spans.
 * Rendered by `DatePicker` when `relative` is set.
 *
 * @internal
 */
export function DatePickerRelative(props: DatePickerBaseProps & DatePickerRelativeProps) {
	const {
		placeholder,
		size,
		truncate = true,
		clearable = false,
		prefix,
		className,
		'aria-label': ariaLabel,
		ref,
	} = props

	// The custom Start and End pickers get no `name`, so the relative picker
	// counts the resets of its own field for their typed fields.
	const [resets, onReset] = useDateInputResetScope()

	const state = useDatePickerRelativeState({ ...props, onReset })

	const dialog = useControlPickerDialog(props.dialog)

	const intl = useIntl()

	const fieldFooter = { today: resolveFooter(props.footer).today, clear: false }

	const selectRange = intl.formatMessage(datePickerMessages.selectRange)

	const customRange = intl.formatMessage(datePickerMessages.customRange)

	// Row count that splits the presets plus the trailing custom row into two
	// balanced, column-major columns (see the `relative.list` recipe): the leading
	// half fills the first column, the rest the second.
	const rows = relativeListRows(state.presets.length + 1)

	// A change of mode unmounts the button that has the focus. Each change thus
	// moves the focus into the new view: the Start field of the custom range, or
	// the "Custom range" row of the list. The commit is synchronous, so the new
	// view is in the DOM when the focus moves.
	const viewRef = useRef<HTMLDivElement>(null)

	const showCustom = () => {
		flushSync(state.enterCustom)

		focusFromInput(viewRef.current?.querySelector<HTMLElement>('input'))
	}

	const showList = () => {
		flushSync(state.backToList)

		focusFromInput(viewRef.current?.querySelector<HTMLElement>('[data-relative-custom]'))
	}

	// The chip row owns the trigger's value area and wraps, so each chip that does
	// not fit grows the trigger a row taller. Leaving it undefined (for `chips:
	// false`, or for a selection with nothing to draw) hands the area back to the
	// trigger's own text label, which holds one line: the `summary` below, or the
	// placeholder the trigger falls back to when that summary is empty.
	const chipRow =
		state.showChips && state.chips.length > 0 ? (
			// A slot scope, so each chip is one step below the trigger.
			<span data-density="slot" className={cn(k.relative.chips)}>
				{state.chips.map((chip) => (
					<Badge key={chip.key} className="shrink-0 whitespace-nowrap">
						{chip.pending ? <DateTimeText pending>{chip.label}</DateTimeText> : chip.label}
					</Badge>
				))}
			</span>
		) : undefined

	return (
		<DateInputResetContext value={resets}>
			<DatePickerTrigger
				state={state}
				displayValue={state.summary}
				pending={state.summaryPending}
				placeholder={placeholder ?? selectRange}
				size={size}
				truncate={truncate}
				aria-label={ariaLabel}
				clearable={clearable}
				prefix={prefix}
				ref={ref}
				className={className}
			>
				{chipRow}
			</DatePickerTrigger>
			<DatePickerContent
				state={state}
				size={size}
				dialog={dialog}
				// One footer for both modes. Its Clear shows on a committed span in
				// list mode and on a settled Start+End in custom mode (gated in the
				// state hook). It clears the whole selection either way.
				footer={state.footer}
				onKeyDown={state.onContentKeyDown}
				label={state.mode === 'custom' ? customRange : selectRange}
			>
				{state.mode === 'list' ? (
					<div
						ref={viewRef}
						className={cn(k.relative.list)}
						// Pins the column-major row count; static recipe classes can't
						// carry a data-dependent track count.
						style={{ gridTemplateRows: `repeat(${rows}, minmax(0, auto))` }}
					>
						{state.presets.map((preset) => {
							const selected = state.selectedIds.has(preset.id)

							return (
								<Button
									key={preset.id}
									type="button"
									variant={selected ? 'solid' : 'bare'}
									color={selected ? 'blue' : 'zinc'}
									aria-pressed={selected}
									data-relative-preset={preset.id}
									className={cn(k.relative.preset)}
									onClick={() => state.togglePreset(preset)}
								>
									{preset.label}
								</Button>
							)
						})}
						<Button
							type="button"
							variant={state.customActive ? 'solid' : 'bare'}
							color={state.customActive ? 'blue' : 'zinc'}
							aria-pressed={state.customActive}
							data-relative-custom=""
							className={cn(k.relative.custom.row)}
							onClick={showCustom}
						>
							{customRange}
							<Icon icon={ChevronRight} mirror />
						</Button>
					</div>
				) : (
					<div
						ref={viewRef}
						className={cn(k.relative.custom.panel)}
						// Each edit and each clear button of the two fields bubbles here. The
						// text decides, because a half-typed date has no `Date` either. The
						// flush puts the text of the mask in the inputs before the read.
						onChange={(event) => {
							flushSync(() => {})

							const inputs = Array.from(event.currentTarget.querySelectorAll('input'))

							if (inputs.every((input) => input.value === '')) state.custom.onEmptied()
						}}
					>
						<Button
							type="button"
							variant="bare"
							className={cn(k.relative.custom.back)}
							onClick={showList}
						>
							<Icon icon={ArrowLeft} mirror />
							{intl.formatMessage(datePickerMessages.backToPresets)}
						</Button>
						{/* Each field is a single-date picker in `input` mode: a typed
						    DateInput whose suffix button opens a calendar. The custom
						    panel has no steered model, so a click focuses the input.
						    Each field has its own clear button, as a `range` with `input` has.
						    The field calendars thus show no Clear. They take the `today` of
						    the root `footer`. */}
						<Field>
							<Label>{intl.formatMessage(datePickerMessages.start)}</Label>
							<DatePickerFrame>
								<DatePickerSingle
									input
									clearable={{ label: intl.formatMessage(datePickerMessages.clearStart) }}
									value={state.custom.start ?? undefined}
									onValueChange={state.custom.onStartChange}
									readOnly={state.readOnly}
									onMonthChange={props.onMonthChange}
									min={props.min}
									max={state.custom.end ?? props.max}
									isDayDisabled={props.isDayDisabled}
									size={size}
									dialog={props.dialog}
									footer={fieldFooter}
								/>
							</DatePickerFrame>
						</Field>
						<Field>
							<Label>{intl.formatMessage(datePickerMessages.end)}</Label>
							<DatePickerFrame>
								<DatePickerSingle
									input
									clearable={{ label: intl.formatMessage(datePickerMessages.clearEnd) }}
									value={state.custom.end ?? undefined}
									onValueChange={state.custom.onEndChange}
									readOnly={state.readOnly}
									onMonthChange={props.onMonthChange}
									min={state.custom.start ?? props.min}
									max={props.max}
									isDayDisabled={props.isDayDisabled}
									size={size}
									dialog={props.dialog}
									footer={fieldFooter}
								/>
							</DatePickerFrame>
						</Field>
					</div>
				)}
			</DatePickerContent>
		</DateInputResetContext>
	)
}
