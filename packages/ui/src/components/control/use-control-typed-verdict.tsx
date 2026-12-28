'use client'

import { useIsPresent } from 'motion/react'
import type { ReactNode } from 'react'
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useId,
	useInsertionEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { usePortalClosed } from '../../primitives/portal/use-portal-closed'
import { afterPress } from '../../utilities/after-press'
import { MessageView } from '../fieldset/message'
import { useControl, useControlTargets } from './context'

type ControlTypedVerdictOptions = {
	/** The `aria-describedby` of the caller. The ids of the caller come first. */
	describedBy: string | undefined
	/** The text of the built-in Message. A falsy value shows no Message. */
	message: ReactNode
	/**
	 * The form field whose value the typed text gives, and the issue that the
	 * form shows for it. While the field refuses its text, the form refuses a
	 * submit. Leave it out for a refused addition, which leaves a good value.
	 * `dropped` tells that the value of the field is empty in place of the text. A
	 * disabled field takes no edit, so it does not refuse.
	 */
	unread?: {
		name: string | undefined
		issue: string
		dropped: boolean
		disabled: boolean | undefined
	}
	/** Reports the verdict that a {@link ControlTypedVerdict.clear} leaves behind. Runs in an effect. A field that does not call `clear` can omit it. */
	reportCleared?: () => void
}

type ControlTypedVerdict = {
	/** True while the field shows that it refuses its typed text. */
	invalid: boolean
	/** True while the field refuses its typed text, also in the exit of a panel, when the field does not show it. */
	refused: boolean
	/** Sets the verdict. While a press is down, the Message and the refusal of the form wait for its end, because they move the page. */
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
 * field. Outside one, the input references it. It does not take the place of
 * the default message of a Field, so an error of the form still shows.
 *
 * A value from outside clears the verdict during render, where a report must
 * not run. Thus `clear` counts the clears, and an effect carries the report,
 * so the reported verdict cannot drift from the one that the field renders.
 *
 * The blur of a panel that closes gives a verdict too. The field does not show
 * it in the exit, but it keeps it, because its text stays when the panel opens
 * again during the exit. The form then refuses the text as before.
 * @internal
 */
export function useControlTypedVerdict({
	describedBy,
	message,
	unread,
	reportCleared,
}: ControlTypedVerdictOptions): ControlTypedVerdict {
	const control = useControl()

	// `held` keeps the last verdict that the page shows while a press is down.
	// `closed` marks a verdict that came after the panel around the field closed.
	const [verdict, setVerdict] = useState({ invalid: false, held: false, closed: false })

	const present = useIsPresent()

	// The exit content reads its presence live, so a reopen shows the verdict.
	if (present && verdict.closed) setVerdict({ ...verdict, closed: false })

	const hidden = !present && verdict.closed

	const invalid = verdict.invalid && !hidden

	const held = verdict.held && !hidden

	const [clears, setClears] = useState(0)

	const isClosed = usePortalClosed()

	const setInvalid = useCallback(
		(next: boolean) => {
			const closed = isClosed()

			setVerdict((verdict) =>
				verdict.invalid === next ? verdict : { ...verdict, invalid: next, closed },
			)

			// The Message and the refusal move the page, so they follow the
			// verdict at the end of the press.
			afterPress(() =>
				setVerdict((verdict) =>
					verdict.held === verdict.invalid ? verdict : { ...verdict, held: verdict.invalid },
				),
			)
		},
		[isClosed],
	)

	const report = useEffectEvent(() => reportCleared?.())

	useEffect(() => {
		if (clears > 0) report()
	}, [clears])

	const shown = held && Boolean(message)

	const messageId = useId()

	// The refusal changes the issues that the form shows, which also move the page.
	useRefusal(messageId, held ? unread : undefined, shown)

	const ids = useAriaIds(describedBy, shown && control === undefined ? messageId : undefined)

	return {
		invalid,
		refused: verdict.invalid,
		setInvalid,
		clear: () => {
			setVerdict({ invalid: false, held: false, closed: false })

			setClears((count) => count + 1)
		},
		describedBy: ids,
		message: shown ? (
			<MessageView severity="error" id={messageId}>
				{message}
			</MessageView>
		) : null,
	}
}

/**
 * Tells the form that the control `id` cannot read its text.
 *
 * @remarks A hidden `<Activity>`, such as the closed panel of a tab, runs the
 * cleanup of a layout effect, but the field keeps its text. Thus that cleanup
 * only holds the refusal. An insertion effect also runs in a hidden tree, so it
 * ends a held refusal when the field unmounts or becomes disabled, and sets it
 * again when a hidden field is enabled again. It must not set state, so each
 * change waits for a microtask.
 */
function useRefusal(
	id: string,
	unread: ControlTypedVerdictOptions['unread'],
	shown: boolean,
): void {
	const targets = useControlTargets()

	const { name, issue = '', dropped = false, disabled } = unread ?? {}

	const refusal = useMemo(
		() => (name && !disabled ? { name, issue, shown, dropped } : undefined),
		[name, issue, shown, dropped, disabled],
	)

	// Whether the layout effect is live, thus whether the field is not hidden.
	const live = useRef(false)

	useLayoutEffect(() => {
		live.current = true

		targets?.setRefusal(id, refusal)

		return () => {
			live.current = false

			targets?.holdRefusal(id)
		}
	}, [targets, id, refusal])

	useInsertionEffect(() => {
		if (!refusal) return

		queueMicrotask(() => {
			if (live.current) return

			targets?.setRefusal(id, refusal)

			targets?.holdRefusal(id)
		})

		return () => queueMicrotask(() => targets?.endHeldRefusals((control) => control === id))
	}, [targets, id, refusal])
}
