'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, FocusEvent } from 'react'
import { useMemo, useRef } from 'react'
import { ariaAttr } from '../../../core/aria-attr'
import { cn } from '../../../core/cn'
import { composeEventHandlers } from '../../../core/compose-event-handlers'
import { dataAttr } from '../../../core/data-attr'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { useFormValue } from '../../../primitives/form/use-form-value'
import { useIntl } from '../../../primitives/intl/context'
import { defineMessages } from '../../../primitives/intl/intl-messages'
import type { RangeSliderVariants } from '../../../recipes/kata/slider-range'
import { k } from '../../../recipes/kata/slider-range'
import { invalidAttrs } from '../../../utilities/invalid-attrs'
import { pct } from '../../../utilities/pct'
import { useControl } from '../../control/context'
import { useControlName } from '../../control/use-control-name'
import { useControlProps } from '../../control/use-control-props'
import { useControlScope } from '../../control/use-control-scope'
import { boundRange } from './range-utilities'
import type { ThumbButtonRefs, ThumbIndex } from './types'
import { useRangeKeyboard } from './use-range-keyboard'
import { useRangePointer } from './use-range-pointer'

const messages = defineMessages({
	start: {
		id: 'ui.rangeSlider.start',
		defaultMessage: 'Range start',
		description: 'The name of the thumb that sets the low end of a range slider.',
	},
	end: {
		id: 'ui.rangeSlider.end',
		defaultMessage: 'Range end',
		description: 'The name of the thumb that sets the high end of a range slider.',
	},
})

/** Props for {@link RangeSlider}: the `[start, end]` controllable triad, `min`/`max`/`step` bounds, `allowCross` overlap policy, the pointer-drag bracket, per-thumb `labels` and `getValueText` for assistive tech, plus `size`/`color` variants. */
export type RangeSliderProps = {
	/** Id of the start thumb. Without the prop, the start thumb takes the id of the enclosing Control, else a generated id. */
	id?: string
	/** Binds the range to an enclosing Form field. Seed `Form.defaultValues` with a `[number, number]`. */
	name?: string
	/** Controlled `[start, end]` range. Without it, the slider takes the bound field, or holds its own range. */
	value?: [number, number]
	/** Initial `[start, end]` range when uncontrolled and not form-bound. */
	defaultValue?: [number, number]
	/** Fires when the `[start, end]` range changes. */
	onValueChange?: (value: [number, number]) => void
	/** The lowest value. @defaultValue 0 */
	min?: number
	/** The highest value. @defaultValue 100 */
	max?: number
	/** The size of each step of the value. @defaultValue 1 */
	step?: number
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: RangeSliderVariants['size']
	/** The color of the filled part of the track. @defaultValue 'blue' */
	color?: RangeSliderVariants['color']
	/**
	 * Disables both thumbs. Without the prop, the slider takes the disabled state of the enclosing Control.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Keeps both values. A key, a press, or a drag does not change them, and
	 * `onValueChange` and the drag callbacks do not fire. A press focuses the
	 * nearest thumb. Each thumb keeps the focus and sets `aria-readonly`. When
	 * omitted, it takes the value of an enclosing `<Control>` or `<Field>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Swaps the roles of the thumbs when one moves past the other. When `false`,
	 * each thumb is clamped at the other's value. On a swap, from a key or a
	 * pointer drag, focus follows the moving value to the other thumb button.
	 *
	 * @defaultValue true
	 */
	allowCross?: boolean
	/**
	 * Accessible names for the `[start, end]` thumbs; name what each thumb
	 * bounds (e.g. `['Min price', 'Max price']`). In a Field with a Label, each
	 * thumb name starts with the Label text, for example "Price Minimum".
	 *
	 * @defaultValue `['Range start', 'Range end']`, in the language of the reader.
	 */
	labels?: [string, string]
	/** Formats a thumb's value for assistive tech (`aria-valuetext`): currency, ratings, levels announce as meaningful text instead of a bare number. */
	getValueText?: (value: number, thumb: ThumbIndex) => string
	/**
	 * Fires when a pointer drag starts, with the grabbed thumb. Pair it with
	 * {@link RangeSliderProps.onDragEnd} to bracket the drag.
	 *
	 * `onValueChange` reports the values, not the gesture. It also fires once per
	 * move for the whole drag. Use this callback to hold expensive work down while
	 * the drag runs. An arrow-key step has no drag lifecycle, so it fires neither
	 * callback. A press on stacked thumbs grabs no thumb until the first move gives
	 * a direction. The start then arrives with that move, not with the press. A
	 * press of a finger or a pen grabs a thumb when it starts to move along the
	 * track, or on the release of a tap, so its start arrives then.
	 */
	onDragStart?: (thumb: ThumbIndex) => void
	/**
	 * Fires when a pointer drag ends, with the grabbed thumb. The pointer lift, a
	 * cancel, a lost capture, and a slider that leaves the page all end the drag.
	 * Exactly one end follows each start.
	 *
	 * The settled values already went through `onValueChange`. This callback marks
	 * only the end of the drag. Use it to persist the range, or to release what
	 * {@link RangeSliderProps.onDragStart} held. Under `allowCross` a thumb that
	 * passes the other takes its slot. The pair still reports the thumb that the
	 * press grabbed, so a start and an end always match.
	 */
	onDragEnd?: (thumb: ThumbIndex) => void
	/**
	 * Names the pair of thumbs. The root then takes `role="group"`, so the name
	 * is on an element that can take one. Each thumb keeps its own name from
	 * `labels`.
	 */
	'aria-label'?: string
	/** Names the pair of thumbs from another element, as `aria-label` does. */
	'aria-labelledby'?: string
	/**
	 * Describes each thumb. It goes before the description and the error ids of
	 * an enclosing Field.
	 */
	'aria-describedby'?: string
} & Omit<
	ComponentProps<'div'>,
	| 'id'
	| 'defaultValue'
	| 'color'
	| 'children'
	| 'onDragStart'
	| 'onDragEnd'
	| 'aria-label'
	| 'aria-labelledby'
	| 'aria-describedby'
