'use client'

import type { ChangeEvent } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { InputProps } from 'ui/input'
import { Input } from 'ui/input'
import { useFormField } from 'ui/modules/form'

type CodeInputProps = Pick<
	InputProps,
	'autoCapitalize' | 'autoComplete' | 'autoFocus' | 'inputMode' | 'spellCheck'
> & {
	/**
	 * Submits the form when a paste or an autofill gives the six digits. Turn it
	 * off for a code of another form, such as a recovery code.
	 * @defaultValue true
	 */
	autoSubmit?: boolean
}

/** Takes the spaces out of a code, as in `123 456`. */
const withoutSpaces = (text: string) => text.replace(/\s/g, '')

/** Whether one key can make `next` from `prev`: a digit put in or over a selection, or a deletion. */
function isOneKeyEdit(prev: string, next: string) {
	// One key adds at most one character. In a longer text, the start and the end can overlap in `prev`.
	if (next.length > prev.length + 1) return false

	return [...next].some(
		(_, index) => prev.startsWith(next.slice(0, index)) && prev.endsWith(next.slice(index + 1)),
	)
}

/**
 * Input of the `code` field of a form, for a six-digit code from an email or an
 * authenticator app.
 *
 * @internal
 * @remarks
 * A paste or an autofill that gives the six digits submits the form. Typed digits
 * do not, so the user can correct a refused code, and then submits with the button
 * or Enter. A browser does not name an autofill in its `input` event, so the field
 * finds one as an edit that no single key can make. An undo, a redo, and the text
 * from before the hydration do not submit, because the user can have typed it.
 */
export function CodeInput({ autoSubmit = true, ...props }: CodeInputProps) {
	const value = String(useFormField('code')?.value ?? '')

	const inputRef = useRef<HTMLInputElement>(null)

	// The text from before the hydration. The form repeats it as one edit.
	const earlyText = useRef('')

	useLayoutEffect(() => {
		earlyText.current = inputRef.current?.value ?? ''
	}, [])

	function handleChange({ target, nativeEvent }: ChangeEvent<HTMLInputElement>) {
		const early = target.value === earlyText.current

		earlyText.current = ''

		const code = withoutSpaces(target.value)

		if (!autoSubmit || early || !/^\d{6}$/.test(code)) return

		const { inputType } = nativeEvent as InputEvent

		if (inputType === 'historyUndo' || inputType === 'historyRedo') return

		if (inputType !== 'insertFromPaste' && isOneKeyEdit(withoutSpaces(value), code)) return

		// The form stores the value after this handler, and a submit reads that value.
		queueMicrotask(() => target.form?.requestSubmit())
	}

	return (
		<Input
			inputMode="numeric"
			autoComplete="one-time-code"
			{...props}
			ref={inputRef}
			onChange={handleChange}
		/>
	)
}
