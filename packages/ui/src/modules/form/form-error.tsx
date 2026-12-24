'use client'

import type { ComponentProps, ReactNode } from 'react'
import { Alert } from '../../components/alert'
import {
	useFormError,
	useFormErrorWrites,
	useFormErrors,
	useFormFailures,
	useFormFieldTargets,
	useFormMessages,
} from '../../primitives/form/context'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import { summarizeErrors } from './engine/form-error-summary'
import { useFormFailed } from './use-form-failed'

/** Props for {@link FormError}: the `title` of the alert, atop the native attributes of its `<div>`. */
export type FormErrorProps = Omit<ComponentProps<'div'>, 'title' | 'color' | 'children'> & {
	/** The heading of the alert, above the issue. @defaultValue no heading */
	title?: ReactNode
}

/**
 * The first issue of each field that has an issue after a failed submit, and
 * that has no control and no error `Message` to show it.
 *
 * @internal
 */
function useUnplacedIssues(): string[] {
	const failed = useFormFailed()

	const errors = useFormErrors()

	const targets = useFormFieldTargets()

	const messages = useFormMessages()

	if (!failed) return []

	return summarizeErrors(errors)
		.filter(({ name }) => !targets[name] && !messages[name])
		.map(({ issue }) => issue)
}

/**
 * The issue of the whole form of the enclosing `Form`: an issue that is about
 * no one field, such as "Invalid credentials". It shows as an error `Alert`
 * while the form holds the issue, and renders nothing otherwise.
 *
 * @remarks
 * After a failed submit, it also shows the first issue of each field that the
 * page does not show: a field with no control and no form-bound `Message`. An
 * example is an issue that the server gives for a value that has no control. The
 * issue goes when the field gets a control, becomes valid, or a reset runs.
 *
 * A `{ formError }` return of `onSubmit`, `helpers.setFormError`,
 * `useFormActions().setFormError`, and the issue of the whole form of a
 * `schemaResolver` schema set the issue. The next submit and a reset clear it.
 * The alert has no close button: a closed alert unmounts with the focus in it,
 * and the issue stays until the next submit or a reset.
 *
 * The alert is an error `Alert` (`role="alert"`), so a screen reader speaks the
 * issue when it shows. Each write of the issue shows a new alert, so a screen
 * reader speaks the issue again when a second submit fails with the same issue.
 * A handler that sets the issue and then waits for more work gets one
 * announcement, not a second one when the attempt settles.
 *
 * After a failed submit, a `FormErrorSummary` lists the issue of the whole
 * form as its first row. Thus a form with a summary needs no `FormError` when
 * only a failed submit sets the issue. The summary shows nothing until a
 * submit fails, so a form that sets the issue at another time needs a
 * `FormError`. An example is a call of `setFormError` from a control outside
 * the submit.
 */
export function FormError({ title, ...props }: FormErrorProps) {
	const formError = useFormError()

	// A refusal by the rule of the whole form keeps the same issue from the last
	// refusal, and a live region does not speak text that does not change. A new
	// key for each write mounts a new alert, which the screen reader speaks. The
	// failure of the attempt is not a write, so it does not speak the issue again.
	const writes = useFormErrorWrites()

	const unplaced = useUnplacedIssues()

	const failures = useFormFailures()

	const issues = formError === null ? unplaced : [formError, ...unplaced]

	if (issues.length === 0) return null

	return (
		<Alert
			// An issue of a field has no write of its own, so each failure speaks it.
			key={unplaced.length === 0 ? writes : `${writes}-${failures}`}
			data-slot="form-error"
			{...props}
			severity="error"
			title={title}
			description={
				issues.length === 1 ? (
					issues[0]
				) : (
					<ul className="flex flex-col gap-2">
						{keyByOccurrence(issues).map(({ key, value }) => (
							<li key={key}>{value}</li>
						))}
					</ul>
				)
			}
		/>
	)
}
