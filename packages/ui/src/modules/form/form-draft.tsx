'use client'

import type { ComponentProps } from 'react'
import { Button } from '../../components/button'
import { Text } from '../../components/text'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useFormActions, useFormFieldTargets, useFormUnsaved } from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { Flex } from '../../structure/flex'
import { focusFirstControl } from './form-focus'
import { formMessages } from './form-messages'
import { useFormDraft } from './use-form-draft'

/** Props for {@link FormDraft}: the `name` of the draft and the fields to `omit`, atop the native attributes of its `<div>`. */
export type FormDraftProps = Omit<ComponentProps<'div'>, 'children'> & {
	/**
	 * The name of the draft in the storage of the tab. Give each record its own
	 * name, such as `place:42`. Put the id of the signed-in user in the name when
	 * a second person can sign in on the same tab.
	 */
	name: string
	/** The fields that the draft leaves out. @defaultValue none */
	omit?: readonly string[]
}

/**
 * Keeps the unsaved edits of the enclosing `Form` through a refresh, and
 * through a leave and a return in the same tab. While the form shows edits that
 * it put back, the part shows a line that says so, with a Discard button.
 * Otherwise it renders nothing.
 *
 * @remarks
 * The draft is in the `sessionStorage` of the tab, so another tab does not see
 * it, and it goes when the tab closes. It holds only the fields that differ from
 * their defaults. The defaults stay the baseline, so a restored field is dirty,
 * and a reset goes back to the record. A submit that saves the values, a reset,
 * and a discard in a {@link FormGuard} delete the draft. A new `values`
 * reference of the form replaces the edits, so it deletes the draft too.
 *
 * The draft leaves out a field whose value text cannot hold, such as a list
 * with a `File` in it. It never holds the field of a `PasswordInput`, of an
 * `Input` with the type `password`, or of a card input. Use `omit` for each
 * other field that must not go to storage.
 *
 * A form in server markup shows its edits after the hydration, and the line
 * then takes its place. Put the part after the fields there, so the line does
 * not move them.
 */
export function FormDraft({ name, omit, ...props }: FormDraftProps) {
	const intl = useIntl()

	const actions = useFormActions()

	const targets = useFormFieldTargets()

	const unsaved = useFormUnsaved()

	const restored = useFormDraft(name, omit)

	const shown = restored && unsaved

	const message = intl.formatMessage(formMessages.restored)

	useA11yAnnouncements(shown ? message : '')

	if (!shown) return null

	return (
		<Flex data-slot="form-draft" gap="sm" align="center" {...props}>
			<Text tone="muted" size="sm">
				{message}
			</Text>
			<Button
				type="button"
				variant="plain"
				size="sm"
				onClick={(event) => {
					// The line goes with the draft, so the focus moves to the fields first.
					focusFirstControl(event.currentTarget.ownerDocument, Object.keys(targets), targets)

					actions?.reset()
				}}
			>
				{intl.formatMessage(formMessages.discard)}
			</Button>
		</Flex>
	)
}
