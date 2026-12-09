'use client'

import type { ComponentProps, Ref } from 'react'
import { useCallback, useId } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage, defineMessages, intlMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/signature-pad'
import { clamp } from '../../utilities/clamp'
import { resolveOption } from '../../utilities/resolve-option'
import { Button } from '../button'
import { useControl } from '../control/context'
import type { ClearableOptions } from '../input/input-clearable'
import type { SignaturePadHandle } from './use-signature-pad-state'
import { useSignaturePadState } from './use-signature-pad-state'

const messages = defineMessages({
	placeholder: {
		id: 'ui.signaturePad.placeholder',
		defaultMessage: 'Sign here',
		description: 'The text over an empty signature pad that asks the reader to draw a signature.',
	},
	label: {
		id: 'ui.signaturePad.label',
		defaultMessage: 'Signature',
		description: 'The name of the canvas of a signature pad, when no label names it.',
	},
	emptyState: {
		id: 'ui.signaturePad.emptyState',
		defaultMessage: 'empty',
		description:
			'Added to the name of a signature pad with no signature on it, after the label of its field, as in "Witness signature empty".',
	},
	clear: {
		id: 'ui.signaturePad.clear',
		defaultMessage: 'Clear signature',
		description: 'The name of the button that erases the signature on the pad.',
	},
})

/**
 * The range of `strokeWidth`. The `@minimum` and `@maximum` tags of the prop
 * give the same numbers to the docs.
 * @internal
 */
const STROKE_WIDTH = { min: 1, max: 6 } as const

/** The name of an empty pad, such as "Signature, empty". */
const emptyMessage = defineMessage<{ name: string }>({
	id: 'ui.signaturePad.empty',
	defaultMessage: '{name}, empty',
	description:
		'The name of a signature pad with no signature on it. The name is the name of the pad, such as "Signature".',
})

export type { SignaturePadHandle }

/**
 * Props for {@link SignaturePad}; controls the bound field value, stroke styling, the stroke bracket, and the optional clear affordance.
 * The root `<div>` takes the rest. The `aria-label` names the canvas, and the
 * `ref` takes the imperative handle, not the element.
 *
 * @see {@link SignaturePadHandle} for the imperative `ref` API.
 */
export type SignaturePadProps = Omit<
	ComponentProps<'div'>,
	'ref' | 'children' | 'defaultValue' | 'placeholder' | 'aria-label'
> & {
	/** Binds the data-URL signature to an enclosing Form field. `Form.defaultValues` must seed `string | null`. */
	name?: string
	/** Controlled value: a data URL, or `null` / `undefined` when empty. */
	value?: string | null
	/** Initial value when uncontrolled. */
	defaultValue?: string | null
	/** Fires when a stroke ends. Receives the signature as a data URL, or `null` when cleared. */
	onValueChange?: (value: string | null) => void
	/**
	 * Fires when a stroke starts, after the pad accepts the press.
	 *
	 * `onValueChange` reports the end of a stroke, and nothing reports the start.
	 * The two together bracket the gesture. Use this callback to mark the field
	 * dirty as the pen lands. It can also hold a save while the user signs. A press
	 * that the pad refuses fires nothing. That covers a disabled or read-only pad,
	 * a non-primary mouse button, a point outside the canvas, and a canvas with no
	 * 2D context. All of them return before the stroke starts.
	 */
	onDrawStart?: () => void
	/**
	 * Disables the pad.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Shows the signature and takes no stroke.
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
	 * Placeholder rendered over an empty pad. A disabled or read-only pad
	 * hides it, because the pad takes no stroke.
	 *
	 * @defaultValue `'Sign here'`, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * Stroke color, as any CSS color the canvas context accepts.
	 *
	 * @defaultValue the pad's own computed `color`, a dark ink on the pad's
	 * white surface in both the light and the dark theme.
	 */
	strokeColor?: string
	/**
	 * Stroke width in CSS pixels, held between 1 and 6. A thicker stroke fills
	 * the small loops of a signature.
	 *
	 * @minimum 1
	 * @maximum 6
	 * @defaultValue 2
	 */
	strokeWidth?: number
	/**
	 * Renders the built-in clear button. The `label` option gives the accessible
	 * name of the button, by default `'Clear signature'` in the language of the
	 * reader. The visible text stays "Clear", so start the name with that word
	 * for a reader who speaks to the page (WCAG 2.5.3).
	 *
	 * @defaultValue true
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Accessible name for the canvas. While no stroke is present, the name says
	 * that the pad is empty, as in "Signature, empty". Without it, the Label of
	 * the enclosing Field names the canvas, and with no Label the name is the
	 * default.
	 *
	 * @defaultValue `'Signature'`, in the language of the reader.
	 */
	'aria-label'?: string
	/** The imperative handle: `clear`, `isEmpty`, and `toDataURL` (`SignaturePadHandle`). */
	ref?: Ref<SignaturePadHandle>
}

