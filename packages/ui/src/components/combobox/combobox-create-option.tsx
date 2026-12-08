'use client'

import type { ReactNode } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage } from '../../primitives/intl/intl-messages'
import type { ComboboxOptionProps } from './combobox-option'
import { ComboboxOption } from './combobox-option'
import { useComboboxQuery } from './use-combobox-query'

/** The default label of the row, such as "Create “Design”". */
const createMessage = defineMessage<{ name: string }>({
	id: 'ui.combobox.create',
	defaultMessage: 'Create “{name}”',
	description:
		'The option at the end of a combobox list that creates a new item from the typed text. The name is the typed text.',
})

/**
 * Props for {@link ComboboxCreateOption}: the props of a {@link ComboboxOption},
 * less the `value`, which is the query, and with a `children` that takes the
 * name.
 */
export type ComboboxCreateOptionProps = Omit<ComboboxOptionProps, 'value' | 'children'> & {
	/**
	 * Labels the list already holds. The row withdraws when the query names one of
	 * them. The comparison is trimmed and case-insensitive, which is how a reader
	 * takes two spellings of one name. An existing option is therefore chosen,
	 * rather than duplicated beside itself.
	 *
	 * Omit it only when the enclosing list can hold a repeat.
	 */
	taken?: string[]
	/**
	 * Label for the row, given the trimmed query.
	 *
	 * @defaultValue `Create “{name}”`, in the language of the reader.
	 */
	children?: (name: string) => ReactNode
}

/**
 * The "create what was typed" row of a type-ahead {@link Combobox}. It is an
 * option whose value is the trimmed query, so a name that matches nothing can
 * still be committed. Renders nothing while the query is blank or already {@link
 * ComboboxCreateOptionProps.taken}.
 *
 * Place it after the filtered options in `children`, which is where a reader
 * looks for it. With `VirtualOptions`, put it into the `items`, after the
 * matches, and spread the `meta` of its row onto it. The
 * matches answer the query first, and creating is what is left when none of
 * them do:
 *
 * ```tsx
 * <Combobox value={name} onValueChange={setName} displayValue={(v: string) => v}>
 *   <MatchingNames />
 *   <ComboboxCreateOption taken={names} />
 * </Combobox>
 * ```
 *
 * Selecting it is an ordinary option selection: `onValueChange` fires with the
 * typed string, and the panel closes. Nothing therefore has to distinguish a
 * created value from a chosen one downstream. Enter commits it without a deliberate
 * arrow-down when it is the only row left, which is the common case for a name
 * nothing matches.
 *
 * @remarks
 * Client component. The row's value is the query *string*, so the enclosing
 * combobox is one over strings. A combobox over objects needs its own create row
 * that mints the object.
 *
 * The label reads `deferredQuery`, the same text the panel's own filtering and
 * highlight anchoring key on. The row therefore appears in the frame the
 * matches update in, and the highlight lands on it rather than trailing a frame
 * behind. The value is the live `query`, so a commit before the deferred query
 * catches up gets the full typed name. The label can trail the value by one
 * render. The row renders only when both texts name something to create.
 */
export function ComboboxCreateOption({ taken, children, ...props }: ComboboxCreateOptionProps) {
	const intl = useIntl()

	const { query, deferredQuery } = useComboboxQuery()

	const name = deferredQuery.trim()

	const value = query.trim()

	if (!isCreatable(name, taken) || (value !== name && !isCreatable(value, taken))) return null

	return (
		<ComboboxOption {...props} value={value}>
			{children ? children(name) : intl.formatMessage(createMessage, { name })}
		</ComboboxOption>
	)
}

/**
 * Tells whether `name`, a trimmed query, names something to create. A blank
 * name does not, and a name that one of `taken` holds does not.
 *
 * @internal
 */
function isCreatable(name: string, taken: string[] | undefined): boolean {
	if (!name) return false

	const folded = name.toLowerCase()

	return !taken?.some((label) => label.trim().toLowerCase() === folded)
}
