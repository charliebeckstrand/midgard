'use client'

import type { ChangeEvent, ReactNode } from 'react'
import { useState } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useIntl } from '../../primitives/intl/context'
import { formatIntlDatePattern } from '../../primitives/intl/intl-date-pattern'
import { isWindowBlur } from '../../utilities/is-window-blur'
import type { FieldValidity } from '../control/types'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlTypedVerdict } from '../control/use-control-typed-verdict'
import type { InputProps } from '../input'
import { Input } from '../input'
import { creditCardMessages, invalidExpiryMessage } from './credit-card-input-messages'
import {
	EXPIRY_PATTERN,
	cardDigits,
	formatExpiry,
	validateCardExpiry,
} from './credit-card-input-utilities'
import { useCreditCardInputField } from './use-credit-card-input-field'

/**
 * Masks the digits of a change into "MM/YY" with no pad of a one-digit month.
 * The text has no separator, so {@link formatExpiry} adds no zero.
 */
const maskExpiry = (raw: string) => formatExpiry(cardDigits(raw))

/**
 * Gives the text of an expiry change that the mask alone gets wrong, from the
 * kind of edit. Gives `undefined` for all other changes.
 *
 * The mask adds a deleted trailing "/" again. Thus a backward delete of the
 * "/" deletes the digit before it too, and a forward delete or a cut of it
 * changes nothing.
 *
 * The pad of a one-digit month adds a digit that the caret restore does not
 * count. Thus only an insertion at the end of the text gets the pad. The value
 * swap then puts the caret at the end. A deletion never gets the pad.
 */
function resolveEdit(event: ChangeEvent<HTMLInputElement>, held: string): string | undefined {
	const raw = event.target.value

	const { nativeEvent } = event

	// A synthetic change event has no `inputType`. It counts as an insertion.
	const inputType =
		'inputType' in nativeEvent && typeof nativeEvent.inputType === 'string'
			? nativeEvent.inputType
			: ''

	if (inputType.endsWith('Backward') && held.endsWith('/') && raw === held.slice(0, -1)) {
		return raw.slice(0, -1)
	}

	if (inputType !== '' && !inputType.startsWith('insert')) return undefined

	if ((event.target.selectionStart ?? raw.length) < raw.length) return undefined

	const padded = formatExpiry(raw)

	return padded === maskExpiry(raw) ? undefined : padded
}

/** Props for {@link CreditCardInputExpiry}; extends Input minus the masked value and change slots. */
export type CreditCardInputExpiryProps = Omit<
	InputProps,
	'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange' | 'onValueChange' | 'invalid'
> & {
	/** Controlled text. `undefined` leaves the field uncontrolled; `null` keeps it controlled and empty (CONVENTIONS §7.3). */
	value?: string | null
	/** Initial text when uncontrolled and not form-bound. */
	defaultValue?: string
	/**
	 * Forces the invalid state. When omitted, the typed entry, the bound form field, and the enclosing Control set it.
	 * @defaultValue `false`, or `true` while the typed entry is not a valid expiry. A form error or an `error` severity of the enclosing Control also sets it.
	 */
	invalid?: boolean
	/**
	 * The placeholder of the expiry field.
	 * @defaultValue `'MM/YY'`, with the letters in the language of the reader.
	 */
	placeholder?: string
	/** Fires when the value changes, with the new `MM/YY` text. */
	onValueChange?: (value: string) => void
	/** Fires when the value changes, with the expiry's month-range + not-in-past verdict. */
	onValidityChange?: (validity: FieldValidity) => void
	/**
	 * Error message shown while the typed entry is invalid, as an error
	 * `<Message>` with an id of its own, wired into the `aria-describedby` of the
	 * input, also outside a Field. Pass `null` (or `false`) to suppress it and
	 * supply your own.
	 *
	 * @defaultValue `'Enter a valid expiration date (MM/YY).'`, in the language of the reader.
	 */
	invalidMessage?: ReactNode
}

/**
 * Numeric Input for a card expiry that masks digits into "MM/YY", auto-inserting
 * the slash and handling backspace across it. Emits the month-range + not-in-past
 * verdict through `onValidityChange`. Marks itself invalid, and renders the
 * `invalidMessage`, when a complete entry can't be valid (a bad month or a past
 * date). It does the same when blur leaves a partial entry behind, but not on a
 * blur of the window, such as a change of the browser tab. A value from
 * outside, such as a form reset, clears that mark. An entry with the mark makes
 * the enclosing `Form` refuse a submit. Sets `autoComplete="cc-exp"`
 * and defaults an "Expiration date" aria-label, in the language of the reader,
 * yielding to a Field `<Label>` or a native `<label>`.
 *
 * @see {@link CreditCardInput}
 */
