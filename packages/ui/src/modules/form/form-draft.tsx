'use client'

import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import { formMessages } from './form-messages'
import { useFormDraft } from './use-form-draft'

/** Props for {@link FormDraft}: the `name` of the draft and the fields to `omit`. */
export type FormDraftProps = {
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
 * through a leave and a return in the same tab. It renders nothing. When it puts
 * edits back, the fields show them, and a screen reader hears it.
 *
 * @remarks
 * The draft is in the `sessionStorage` of the tab, so another tab does not see
 * it, and it goes when the tab closes. It holds only the fields that differ from
 * their defaults. The defaults stay the baseline, so a restored field is dirty,
 * and a reset goes back to the record. A submit that saves the values, a reset,
 * and a discard in a {@link FormGuard} delete the draft. A new `values`
 * reference of the form replaces the edits, so it deletes the draft too.
 *
 * While a control holds text that it cannot read, such as half a date, the draft
 * holds the last value of its field. The text itself does not come back.
 *
 * The draft leaves out a field whose value text cannot hold, such as a list
 * with a `File` in it. It never holds the field of a `PasswordInput`, of an
 * `Input` with the type `password`, or of a card input. When a row of a list
 * has such a field, the draft leaves out the list. Use `omit` for each other
 * field that must not go to storage.
 *
 * A form in server markup shows its edits after the hydration.
 */
export function FormDraft({ name, omit }: FormDraftProps): null {
	const intl = useIntl()

	useFormDraft(name, omit, () => announce(intl.formatMessage(formMessages.restored)))

	return null
}
