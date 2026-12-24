'use client'

import { useEffect } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { useFormActions, useFormSelector } from 'ui/modules/form'

/**
 * Writes the name of a picked match into the `name` field of the form.
 *
 * The name the reader searched for is the name they mean, so a pick writes it,
 * but it leaves a name the reader typed. It replaces a name that an earlier
 * pick wrote, so picking the wrong match and then the right one ends with the
 * right name. A match with no name, such as a plain address, leaves the name
 * alone.
 *
 * The form holds the name that the last pick wrote, in its `filledName` value.
 * That value is what parts a name the reader typed from one a pick wrote. The
 * selection cannot tell it, because a clear drops the match and leaves the name
 * behind. In the form, the value comes back with the draft after a refresh. It
 * goes when the reader changes the name, so it is never an edit of its own.
 */
export function useNameFill(): (match: AddressSuggestion | null) => void {
	const actions = useFormActions()

	const stale = useFormSelector(
		({ values }) => values.filledName !== undefined && values.filledName !== values.name,
	)

	useEffect(() => {
		if (stale) actions?.setValue('filledName', undefined)
	}, [stale, actions])

	return (match) => {
		if (match?.name === undefined) return

		const named = String(actions?.getValue('name') ?? '').trim()

		if (named !== '' && named !== actions?.getValue('filledName')) return

		actions?.setValue('name', match.name)

		actions?.setValue('filledName', match.name)
	}
}
