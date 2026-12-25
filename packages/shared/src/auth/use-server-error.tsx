'use client'

import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { ErrorAlert } from './error-alert'

/**
 * Error state of an auth page that is not about one field, where `FormError`
 * cannot show the error. A page with a `Form` returns `{ formError }` from
 * `onSubmit`, or calls `setFormError` of the form actions, and shows the error
 * with `FormError`.
 *
 * @internal
 * @remarks
 * Three forms keep this hook. The email check has no form. The second step and the
 * confirmation of a sign-in each keep one alert for a passkey check and a form,
 * and the alert is outside the form. When the user changes the type of code, the code form resets, and
 * the reset clears the error state of the form.
 *
 * @returns The alert to render, or `null` without an error, and the setter.
 * An empty message clears the error. When the user dismisses the alert, the
 * hook clears the error, so that the next error shows the alert again.
 *
 * The setter keeps the element that has the focus when it sets a message, such
 * as the button that started the request. When the user dismisses the alert,
 * the focus goes back to that element. When no element has the focus, the
 * setter keeps no element, and the focus falls to the document body.
 */
export function useServerError(): [alert: ReactNode, setError: (message: string) => void] {
	const [error, setError] = useState('')

	const returnFocusTo = useRef<HTMLElement | null>(null)

	function show(message: string) {
		if (message) {
			const active = document.activeElement

			returnFocusTo.current =
				active instanceof HTMLElement && active !== document.body ? active : null
		}

		setError(message)
	}

	const alert = error ? (
		<ErrorAlert onDismiss={() => setError('')} returnFocusTo={returnFocusTo}>
			{error}
		</ErrorAlert>
	) : null

	return [alert, show]
}
