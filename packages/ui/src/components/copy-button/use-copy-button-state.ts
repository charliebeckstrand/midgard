'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { useMountedRef } from '../../hooks/use-mounted-ref'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import { useIntl } from '../../primitives/intl/context'
import { copyButtonMessages } from './copy-button-messages'

type CopyStateOptions = {
	/**
	 * Text written to the clipboard by `copy`. A function builds the text at
	 * each copy, for a long text that changes often.
	 */
	text: string | (() => string)
	/**
	 * Milliseconds before the "copied" or the "failed" flag resets.
	 *
	 * A value above 2^31−1, `Infinity` included, clamps to 2^31−1. Each copy
	 * reads the value. A change while the copied state holds applies to the next copy.
	 * @defaultValue 2000
	 */
	timeout?: number
	/** Fires on each change of the copied state, with the new `copied` value. */
	onCopiedChange?: (copied: boolean) => void
	/** Fires when the clipboard write rejects, with whatever the platform threw. */
	onCopyError?: (error: unknown) => void
}

type CopyStateResult = {
	/** True for `timeout` milliseconds after a copy succeeds. */
	copied: boolean
	/** True for `timeout` milliseconds after a clipboard write rejects. */
	failed: boolean
	/** Writes `text` to the clipboard. It sets `copied` on success, and `failed` on a rejection. */
	copy: () => Promise<void>
}

/** The state of the button: at rest, after a copy, or after a failed write. */
type CopyStatus = 'rest' | 'copied' | 'failed'

/**
 * Drives the transient copied state behind {@link CopyButton}: writes `text` to
 * the clipboard, flags success or failure for `timeout` ms, then reverts. Use it to give
 * the same copied state to a control other than `CopyButton`. An example is a
 * `Button` with a text label that shows "Copy" and then "Copied" in green.
 *
 * @returns `{ copied, failed, copy }`: `copied` is the current success flag,
 * and `failed` the current failure flag. `copy` writes to the clipboard, raises
 * one of the flags, and starts the revert timer.
 * @remarks
 * `copy` rejects nothing: a denied permission, insecure context, or missing
 * Clipboard API leaves `copied` false, raises `failed`, and reaches
 * `onCopyError`. The success and the failure are announced via a live region
 * because screen readers skip label changes on an already-focused control.
 * The failed state takes a new copy at once, so the reader can try again. Both callbacks are raised through effect events, so
 * swapping one neither restarts the revert timer nor leaves a copy mid-flight
 * calling the previous one.
 *
 * A call to `copy` while a write is in flight, or while the copied state
 * holds, does nothing. Thus the window announces and reports `true` one time,
 * and a control with a text label acts as `CopyButton` does. The transitions end
 * when the effects clean up: at unmount, or when an `<Activity>` hides the
 * component. The state then goes back to rest, so a component that shows again
 * starts from rest and copies again. A write that settles after the cleanup
 * does not raise a flag, announce, or call `onCopiedChange`. No callback runs
 * at the cleanup, so a `true` that the consumer saw gets no `false`.
 * @example
 * ```tsx
 * const { copied, copy } = useCopyButtonState({ text })
 *
 * <Button variant="soft" color={copied ? 'green' : undefined} onClick={() => void copy()}>
 *   {copied ? 'Copied' : 'Copy'}
 * </Button>
 * ```
 */
export function useCopyButtonState({
	text,
	timeout = 2000,
	onCopiedChange,
	onCopyError,
}: CopyStateOptions): CopyStateResult {
	const [status, setStatus] = useState<CopyStatus>('rest')

	const intl = useIntl()

	const notifyCopiedChange = useStableEvent((next: boolean) => {
		onCopiedChange?.(next)
	})

	const notifyCopyError = useStableEvent((error: unknown) => {
		onCopyError?.(error)
	})

	// Whether the component is mounted. A write that resolves after the unmount
	// changes nothing and announces nothing.
	const mountedRef = useMountedRef()

	// Whether a write is in flight or the copied state holds. The copied state
	// turns true only after the write, so it cannot stop a second call during the
	// write. A ref, because two clicks can come before the next render. A failed
	// write clears the flag, so the failed state takes a new copy, and the revert
	// of the copied state clears it after a success. The React Compiler does not
	// compile a `finally` clause.
	const busyRef = useRef(false)

	// The revert timer of the copied and the failed state. The cleanup of the
	// effects clears it.
	const revert = useTimeout()

	// The cleanup clears the timer that would revert the copied state, so it
	// reverts the state itself. An `<Activity>` that hides the component keeps
	// the state and the refs, and without this the button stays "Copied" and
	// takes no click when it shows again.
	useEffect(
		() => () => {
			busyRef.current = false

			setStatus('rest')
		},
		[],
	)

	const copy = useCallback(async () => {
		if (busyRef.current) return

		// The React Compiler does not compile a conditional in a `try` block.
		const value = typeof text === 'function' ? text() : text

		busyRef.current = true

		try {
			await navigator.clipboard.writeText(value)

			// The effects are down, so the write changes nothing. It frees the next
			// copy itself, because a write that starts while a hidden Activity holds
			// the component has no cleanup after it to do that.
			if (!mountedRef.current) {
				busyRef.current = false

				return
			}

			setStatus('copied')

			// Screen readers skip label changes on an already-focused control; announce success explicitly.
			announce(intl.formatMessage(copyButtonMessages.copied))

			notifyCopiedChange(true)

			revert.set(() => {
				busyRef.current = false

				setStatus('rest')

				notifyCopiedChange(false)
			}, timeout)
		} catch (error) {
			busyRef.current = false

			// Clipboard write failed (denied permission, insecure context, or missing API);
			// `copied` stays false and the rejection goes to the caller instead of nowhere.
			notifyCopyError(error)

			// The effects are down, so the failure shows nothing.
			if (!mountedRef.current) return

			setStatus('failed')

			announce(intl.formatMessage(copyButtonMessages.failed))

			revert.set(() => setStatus('rest'), timeout)
		}
	}, [text, timeout, intl, notifyCopiedChange, notifyCopyError, mountedRef, revert])

	return { copied: status === 'copied', failed: status === 'failed', copy }
}
