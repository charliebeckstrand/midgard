'use client'

import { useComposedRefs } from 'motion/react'
import { useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useFormattedInput } from '../../hooks/use-formatted-input'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useLocale } from '../../providers/locale/context'
import type { CurrencyText } from '../../server/currency-text'
import { clamp } from '../../utilities/clamp'
import { isComposing } from '../../utilities/is-composing'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { useControlName } from '../control/use-control-name'
import type { InputProps } from '../input'
import { Input } from '../input'
import {
	formatEditing,
	isMeaningful,
	keepsMinusSign,
	parseEditing,
	serverCurrencyText,
} from './currency-input-utilities'
import { useCurrencyInputFormatting } from './use-currency-input-formatting'

/** Props for {@link CurrencyInput}: {@link InputProps} with a numeric value, a number-valued change callback, and `currency`/`locale`/`precision` formatting controls. */
export type CurrencyInputProps = Omit<
	InputProps,
	'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange' | 'onValueChange' | 'min' | 'max'
> & {
	/**
	 * The value of a controlled field.
	 *
	 * @remarks
	 * While the field has focus, it shows the typed text. When `value` changes to
	 * a number that the text does not hold, the field shows `value`. A parent
	 * that keeps the same `value` after an edit does not replace the text,
	 * because the field sees no change. The field then shows the typed text until
	 * it loses focus, and after that it shows `value`. For example, a parent that
	 * holds the value at 100 or less shows "1,000" while the user types 1000. The
	 * field shows "100.00" after blur.
	 */
	value?: number | null
	/** Initial amount when uncontrolled and not form-bound. */
	defaultValue?: number
	/** Fires when the amount changes, with the parsed number. */
	onValueChange?: (value: number | null) => void
	/** ISO 4217 currency code. Falls back to `<LocaleProvider currency>`, then `USD`. */
	currency?: string
	/**
	 * BCP 47 locale tag. Falls back to `<LocaleProvider locale>`, then the runtime default.
	 *
	 * @remarks The runtime default is the default of the side that renders. It
	 * sets the symbol, the slot of the symbol, and the separators. The server and
	 * the browser can have different defaults. On a page that renders on a
	 * server, set `locale` or a `<LocaleProvider>`, so the two sides agree.
	 */
	locale?: string
	/**
	 * The affix that a server wrote for the field, from `formatCurrencyText` in
	 * `ui/server`. While it is for the currency and the locale of the field, the
	 * field shows its symbol in its slot from the first paint, and the browser
	 * does not write the symbol again. Give it on a page that renders on a
	 * server, such as `formatCurrencyText('USD', 'en-CA')` for a field with
	 * `currency="USD"` and `locale="en-CA"`.
	 */
	currencyText?: CurrencyText
	/** Override the number of fraction digits. When omitted, uses the currency's standard fraction digits. */
	precision?: number
	/**
	 * The lowest amount. A commit on blur or `Enter` clamps to it. A `min` of
	 * zero or more asks for a decimal keypad, and it removes a typed minus sign
	 * from a text with no sign. The sign of a negative amount from outside stays
	 * in the text until the commit. A `min` below zero keeps the minus sign,
	 * and a phone shows its text keyboard, because the decimal keypad has no
	 * minus key.
	 * @defaultValue 0
	 */
	min?: number
	/** The highest amount. A commit on blur or `Enter` clamps to it. Omit it for no upper limit. */
	max?: number
}

/**
 * A number field that shows its value as currency in the locale of the reader.
 * Emits a `number` via `onValueChange` while displaying grouped digits and the
 * currency symbol, and binds to an enclosing Form field by `name`. Resolves
 * `currency` and `locale` from props, then `<LocaleProvider>`, then runtime
 * defaults.
 *
 * @remarks Holds a raw editing buffer once typing begins, and falls back to the
 * display formatter once the buffer clears on blur or `Enter`. A value from outside that
 * differs from the buffer's value also clears the buffer, while the field has
 * focus. The buffer formats digits
 * down to grouped output on every keystroke through {@link useFormattedInput},
 * which restores the caret to the typed character across separator insertion. The symbol
 * renders in the `prefix` or `suffix` slot per the locale's symbol position; a
 * caller-supplied `prefix`/`suffix` wins. The symbol describes the input
 * (`aria-describedby`), so a screen reader reads the currency with the value.
 * A `currencyText` from `formatCurrencyText` in `ui/server` gives the symbol
 * and its slot from the first paint, so a browser with other currency data
 * does not change the affix at hydration.
 * A blur of the window, such as a change of the browser tab, keeps the buffer.
 * `Enter` commits the buffer as blur does, and the field keeps focus. The
 * default action of `Enter` stays, so it submits an enclosing form. Group and
 * decimal separators are pinned to the resolved locale via Intl and digits to
 * ASCII (`numberingSystem: 'latn'`), so native-digit locales are normalized.
 * A typed decimal digit in the Basic Multilingual Plane, such as `٤` or `４`,
 * becomes its ASCII digit.
 * See {@link useCurrencyInputFormatting} for the Intl caveats.
 *
 * A decimal keypad follows the region of the device, so it can offer only the
 * other mark, such as "," in an en-US field. Only an other mark that the user
 * typed or pasted can be the decimal. A group mark that the field wrote stays a
 * group mark, also after a deletion: "1,234" and then Backspace gives 123. The
 * field reads a typed mark as the decimal only when all of these conditions
 * are true:
 *
 * - The text has no locale decimal.
 * - The typed mark is the last mark.
 * - One or more digits follow it, and not more than the fraction digits of the
 *   currency or `precision`.
 * - When the other mark is also the locale group, two digits or fewer follow it.
 *
 * Else it is a group mark, so "1,234" that the user types in an en-US field
 * gives 1234. The text keeps the typed mark, so a later digit can change it to
 * a group mark. After blur, the display writes the locale decimal.
 *
 * The field takes a negative amount only when `min` is below zero, because the
 * decimal keypad has no minus key. The rule is the same as in
 * {@link NumberInput}, but here `min` is 0 by default.
 * @see {@link Input}
 * @see {@link NumberInput}
 * @see {@link useCurrencyInputFormatting}
 */