/**
 * A canvas that records a signature that the reader draws with a pointer. It
 * emits a data URL when a stroke ends and stays sized to its container under
 * devicePixelRatio.
 *
 * A drawn signature needs a pointer, and the canvas is not in the tab order.
 * Thus a form that requires a signature must also give a way to sign with
 * the keyboard, such as a field for a typed name (WCAG 2.1.1). The "In a
 * form" example of the docs shows one.
 *
 * @remarks
 * Backs the controlled triad and an enclosing `<Form>`/`<Control>` field. A
 * `name` binds the data URL to the form store. The ambient `<Control>` cascade
 * applies as `useControlProps` resolves it. An explicit `disabled` or
 * `readOnly` wins over the Control's. The validation ring and the description
 * ids go onto the canvas (`role="img"`). The Label of an enclosing Field
 * names the canvas through `aria-labelledby`, unless an `aria-label` is given.
 * On clear, focus moves to the canvas as the clear button unmounts
 * (WCAG 2.4.3), and the pad shows a focus ring while the canvas has the
 * keyboard focus. A `value` paints as an image under the canvas in the server
 * markup and the first render, until the canvas paints it, so the pad does not
 * show blank while the value decodes. The backing store is
 * `string | null`; `undefined` is never emitted. The pad puts no value in a
 * native form, so a native form reset does not clear it. The reset of a
 * `<Form>` sets a bound pad back to the default of its field.
 *
 * @see {@link SignaturePadProps}
 * @see {@link SignaturePadHandle}
 */
export function SignaturePad({
	name,
	value,
	defaultValue,
	onValueChange,
	onDrawStart,
	disabled,
	readOnly,
	invalid,
	placeholder: placeholderProp,
	strokeColor,
	strokeWidth: rawStrokeWidth = 2,
	clearable = true,
	'aria-label': ariaLabelProp,
	ref,
	className,
	...props
}: SignaturePadProps) {
	const intl = useIntl()

	const clearButton = resolveOption(clearable, { label: intl.formatMessage(messages.clear) })

	const placeholder = placeholderProp ?? intl.formatMessage(messages.placeholder)

	const ariaLabel = ariaLabelProp ?? intl.formatMessage(messages.label)

	const control = useControl()

	// A Field Label names the canvas, as a `<label for>` cannot name a
	// `<canvas>`. An `aria-label` from the caller wins over it.
	const labelledBy = ariaLabelProp === undefined ? control?.labelledBy : undefined

	const emptyId = useId()

	const strokeWidth = clamp(rawStrokeWidth, STROKE_WIDTH.min, STROKE_WIDTH.max)

	// The state resolves the Control cascade: the canvas takes the field's
	// validity and description/error ids, and an ambient disabled or read-only
	// Control stops drawing unless an explicit prop says otherwise.
	const {
		id,
		containerRef,
		canvasRef,
		empty,
		pendingValue,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		describedBy,
		validation,
		press,
		clear,
	} = useSignaturePadState({
		name,
		value,
		defaultValue,
		onValueChange,
		onDrawStart,
		disabled,
		readOnly,
		invalid,
		strokeColor,
		strokeWidth,
		ref,
	})

	const handleClear = useCallback(() => {
		clear()

		// Moves focus to the canvas once the clear button unmounts (WCAG 2.4.3).
		focusFromInput(canvasRef.current)
	}, [clear, canvasRef])

	return (
		<div
			data-slot="signature-pad"
			{...props}
			ref={containerRef}
			data-empty={dataAttr(empty)}
			data-disabled={dataAttr(resolvedDisabled)}
			data-readonly={dataAttr(resolvedReadOnly)}
			className={cn(k().base, className)}
		>
			{pendingValue && (
				// The same box as the canvas, and the same stretch as the paint of the
				// canvas, so the swap to the canvas paints the same pixels.
				<img
					data-slot="signature-pad-value"
					src={pendingValue}
					alt=""
					draggable={false}
					className={k().value}
				/>
			)}
			<canvas
				id={id}
				ref={canvasRef}
				data-slot="signature-pad-canvas"
				// `role="img"` makes the `aria-label` perceivable; a bare `<canvas>`
				// has no implicit role. Empty state rides the name (`, empty`);
				// disabled/read-only is conveyed via `aria-disabled` below.
				role="img"
				aria-label={empty ? intl.formatMessage(emptyMessage, { name: ariaLabel }) : ariaLabel}
				// The hidden empty state follows the Label in the name, as in
				// "Witness signature empty".
				aria-labelledby={labelledBy && (empty ? `${labelledBy} ${emptyId}` : labelledBy)}
				aria-describedby={describedBy}
				aria-disabled={ariaAttr(resolvedDisabled || resolvedReadOnly)}
				// Programmatically focusable (not in the tab order); receives focus
				// when the clear button unmounts.
				tabIndex={-1}
				// A Form field error (from `name`) or an ambient error severity marks
				// it invalid; otherwise a warning or success severity shows.
				{...validation}
				// A disabled pad refuses input; a read-only pad only shows its value.
				className={cn(
					k().canvas,
					resolvedDisabled ? 'cursor-not-allowed' : resolvedReadOnly && 'cursor-default',
				)}
				onPointerDown={press.onPointerDown}
				onPointerMove={press.onPointerMove}
				onPointerUp={press.onPointerUp}
				onPointerCancel={press.onPointerCancel}
				onLostPointerCapture={press.onLostPointerCapture}
			/>
			{labelledBy && empty && (
				<span id={emptyId} hidden>
					{intl.formatMessage(messages.emptyState)}
				</span>
			)}
			{empty && !resolvedDisabled && !resolvedReadOnly && (
				<div data-slot="signature-pad-placeholder" className={k().placeholder}>
					{placeholder}
				</div>
			)}
			{clearButton && !resolvedDisabled && !resolvedReadOnly && !empty && (
				<div data-slot="signature-pad-actions" className={k().actions}>
					<Button
						type="button"
						size="sm"
						color="amber"
						data-slot="signature-pad-clear"
						aria-label={clearButton.label}
						onPointerDown={(event) => {
							event.stopPropagation()
						}}
						onClick={handleClear}
					>
						{intl.formatMessage(intlMessages.clear)}
					</Button>
				</div>
			)}
		</div>
	)
}
