'use client'

import { useCallback, useState } from 'react'

/**
 * Snapshot machinery for a value a closing panel keeps painting while it
 * animates out. `freeze(value)` takes the snapshot as the close begins: call
 * it in the handler that closes the panel, so that one render holds both.
 * `snapshot` holds it (boxed, so `undefined` freezes cleanly) until `flush`
 * releases it (wire to `AnimatePresence`'s `onExitComplete` or equivalent).
 * A render with `open` set to `true` drops the snapshot instead. An interrupted
 * exit (reopen mid-close) skips `onExitComplete`, so `flush` never runs and a
 * later close must not repaint the stale snapshot. The guard runs during render,
 * so the reopened panel never paints a stale frame.
 *
 * Shared by `useDeferredToggle` (the selection the menu paints) and
 * `useComboboxState` (the query the menu filters on); both freezes ride the
 * same close animation.
 *
 * A controlled owner can keep the panel open after a close or a pick. Then no
 * exit animation runs and no reopen comes, so the open render drops the
 * snapshot, and the panel paints the live value. A later close does not repaint
 * the snapshot of that pick.
 *
 * @returns `{ snapshot, freeze, flush }`; `freeze` and `flush` are stable.
 * @internal
 */
export function useFrozenOnClose<T>(open: boolean | undefined) {
	const [frozen, setFrozen] = useState<{ value: T } | null>(null)

	// An open render spends the snapshot. React renders again before the commit.
	if (open && frozen) setFrozen(null)

	const freeze = useCallback((value: T) => setFrozen({ value }), [])

	const flush = useCallback(() => setFrozen(null), [])

	return { snapshot: frozen, freeze, flush }
}