export function CurrencyInput({
	value,
	defaultValue,
	onValueChange,
	currency,
	locale,
	currencyText,
	precision,
	min = 0,
	max,
	prefix,
	suffix,
	onBlur,
	onKeyDown,
	name: nameProp,
	className,
	ref,
	'aria-describedby': ariaDescribedBy,
	...props
}: CurrencyInputProps) {
	const name = useControlName(nameProp)

	const ambient = useLocale()

	const resolvedCurrency = currency ?? ambient.currency ?? 'USD'

	const resolvedLocale = locale ?? ambient.locale

	const [editingText, setEditingText] = useState<string | null>(null)

	const {
		value: amount,
		resetRef,
		setValue: setAmount,
		setTouched,
	} = useFormValue<number>(name, {
		value,
		defaultValue,
		onValueChange,
		// A reset to the same amount does not end the buffer below, so end it here.
		onReset: () => setEditingText(null),
	})

	const formatting = useCurrencyInputFormatting({
		currency: resolvedCurrency,
		locale: resolvedLocale,
		precision,
	})

	const { displayFormatter, group, decimal, maxFractionDigits } = formatting

	// The affix of the server wins over the affix of the browser, so the
	// hydration render writes the text of the server HTML.
	const { symbol, symbolIsPrefix } =
		serverCurrencyText(currencyText, resolvedCurrency, resolvedLocale) ?? formatting

	const parse = (editing: string) => parseEditing(editing, group, decimal, maxFractionDigits)

	const signed = min < 0

	// A new value that the buffer does not hold came from outside (a controlled
	// parent, a form reset), so the buffer ends and the field shows that value.
	// The field keeps focus. The check runs only when the value changes: a bound
	// form field can take one render longer than the buffer to change.
	const [heldAmount, setHeldAmount] = useState(amount)

	if (heldAmount !== amount) {
		setHeldAmount(amount)

		if (editingText !== null && parse(editingText) !== (amount ?? undefined)) {
			setEditingText(null)
		}
	}

	const text = editingText ?? (amount === undefined ? '' : displayFormatter.format(amount))

	// The symbol goes in the slot that the locale puts it in. A slot from the
	// caller wins, `null` included. Input describes the field with the text.
	const symbolSlot = symbolIsPrefix ? prefix : suffix

	const symbolAffix = symbolSlot === undefined ? symbol : symbolSlot

	const joinedRef = useComposedRefs(resetRef, ref)

	// Ends the editing buffer: the parsed amount goes to the value, and the field
	// shows the display text. Blur and Enter both commit.
	const commitBuffer = () => {
		if (editingText === null) return

		const typed = parse(editingText)

		const parsed =
			typed === undefined ? undefined : clamp(typed, min, max ?? Number.POSITIVE_INFINITY)

		if (parsed !== amount) setAmount(parsed)

		setEditingText(null)
	}

	const keepsSign = keepsMinusSign(min, text)

	// `atEnd: 'jump'`: the formatter pads `.` to `0.`, so a restore at the end would
	// put the next digit in the integer part (`.5` to `5.`). `text` is the text
	// before the edit. The format compares the edit with it to find the other
	// mark that the user typed.
	const { ref: setRefs, reformat } = useFormattedInput({
		format: (raw) =>
			formatEditing(raw, resolvedLocale, decimal, maxFractionDigits, text, keepsSign),
		meaningful: (char, index, edited) =>
			isMeaningful(char, index, edited, group, decimal, maxFractionDigits, text, keepsSign),
		atEnd: 'jump',
		ref: joinedRef,
	})

	return (
		<Input
			ref={setRefs}
			data-slot="currency-input"
			type="text"
			// The decimal keypad of a phone has no minus key, so only a field
			// that cannot go below zero takes it.
			inputMode={signed ? undefined : 'decimal'}
			prefix={symbolIsPrefix ? symbolAffix : prefix}
			suffix={symbolIsPrefix ? suffix : symbolAffix}
			aria-describedby={ariaDescribedBy}
			className={cn('tabular-nums', className)}
			name={name}
			value={text}
			onKeyDown={composeEventHandlers(onKeyDown, (event) => {
				// Enter commits and keeps the focus in the field (WCAG 2.4.3). Its
				// default action stays, so a form submits as from any other field.
				// An Enter that confirms an input-method candidate does not commit.
				if (event.key === 'Enter' && !isComposing(event)) commitBuffer()
			})}
			// The commit and the touched mark run whatever the caller does
			// (CONVENTIONS.md §3.9).
			onBlur={composeEventHandlers(
				onBlur,
				(event) => {
					if (!isWindowBlur(event)) commitBuffer()

					setTouched()
				},
				{ checkForDefaultPrevented: false },
			)}
			{...props}
			// The formatting wiring sits after the spread, so a stray `onChange`
			// does not replace it (CONVENTIONS.md §3.9).
			onChange={(event) => {
				const formatted = reformat(event)

				setEditingText(formatted)

				const parsed = parse(formatted)

				// Guard like the blur path: a keystroke that changes the text but
				// not the number (a trailing separator, a digit past `precision`)
				// must not re-emit the value it already holds.
				if (parsed !== amount) setAmount(parsed)
			}}
		/>
	)
}
