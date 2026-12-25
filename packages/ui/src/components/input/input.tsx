'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { useFormResetSync } from '../../hooks/use-form-reset-sync'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useFormPrivateField } from '../../primitives/form/context'
import { useHeadlessSlots } from '../../primitives/headless/use-headless-slots'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import type { InputVariants, scale } from '../../recipes/kata/input'
import { k } from '../../recipes/kata/input'
import { hasContent } from '../../utilities/children'
import { resolveOption } from '../../utilities/resolve-option'
import type { ControlVariant } from '../control/context'
import { useControlAffixText } from '../control/use-control-affix-text'
import { useControlName } from '../control/use-control-name'
import { clearNativeInput } from './input-clear'
import { InputClearButton } from './input-clear-button'
import type { ClearableOptions } from './input-clearable'
import { InputFrame } from './input-frame'
import { useInputControl } from './use-input-control'

/** The defaults of `clearable`: the label comes from the intl catalog at render. */
const CLEAR_DEFAULTS: ClearableOptions = {}

/**
 * The types that take a placeholder. CSS hides the clear button on
 * `:placeholder-shown`, so only these types can show one.
 */
const PLACEHOLDER_TYPES = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number'])

/**
 * Moves the focus from the clear button to the input when the button has it.
 * CSS hides the button when the value empties, and React removes it when
 * `clearable` turns off. Then the focus goes to the input and not to <body>
 * (WCAG 2.4.3).
 */
function returnFocus(button: HTMLButtonElement | null, input: HTMLInputElement | null) {
	if (button && button.ownerDocument.activeElement === button) focusFromInput(input)
}

/**
 * The place of the clear button in the suffix: alone, before the suffix of the
 * caller, or none.
 */
function clearButtonPlacement(clear: boolean, suffixed: boolean) {
	if (!clear) return 'none'

	return suffixed ? 'first' : 'only'
}

/** Props for {@link Input}: `size`/`variant`, `prefix`/`suffix` affixes, the `clearable` feature, and `invalid` override atop native `<input>` attributes. */
export type InputProps = Omit<InputVariants, 'size' | 'variant'> & {
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the input a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * The surface of the control: `default` fills it, `outline` draws a border
	 * with no fill, `soft` fills it with a translucent wash and no border, and
	 * `bare` draws neither ({@link ControlVariant}). When the
	 * prop is unset, the input takes the variant of the enclosing Control.
	 * Without one, it takes the glass surface in a GlassProvider.
	 * @defaultValue `'default'`, or the variant of the enclosing Control.
	 */
	variant?: ControlVariant
	/**
	 * Content before the field, inside the control frame, such as an icon.
	 * Plain text, such as `'https://'`, also describes the input.
	 */
	prefix?: ReactNode
	/**
	 * Content after the field, inside the control frame, such as a unit. Plain
	 * text, such as `'kg'`, also describes the input.
	 */
	suffix?: ReactNode
	/**
	 * Shows a clear button in the suffix while the input holds a value. The
	 * button empties the value through a native `input` event, so `onChange`
	 * and a bound field see the clear as an edit. A disabled or read-only
	 * input shows no clear button, and neither does a type that takes no
	 * placeholder, such as `date`. The `label` option names the button, by
	 * default `'Clear'` in the language of the reader.
	 * @defaultValue false
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Ids of the elements that name the input, merged after the label of the
	 * enclosing Field. An `aria-labelledby` hides the native label, so the
	 * Field label joins it. In the name, it wins over `aria-label`.
	 */
	'aria-labelledby'?: string
	/** Controlled value. `undefined` leaves the input uncontrolled; `null` keeps it controlled with no current value (CONVENTIONS §7.3). */
	value?: ComponentProps<'input'>['value'] | null
	/**
	 * Fires on each edit with the text of the field. It is the value-first
	 * counterpart to `onChange`, and it fires after it. A clear by the clear
	 * button gives `''`.
	 */
	onValueChange?: (value: string) => void
} & Omit<ComponentProps<'input'>, 'size' | 'prefix' | 'value' | 'width'>

