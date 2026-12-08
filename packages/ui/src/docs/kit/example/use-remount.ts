import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { focusFromInput } from '../../../primitives/focus/focus-from-input.ts'
import { getTabbableElements } from '../../../utilities/tabbable.ts'
import { clearActions } from './example-action-log.ts'
import { getNoChanges, readChanges, subscribeChanges, watchChanges } from './example-changes.ts'
import type { Remount } from './example-remount.tsx'
import { useRemountFocus } from './use-remount-focus.ts'

/** The state of the remount button of a frame, from {@link useRemount}. */
export type RemountState = {
	/** The key of the instance. It changes on each remount. */
	key: number
	/** Shows the button. */
	shown: boolean
	/** The ref of the button. */
	ref: RefObject<HTMLButtonElement | null>
	/** Mounts the instance again. A Reset also empties the Actions of the example. */
	remount: () => void
}

/**
 * The remount button of a frame of `kind`, for the example of `files` in
 * `area`. Each button shows only while it applies:
 *
 * - Reset shows after the example changes its state, and hides when it mounts
 *   the example again. A change is a call of a callback that the example gives
 *   a component (`example-changes.ts`). Reset also empties the Actions of the
 *   example, because the example goes back to its first state.
 * - Replay always renders. Under reduced motion the example does not animate,
 *   so Replay has nothing to play, and the frame hides it with the
 *   `motion-reduce` variant. CSS reads the setting, so the server markup is the
 *   final layout, and hydration does not add the header.
 *
 * When a Reset example removes the element that has the focus, the focus goes
 * to Reset. The change that removes the element also shows Reset, and the
 * button can mount after the removal. The focus then waits for the button. A
 * press of Reset hides Reset, so the focus goes to the first control of the
 * example that mounts again, as it was before the change.
 */
export function useRemount(
	kind: Remount | undefined,
	files: readonly string[],
	area: HTMLElement | null,
): RemountState {
	const resets = kind === 'reset'

	// The frame renders before the example, so the first render of the example
	// gives its callbacks to the count.
	if (resets) watchChanges(files)

	const changes = useSyncExternalStore(subscribeChanges, () => readChanges(files), getNoChanges)

	// The count at the last mount of the example.
	const [base, setBase] = useState(() => readChanges(files))

	const [key, setKey] = useState(0)

	const shown = resets ? changes > base : kind === 'replay'

	const ref = useRef<HTMLButtonElement>(null)

	// The focus left with a removed element before Reset mounted.
	const pendingFocus = useRef(false)

	useRemountFocus(area, resets, () => {
		if (ref.current) focusFromInput(ref.current)
		else pendingFocus.current = true
	})

	// Reset leaves when it mounts the example again, so it gives the focus to the
	// example. The effect of the frame runs after the effects of the example, so
	// the controls of the new example exist. The flag is set only by a press, so
	// the first commit after it is the commit of the new example.
	const focusExample = useRef(false)

	useLayoutEffect(() => {
		if (!focusExample.current) return

		focusExample.current = false

		focusFromInput(getTabbableElements(area)[0])
	})

	useLayoutEffect(() => {
		if (!shown || !pendingFocus.current) return

		pendingFocus.current = false

		if (document.activeElement === null || document.activeElement === document.body) {
			focusFromInput(ref.current)
		}
	}, [shown])

	return {
		key,
		shown,
		ref,
		remount: () => {
			// Replay stays, so it keeps the focus.
			focusExample.current = resets

			if (resets) for (const file of files) clearActions(file)

			setBase(readChanges(files))

			setKey((count) => count + 1)
		},
	}
}
