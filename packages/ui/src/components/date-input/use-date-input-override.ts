'use client'

import { useState } from 'react'
import { sameDayOrEmpty, sameInstant } from '../calendar/calendar-utilities'
import { useDateInputResetContext } from './context'

type DateInputOverrideOptions = {
	/** The resolved value. */
	date: Date | undefined
	/** True while the field holds typed text. */
	editing: boolean
	/** Drops the typed text and its verdict. Runs during render. */
	onOverride: () => void
}

/** The value and the reset count from a picker that the field saw last, and its own commit after them. @internal */
type DateInputKnown = {
	date: Date | undefined
	resets: number
	/** The value that the field committed after the last change that it saw. */
	commit: { date: Date | undefined } | undefined
}

/**
 * Calls `onOverride` when a change from outside overrides the typed text of a
 * {@link DateInput}.
 *
 * @remarks
 * A change is a new instant of the value, or a reset from the picker that
 * holds the field (`DateInputResetContext`). A new
 * `Date` of the same instant is not a change. A change is from outside unless
 * it falls on the day that the field committed after the last change that it
 * saw. Thus a calendar pick overrides the typed text, also when the pick
 * returns to an earlier commit of the field. A reset that leaves the value as
 * it was (a partial entry over an empty field) does not change the value, so
 * the reset count tells it apart. The DateInput drops the text itself on a
 * reset of its own bound field. The check runs during render, so
 * `onOverride` must only set state.
 * @returns A function that records a commit of the field. Call it in the same
 * batch as the commit of the value, so the render that sees the value also
 * sees the commit.
 * @internal
 */
export function useDateInputOverride({
	date,
	editing,
	onOverride,
}: DateInputOverrideOptions): (committed: Date | undefined) => void {
	const resets = useDateInputResetContext()

	const [known, setKnown] = useState<DateInputKnown>({ date, resets, commit: undefined })

	const recordCommit = (committed: Date | undefined) => {
		setKnown((prev) => ({ ...prev, commit: { date: committed } }))
	}

	const reset = known.resets !== resets

	if (reset || !sameInstant(known.date, date)) {
		setKnown({ date, resets, commit: undefined })

		const echo = known.commit !== undefined && sameDayOrEmpty(date, known.commit.date)

		if (editing && (reset || !echo)) onOverride()
	}

	return recordCommit
}