/**
 * A text field with an optional `prefix`, `suffix`, and clear button. Resolves
 * variant and invalid state from enclosing Control, Form, and GlassProvider
 * context. Under headless context, the input and its affixes render bare, with
 * no frame and no classes. The size takes the step of the nearest density scope
 * through stepped classes. An explicit `size` writes that scope on the frame.
 * Plain text in an affix has the text size of the input at each step.
 *
 * @remarks A string or a number in an affix describes the input through
 * `aria-describedby`. A screen reader in focus mode does not read the frame
 * around the field. An element in an affix, such as an icon, does not
 * describe the input.
 * Follows the §7.3 value contract and the resolution order
 * (explicit prop > bound field > internal state) owned by {@link useInputValue}.
 * `defaultValue` reaches the element only while the input is uncontrolled, so
 * a bound input ignores it (§7.2).
 * An explicit `invalid` sets the invalid state on or off. When `invalid` is
 * omitted, the state comes from the bound field and any ambient Control error.
 * The clear button of `clearable` comes before the `suffix`. CSS shows it while
 * the input holds a value (`:placeholder-shown`). Thus the server paints it.
 * It also follows a value that the browser restores or a form reset writes.
 * The selector needs a placeholder, so a clearable input with no placeholder
 * takes a placeholder of one space. A type with no placeholder, such as
 * `date`, shows no clear button. Under headless context the button has no
 * classes, so the styles of the caller hide it. The button keeps the focus in
 * the input. When the button hides or goes away while it has the focus, the
 * focus goes to the input.
 * @see {@link InputFrame}
 */
export function Input({
	className,
	type,
	variant,
	size,
	width,
	prefix,
	suffix,
	clearable = false,
	id,
	disabled,
	required,
	readOnly,
	autoComplete,
	invalid,
	name: nameProp,
	value,
	defaultValue,
	onChange,
	onValueChange,
	onBlur,
	placeholder,
	ref,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
	...rest
}: InputProps) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	useFormPrivateField(type === 'password' ? name : undefined)

	const field = useInputControl({
		id,
		name,
		autoComplete,
		disabled,
		required,
		readOnly,
		invalid,
		variant,
		value,
		defaultValue,
		onChange,
		onValueChange,
		onBlur,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedBy,
	})

	// The suffix id comes after the prefix id, so AT reads the affixes in the
	// order that they show.
	const suffixText = useControlAffixText(
		suffix,
		field.attrs['aria-describedby'],
		field.attrs.disabled,
	)

	const prefixText = useControlAffixText(prefix, suffixText.describedBy, field.attrs.disabled)

	const inputRef = useRef<HTMLInputElement>(null)

	const clearRef = useRef<HTMLButtonElement | null>(null)

	// A form reset can empty an uncontrolled value with no render, and it can
	// come from a script while the button has the focus.
	const resetRef = useFormResetSync(field.attrs.value === undefined, (input) => {
		if (input.value === '') returnFocus(clearRef.current, input)
	})

	const setRefs = useComposedRefs(inputRef, resetRef, ref)

	// The cleanup runs before React removes the button, so the button is still
	// the active element when it goes away with the focus, such as when
	// `clearable` turns off.
	const clearButtonRef = useCallback((button: HTMLButtonElement) => {
		clearRef.current = button

		return () => {
			returnFocus(button, inputRef.current)

			clearRef.current = null
		}
	}, [])

	// A controlled value can empty while the button has the focus.
	const emptied = field.attrs.value !== undefined && `${field.attrs.value}` === ''

	useLayoutEffect(() => {
		if (emptied) returnFocus(clearRef.current, inputRef.current)
	}, [emptied])

	const editable = !field.attrs.disabled && !field.attrs.readOnly

	const clear =
		editable && PLACEHOLDER_TYPES.has(type ?? 'text')
			? resolveOption(clearable, CLEAR_DEFAULTS)
			: false

	const slots = useHeadlessSlots(k, {
		variant: field.variant,
		affixed: hasContent(prefix) || Boolean(clear) || hasContent(suffix),
		width,
		clearButton: clearButtonPlacement(Boolean(clear), hasContent(suffix)),
	})

	const clearButton = clear ? (
		<InputClearButton
			ref={clearButtonRef}
			label={clear.label ?? intl.formatMessage(intlMessages.clear)}
			className={slots.clear}
			// Keep the focus in the input, so that no blur runs before the clear.
			onMouseDown={(event) => event.preventDefault()}
			onClick={() => clearNativeInput(inputRef.current)}
		/>
	) : undefined

	const frameSuffix =
		clearButton && hasContent(suffix) ? (
			<>
				{clearButton}
				{suffixText.node}
			</>
		) : (
			(clearButton ?? suffixText.node)
		)

	const inputEl = (
		<input
			ref={setRefs}
			data-slot="input"
			type={type}
			// CSS shows the clear button while the input holds a value
			// (`:placeholder-shown`), and that needs a placeholder.
			placeholder={clear && !placeholder ? ' ' : placeholder}
			{...rest}
			{...field.attrs}
			aria-describedby={prefixText.describedBy}
			className={cn(slots.field, className)}
		/>
	)

	return (
		<InputFrame
			input={inputEl}
			prefix={prefixText.node}
			suffix={frameSuffix}
			slots={slots}
			density={size}
		/>
	)
}
