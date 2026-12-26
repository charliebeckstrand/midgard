'use client'

import { useLayoutEffect } from 'react'
import { useFormActions } from 'ui/modules/form'
import type { VisitEntry } from './place-form'

/**
 * Writes the visit fields that the reader filled in the form of a new place into
 * the form of the visit. It renders nothing.
 *
 * It writes them as edits, not as defaults. Thus a close asks before it drops
 * them, and a refresh keeps them, as with each other edit. The layout effect
 * runs before the first paint, so the fields never show empty.
 */
export function VisitEntryFill({ entry }: { entry: VisitEntry }): null {
	const actions = useFormActions()

	useLayoutEffect(() => {
		for (const [name, value] of Object.entries(entry)) {
			// A visit needs a day, so a cleared day keeps the start of a new visit. A
			// cleared trip stays cleared.
			if (name !== 'visitedAt' || value !== undefined) actions?.setValue(name, value)
		}
	}, [actions, entry])

	return null
}
