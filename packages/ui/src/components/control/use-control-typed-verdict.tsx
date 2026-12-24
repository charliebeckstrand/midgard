'use client'

import type { ReactNode } from 'react'
import { useCallback, useEffect, useEffectEvent, useId, useState } from 'react'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { afterPress } from '../../utilities/after-press'
import { Message } from '../fieldset'
import { useControl } from './context'

type ControlTypedVerdictOptions = {
	/** The `aria-describedby` of the caller. The ids of the caller come first. */
	describedBy: string | undefined
	/** The text of the built-in Message. A falsy value shows no Message. */
	message: ReactNode
	/** Reports the verdict that a {@link ControlTypedVerdict.clear} leaves behind. Runs in an effect. A field that does not call `clear` can omit it. */
	reportCleared?: () => void
}

type ControlTypedVerdict = {
	/** True while the field refuses its typed text. */
	invalid: boolean
	/** Sets the verdict. While a press is down, the Message waits for its end, because it moves the page. */
	setInvalid: (invalid: boolean) => void
	/** Drops the verdict for a value from outside. Safe to call during render. */
	clear: () => void
	/** The `aria-describedby` of the input. */
	describedBy: string | undefined
	/** The built-in error Message, or `null`. Render it after the input. */
	message: ReactNode
}

/**
 * The verdict of a field on its typed text, for `DateInput`,
 * `CreditCardInputExpiry`, and the refused draft of `TagInput`.
 *
 * @remarks
 * The built-in Message always takes an id of its own, so it never shares the
 * id of the error slot of a Field with a different error Message. Inside a
 * Control, the Message registers its id into the `aria-describedby` of the
 * field. Outside one, the input references it.
 *
 * A value from outside clears the verdict during render, where a report must
 * not run. Thus `clear` counts the clears, and an effect carries the report,
 * so the reported verdict cannot drift from the one that the field renders.
 * @internal
 */
export function useControlTypedVerdict({
	describedBy,
	message,
	reportCleared,
}: ControlTypedVerdictOptions): ControlTypedVerdict {
	const control = useControl()

	// `held` keeps the last verdict that the Message shows while a press is down.
	const [{ invalid, held }, setVerdict] = useState({ invalid: false, held: false })

	const [clears, setClears] = useState(0)

	const setInvalid = useCallback((next: boolean) => {
		setVerdict((verdict) => (verdict.invalid === next ? verdict : { ...verdict, invalid: next }))

		// The Message moves the page, so it follows the verdict at the end of the press.
		afterPress(() =>
			setVerdict((verdict) =>
				verdict.held === verdict.invalid ? verdict : { ...verdict, held: verdict.invalid },
			),
		)
	}, [])

	const report = useEffectEvent(() => reportCleared?.())

	useEffect(() => {
		if (clears > 0) report()
	}, [clears])

	const shown = held && Boolean(message)

	const messageId = useId()

	const ids = useAriaIds(describedBy, shown && control === undefined ? messageId : undefined)

	return {
		invalid,
		setInvalid,
		clear: () => {
			setVerdict({ invalid: false, held: false })

			setClears((count) => count + 1)
		},
		describedBy: ids,
		message: shown ? (
			<Message severity="error" id={messageId}>
				{message}
			</Message>
		) : null,
	}
}
