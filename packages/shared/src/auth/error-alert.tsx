'use client'

import type { ReactNode, RefObject } from 'react'
import { Alert } from 'ui/alert'

type ErrorAlertProps = {
	/** The message. */
	children: ReactNode
	/** Runs when the user dismisses the alert. */
	onDismiss?: () => void
	/**
	 * The control that gets the focus when the user dismisses the alert. Without
	 * it, the focus falls to the document body.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}

/**
 * Error of an auth page that is not about one field, as a soft alert that the
 * user can dismiss.
 *
 * @internal
 * @remarks
 * An error about one field stays in the `Message` of its field. Without
 * `onDismiss`, the alert only hides itself. With `onDismiss`, the page clears
 * its error state, so that the next error shows the alert again. A dismissal
 * moves the focus to `returnFocusTo`, so that the user continues where they
 * were (WCAG 2.4.3).
 */
export function ErrorAlert({ children, onDismiss, returnFocusTo }: ErrorAlertProps) {
	return (
		<Alert
			severity="error"
			variant="soft"
			closable
			onOpenChange={(open) => open || onDismiss?.()}
			returnFocusTo={returnFocusTo}
			className="w-full"
		>
			{children}
		</Alert>
	)
}
