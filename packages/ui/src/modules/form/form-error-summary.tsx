'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Alert } from '../../components/alert'
import { cn } from '../../core/cn'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import {
	useFormError,
	useFormErrors,
	useFormFailures,
	useFormFieldTargets,
	useFormResets,
	useRegisterFormSummary,
} from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { HeadingLevel } from '../../recipes/kata/heading'
import { k as linkK } from '../../recipes/kata/link'
import { hasContent } from '../../utilities/children'
import { summarizeErrors } from './engine/form-error-summary'
import { focusControl, sortByDocumentOrder } from './form-focus'

/** Props for {@link FormErrorSummary}: the `title` of the summary and its heading level, atop the native attributes of its `<div>`. */
export type FormErrorSummaryProps = Omit<ComponentProps<'div'>, 'title' | 'color' | 'children'> & {
	/**
	 * The heading of the summary.
	 * @defaultValue `'There is a problem'`, in the language of the reader.
	 */
	title?: ReactNode
	/**
	 * The level of the heading element that holds the title, `h1` to `h6`. Set it
	 * one level below the heading above the form on the page. The level does not
	 * change the style of the title.
	 * @defaultValue 2
	 */
	titleLevel?: HeadingLevel
}

const messages = defineMessages({
	title: {
		id: 'ui.formErrorSummary.title',
		defaultMessage: 'There is a problem',
		description:
			'The heading of the box at the top of a form that lists the fields with errors, after a failed submit.',
	},
})

/**
 * A list of the errors of the enclosing `Form`, which shows after a submit fails
 * and takes the focus. Each row names its field and links to its control.
 *
 * @remarks
 * A refused submit fails, and so does a handler that throws, or that returns a
 * field issue or an issue of the whole form. After a failure, the summary shows the issue of
 * the whole form first, as text, and then each field that has an issue, with
 * the first issue of the field. The rows follow the order of the controls in
 * the document. A row goes when its field becomes valid, and
 * the summary goes with the last row. A reset closes the summary until the
 * next failure.
 *
 * A row links to the control of its field. A control that binds the field
 * registers its id, and so does a form-bound `Message`. A click moves the focus
 * to that control. A row whose field has no registered control shows the issue
 * as text.
 *
 * A row names its field with the text of the field `Label` of the control. The
 * label shows in bold, and the issue shows on the line below it. The two lines
 * are one link. The row takes only the text of the label, and no element of it. A control with no field `Label`, such
 * as a control with only an `aria-label` or a native `<label>`, gives a row with
 * only the issue. Thus write each issue so that it is clear without its field.
 *
 * The title is a heading, `h2` by default, so a reader who lists the headings
 * of the page finds the summary.
 *
 * The summary is an error `Alert`, so it announces itself. It also takes the
 * focus after each failure, so the reader starts from it. An `onInvalidSubmit`
 * that moves the focus runs after it, and wins.
 */
export function FormErrorSummary({
	title: titleProp,
	titleLevel = 2,
	ref,
	className,
	...props
}: FormErrorSummaryProps) {
	const intl = useIntl()

	// Only an absent title takes the default, so `null` still removes the heading.
	const title = titleProp === undefined ? intl.formatMessage(messages.title) : titleProp

	const errors = useFormErrors()

	const formError = useFormError()

	const targets = useFormFieldTargets()

	// The form leaves the focus to a mounted summary after a refused submit.
	useRegisterFormSummary()

	const failures = useFormFailures()

	const resets = useFormResets()

	// A failure opens the summary, and a reset closes it. The counts change in
	// render, so the state follows them in render.
	const [open, setOpen] = useState(false)

	const [seen, setSeen] = useState({ failures, resets })

	if (failures !== seen.failures || resets !== seen.resets) {
		setSeen({ failures, resets })

		// When both change in one render, the failure came last.
		setOpen(failures !== seen.failures)
	}

	const rootRef = useRef<HTMLDivElement>(null)

	const setRoot = useComposedRefs(rootRef, ref)

	const items = summarizeErrors(errors)

	const visible = open && (items.length > 0 || formError !== null)

	const seenFailures = useRef(failures)

	const focusPending = useRef(false)

	// Each failure moves the focus to the summary, after the commit that shows
	// it. The store publishes the errors one commit after the failure count, so
	// the focus waits for the summary to show. A reset drops a focus that waits.
	useLayoutEffect(() => {
		if (seenFailures.current !== failures) {
			seenFailures.current = failures

			focusPending.current = true
		}

		if (!open) focusPending.current = false

		if (!visible || !focusPending.current) return

		focusPending.current = false

		focusFromInput(rootRef.current)
	}, [failures, open, visible])

	if (!visible) return null

	// An empty title renders no heading, so the summary has no empty `h2`.
	const hasTitle = hasContent(title)

	const TitleHeading = `h${titleLevel}` as const

	// The rows follow the order of the controls in the document, as the focus of
	// a refused submit does. A row with no control in the document comes last,
	// in the order of the map.
	const rows = sortByDocumentOrder(items, ({ name }) => {
		const target = targets[name]

		return target && document.getElementById(target.id)
	})

	return (
		<Alert
			data-slot="form-error-summary"
			severity="error"
			title={hasTitle ? <TitleHeading>{title}</TitleHeading> : undefined}
			className={className}
			{...props}
			ref={setRoot}
			tabIndex={-1}
		>
			<ul className="flex flex-col gap-2">
				{/* The issue of the whole form has no field, so it has no link. */}
				{formError !== null && <li data-slot="form-error-summary-form">{formError}</li>}
				{rows.map(({ name, issue }) => {
					const target = targets[name]

					if (target === undefined) return <li key={name}>{issue}</li>

					const { id, label } = target

					return (
						<li key={name}>
							<a
								href={`#${id}`}
								className={cn(
									linkK({ underline: label === undefined }).base,
									label !== undefined && 'inline-flex flex-col',
								)}
								onClick={(event) => {
									// The link keeps its `href`, so the target stays readable, but the
									// page does not jump or change its URL.
									event.preventDefault()

									focusControl(event.currentTarget.ownerDocument, id)
								}}
							>
								{label === undefined ? (
									issue
								) : (
									<>
										{/* The label carries the underline, the mark of the link (WCAG 1.4.1).
										The space keeps the two lines apart in the name of the link. */}
										<span className="font-semibold underline underline-offset-4">{label}</span>{' '}
										<span>{issue}</span>
									</>
								)}
							</a>
						</li>
					)
				})}
			</ul>
		</Alert>
	)
}