>

/** The compose options of the root pointer handlers: the drag runs whatever the consumer does. */
const ungated = { checkForDefaultPrevented: false }

/**
 * Dual-thumb range input over `[start, end]`; controlled or uncontrolled.
 * Builds the track, fill, and two `role="slider"` thumb buttons by hand (no
 * native `<input>`), and wires pointer drag and arrow-key stepping. The
 * slider takes the step of the nearest density scope, and an explicit `size`
 * opens a scope on the root. Crossing thumbs swap roles by default
 * under `allowCross`, and keyboard focus follows the moving value. Set it
 * `false` to clamp each thumb at the other. Each thumb carries `aria-valuemin`/`max`/`now` and a
 * `labels` name, with optional `getValueText` for `aria-valuetext`.
 *
 * A mouse press moves the nearest thumb to the pointer at once. A finger or a pen waits for
 * the intent of the press. A press that moves more along the track than across it, past the
 * slop of a tap, drags the thumb nearest to where it landed. A tap moves the thumb nearest to
 * where it landed, on the release. A swipe along the block axis scrolls the page, from each part of
 * the slider, and moves no thumb.
 *
 * The track mirrors in a right-to-left layout, as the track of `Slider` does. The start
 * thumb is then on the right, and a pointer press reads the value from the right edge.
 * `ArrowLeft` steps a thumb up, and `ArrowRight` steps it down.
 *
 * The slider puts no value in a native form, so a native form reset does not
 * change it. The reset of a `<Form>` sets a bound slider back to the default
 * of its field.
 *
 * @remarks Bound to a Form field through `name`, the slider marks the field touched when
 * focus leaves the widget. A move from one thumb to the other does not mark it. An error
 * on the field, or an `error` severity on an enclosing Control, marks each thumb invalid.
 * Each thumb also takes the `disabled` and `readOnly` states and the `aria-describedby` of the
 * Control.
 *
 * The start thumb takes `id`, else the id of the enclosing Control, so a `<label>` for that id
 * is valid HTML. In a Field with a Label, each thumb takes `aria-labelledby`. It points at the
 * Label, then at a hidden span with the `labels` entry. Without a Field Label, each thumb takes
 * its `labels` entry as `aria-label`.
 *
 * A click on a label for the slider focuses the start thumb and keeps both values. The Field
 * Label is such a label. A disabled slider takes no focus from the click.
 *
 * The native props and the `ref` go to the root `<div>`. A pointer handler that you give
 * runs before the drag. An `aria-label` or an `aria-labelledby` names the pair, and the root
 * then takes `role="group"`. An `aria-describedby` goes on each thumb.
 *
 * A value out of `[min, max]` shows at the nearest bound, and a pair out of order shows in
 * order. The thumbs and the ARIA values take that range, and a key or a drag moves a value
 * of it. The slider does not report the bounded range through `onValueChange`.
 */
