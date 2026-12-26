'use client'

import { useEffect } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { useFormValue } from 'ui/modules/form'
import type { PlaceCategory } from '../../types'
import { matchCategory } from './place-category-match'

/**
 * Writes the category of a picked match into the field `category`. The field
 * `filled` holds the category that the last pick wrote.
 *
 * As with the name (`useNameFill`), a pick leaves a category that the reader
 * picked, and replaces one that an earlier pick wrote. A match that does not
 * tell its category clears the one of the earlier pick, because that one is of
 * a different place.
 */
export function useCategoryFill(
	category: string,
	filled: string,
): (match: AddressSuggestion) => void {
	const { value: held, setValue: setCategory } = useFormValue<PlaceCategory>(category)

	const { value: last, setValue: setFilled } = useFormValue<PlaceCategory>(filled)

	const stale = Boolean(last) && last !== held

	useEffect(() => {
		if (stale) setFilled(undefined)
	}, [stale, setFilled])

	return (match) => {
		if (held && held !== last) return

		const next = matchCategory(match)

		setCategory(next)

		setFilled(next)
	}
}