export function CreditCardInputExpiry({
	value,
	defaultValue,
	placeholder,
	onValueChange,
	onValidityChange,
	invalidMessage: invalidMessageProp,
	invalid,
	name: nameProp,
	onBlur,
	ref,
	'aria-label': ariaLabel,
	'aria-describedby': ariaDescribedBy,
	...props
}: CreditCardInputExpiryProps) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const defaultMessage = intl.formatMessage(invalidExpiryMessage, {
		format: formatIntlDatePattern(intl, EXPIRY_PATTERN),
	})

	// Only an absent message takes the default; `null`/`false` suppress it.
	const invalidMessage = invalidMessageProp === undefined ? defaultMessage : invalidMessageProp

	const control = useControlProps({ disabled: props.disabled })

	const verdict = useControlTypedVerdict({
		describedBy: ariaDescribedBy,
		message: invalidMessage,
		unread: {
			name,
			issue: typeof invalidMessage === 'string' ? invalidMessage : defaultMessage,
			// The field holds the text itself, so a rule can judge it.
			dropped: false,
			disabled: control.disabled,
		},
		// Runs after the render, so it reads the value that cleared the verdict.
		reportCleared: () => {
			onValidityChange?.(validateCardExpiry(maskedValue))
		},
	})

	const {
		ref: maskedRef,
		value: maskedValue,
		setValue: setMaskedValue,
		onChange: onMaskedChange,
		onBlur: onFieldBlur,
		ariaLabel: label,
	} = useCreditCardInputField({
		fallbackLabel: intl.formatMessage(creditCardMessages.expiry),
		ariaLabel,
		ref,
		name,
		// The mask adds no pad. A value from outside gets the pad here, and a
		// change gets it from `resolveEdit`.
		value: typeof value === 'string' ? formatExpiry(value) : value,
		defaultValue: defaultValue === undefined ? undefined : formatExpiry(defaultValue),
		onValueChange,
		format: maskExpiry,
		onBlur,
	})

	// Last text this field typed. Tells a value from outside (a form reset, a
	// controlled change) apart from the echo of a keystroke.
	const [typed, setTyped] = useState(maskedValue)

	const [known, setKnown] = useState(maskedValue)

	if (known !== maskedValue) {
		setKnown(maskedValue)

		if (verdict.invalid && maskedValue !== typed) verdict.clear()
	}

	// Reports validity and, mirroring DateInput, flags only a complete entry
	// that isn't valid; a still-growing one stays unmarked until blur.
	const report = (next: string) => {
		const validity = validateCardExpiry(next)

		setTyped(next)

		onValidityChange?.(validity)

		verdict.setInvalid(next.length === EXPIRY_PATTERN.length && !validity.isValid)
	}

	return (
		<>
			<Input
				ref={maskedRef}
				data-slot="credit-card-input-expiry"
				type="text"
				inputMode="numeric"
				autoComplete="cc-exp"
				aria-label={label}
				placeholder={placeholder ?? formatIntlDatePattern(intl, EXPIRY_PATTERN)}
				invalid={invalid ?? (verdict.invalid || undefined)}
				name={name}
				value={maskedValue}
				{...props}
				aria-describedby={verdict.describedBy}
				// The masking wiring sits after the spread, so a stray `onChange`
				// does not replace it. The touched mark and the verdict run
				// whatever the caller does (CONVENTIONS.md §3.9).
				onBlur={composeEventHandlers(
					onFieldBlur,
					(event) => {
						if (isWindowBlur(event)) return

						// A partial or impossible entry left on blur reads invalid; an empty
						// field doesn't (that's a required-field concern, not a format one).
						verdict.setInvalid(maskedValue !== '' && !validateCardExpiry(maskedValue).isValid)
					},
					{ checkForDefaultPrevented: false },
				)}
				onChange={(event) => {
					const next = resolveEdit(event, maskedValue)

					if (next !== undefined) {
						setMaskedValue(next)

						report(next)

						return
					}

					onMaskedChange(event)

					report(maskExpiry(event.target.value))
				}}
			/>

			{/* Visible feedback gated on the component's own detection, not the
			    external `invalid` prop. The input's aria-invalid comes from the
			    `invalid` prop above, never from this Message. */}
			{verdict.message}
		</>
	)
}