export function RangeSlider({
	id,
	name: nameProp,
	value,
	defaultValue,
	onValueChange,
	min = 0,
	max = 100,
	step = 1,
	size,
	color,
	disabled,
	readOnly,
	invalid,
	allowCross = true,
	labels: labelsProp,
	getValueText,
	onDragStart,
	onDragEnd,
	className,
	style,
	ref,
	onPointerDown,
	onPointerMove,
	onPointerUp,
	onPointerCancel,
	onLostPointerCapture,
	'aria-label': groupLabel,
	'aria-labelledby': groupLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: RangeSliderProps) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const labels = labelsProp ?? [
		intl.formatMessage(messages.start),
		intl.formatMessage(messages.end),
	]

	const {
		value: range,
		setValue: setRange,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<[number, number]>(name, {
		value,
		defaultValue: defaultValue ?? [min, max],
		onValueChange: onValueChange
			? (next) => {
					if (next != null) onValueChange(next)
				}
			: undefined,
	})

	// A value out of `[min, max]` or a pair out of order puts a thumb off the
	// track and breaks the ARIA bounds, so the slider shows the bounded range.
	// The memo keeps the identity of the pair for the callbacks that read it.
	const current = useMemo(() => boundRange(range ?? [min, max], min, max), [range, min, max])

	// The root has no role of its own, so the validation state and the
	// description go on each `role="slider"` thumb.
	const controlProps = useControlProps({
		id,
		disabled,
		readOnly,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		'aria-describedby': ariaDescribedBy,
	})

	const scope = useControlScope(name, controlProps.id)

	// A Field Label names each thumb together with the thumb label. The thumb
	// label then needs an element with an id, so it renders as a hidden span.
	const fieldLabelledBy = useControl()?.labelledBy

	const thumbName = (thumb: ThumbIndex) =>
		fieldLabelledBy
			? { 'aria-labelledby': `${fieldLabelledBy} ${scope.sub(`thumb-${thumb}-label`)}` }
			: { 'aria-label': labels[thumb] }

	const resolvedDisabled = controlProps.disabled === true

	const resolvedReadOnly = controlProps.readOnly === true

	const describedBy = controlProps['aria-describedby']

	const validation = invalidAttrs(controlProps.invalid)

	const trackRef = useRef<HTMLDivElement>(null)
	const loThumbRef = useRef<HTMLButtonElement>(null)
	const hiThumbRef = useRef<HTMLButtonElement>(null)

	// The widget has two thumbs and no native input. Focus that moves from one thumb to the
	// other stays in the widget, so only a blur to a node that is not a thumb marks the field.
	const handleThumbBlur = (event: FocusEvent<HTMLButtonElement>) => {
		const next = event.relatedTarget

		if (next !== null && (next === loThumbRef.current || next === hiThumbRef.current)) return

		setTouched()
	}

	// One tuple for both hooks, so the pair cannot drift between them.
	const thumbRefs: ThumbButtonRefs = [loThumbRef, hiThumbRef]

	// The field id is on the start thumb, because a `<button>` is labelable and the `<div>`
	// root is not. A label click sends a click to the button, but some browsers do not focus a
	// button. This handler focuses the start thumb, as a label click focuses the native input
	// of `Slider`. The focus does not change a value. A press captures the pointer on the root,
	// so the click of a press goes to the root and not to a thumb.
	const focusStartThumb = () => focusFromInput(loThumbRef.current)

	const overlap = allowCross ? 'swap' : 'clamp'

	const { ref: holdRef, ...pointer } = useRangePointer({
		min,
		max,
		step,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		current,
		trackRef,
		setRange,
		overlap,
		thumbRefs,
		onDragStart,
		onDragEnd,
	})

	const handleKeyDown = useRangeKeyboard({
		min,
		max,
		step,
		current,
		setRange,
		overlap,
		thumbRefs,
	})

	const lo = pct(current[0], min, max)
	const hi = pct(current[1], min, max)

	// Each thumb is bounded by the other: the start thumb runs from `min` to the
	// end value, and the end thumb from the start value to `max`.
	const slots = k({ color })

	const renderThumb = (thumb: ThumbIndex) => (
		<button
			ref={thumbRefs[thumb]}
			id={thumb === 0 ? scope.id : undefined}
			type="button"
			role="slider"
			tabIndex={resolvedDisabled ? -1 : 0}
			disabled={resolvedDisabled}
			aria-valuemin={thumb === 0 ? min : current[0]}
			aria-valuemax={thumb === 0 ? current[1] : max}
			aria-valuenow={current[thumb]}
			aria-valuetext={getValueText?.(current[thumb], thumb)}
			{...thumbName(thumb)}
			aria-describedby={describedBy}
			aria-readonly={ariaAttr(resolvedReadOnly)}
			{...validation}
			data-slot="slider-range-thumb"
			className={slots.thumb}
			style={{ insetInlineStart: `${thumb === 0 ? lo : hi}%` }}
			// A read-only thumb takes no value key, so the key does what it does on the page.
			onKeyDown={resolvedReadOnly ? undefined : handleKeyDown(thumb)}
			onBlur={handleThumbBlur}
			onClick={thumb === 0 ? focusStartThumb : undefined}
		/>
	)

	// A name of the pair needs a role that takes a name, so the two go together.
	const group =
		groupLabel || groupLabelledBy
			? { role: 'group', 'aria-label': groupLabel, 'aria-labelledby': groupLabelledBy }
			: undefined

	const rootRef = useComposedRefs(ref, holdRef)

	return (
		<div
			{...props}
			ref={rootRef}
			data-slot="slider-range"
			{...group}
			data-density={size}
			data-disabled={dataAttr(resolvedDisabled)}
			className={cn(slots.base, className)}
			style={style}
			// The drag runs after each consumer handler, also one that cancels the
			// event, so each drag start keeps exactly one end.
			onPointerDown={composeEventHandlers(onPointerDown, pointer.onPointerDown, ungated)}
			onPointerMove={composeEventHandlers(onPointerMove, pointer.onPointerMove, ungated)}
			onPointerUp={composeEventHandlers(onPointerUp, pointer.onPointerUp, ungated)}
			onPointerCancel={composeEventHandlers(onPointerCancel, pointer.onPointerCancel, ungated)}
			onLostPointerCapture={composeEventHandlers(
				onLostPointerCapture,
				pointer.onLostPointerCapture,
				ungated,
			)}
		>
			{/* Track */}
			<div ref={trackRef} data-slot="slider-range-track" className={slots.track}>
				{/* Filled range */}
				<div
					data-slot="slider-range-fill"
					className={slots.fill}
					style={{ insetInlineStart: `${lo}%`, insetInlineEnd: `${100 - hi}%` }}
				/>
			</div>

			{renderThumb(0)}
			{renderThumb(1)}

			{fieldLabelledBy && (
				<>
					<span id={scope.sub('thumb-0-label')} hidden>
						{labels[0]}
					</span>
					<span id={scope.sub('thumb-1-label')} hidden>
						{labels[1]}
					</span>
				</>
			)}
		</div>
	)
}
