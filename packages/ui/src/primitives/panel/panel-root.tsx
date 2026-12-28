'use client'

import type { ReactNode } from 'react'
import { useCallback, useId, useMemo, useState } from 'react'
import { useControllableFlag } from '../../hooks/use-controllable'
import type { PanelCloseCheck } from './context'
import { PanelCloseCheckContext, PanelStateContext } from './context'

/** Props for {@link PanelRoot}: the open state, controlled or uncontrolled. @internal */
export type PanelRootProps = {
	/**
	 * Controlled open state. Pair it with `onOpenChange`.
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial open state when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/** Fires when the open state changes: from the trigger, a close part, Escape, the backdrop, or a swipe on a `Drawer`. */
	onOpenChange?: (open: boolean) => void
	/** The trigger, the panel, and any other content. */
	children: ReactNode
}

/**
 * Asks each of `checks` up to the first one that holds the close. A check that
 * passes after a question passes at once the next time, so the checks then start
 * again, and `close` runs when each of them passes.
 *
 * @returns Whether each check passes now. It does not run `close` then.
 */
function askChecks(checks: ReadonlySet<PanelCloseCheck>, close: () => void): boolean {
	for (const check of checks) {
		const passed = check()

		if (passed === true) continue

		if (passed !== false) {
			passed.then((closes) => {
				if (closes && askChecks(checks, close)) close()
			})
		}

		return false
	}

	return true
}

/**
 * The root that holds the open state of a panel and gives it to the trigger and
 * the panel, which read it with {@link usePanelState}. Controlled when `open` is
 * set, and uncontrolled from `defaultOpen` when it is not. It renders no element.
 *
 * @remarks A part in the panel can add a {@link PanelCloseCheck}. Each close that
 * the reader starts asks the checks first: Escape, the backdrop, the close
 * parts, and the swipe of a `Drawer`. A change of `open` by the owner asks nothing.
 *
 * @internal
 */
export function PanelRoot({ open, defaultOpen, onOpenChange, children }: PanelRootProps) {
	const [resolvedOpen, setOpenState] = useControllableFlag({
		value: open,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const [checks] = useState(() => new Set<PanelCloseCheck>())

	const addCheck = useCallback(
		(check: PanelCloseCheck) => {
			checks.add(check)

			return () => {
				checks.delete(check)
			}
		},
		[checks],
	)

	const canClose = useCallback(
		() => askChecks(checks, () => setOpenState(false)),
		[checks, setOpenState],
	)

	const setOpen = useCallback(
		(next: boolean) => {
			if (!next && !canClose()) return false

			setOpenState(next)

			return true
		},
		[canClose, setOpenState],
	)

	const panelId = useId()

	const paneId = useId()

	const value = useMemo(
		() => ({ open: resolvedOpen, setOpen, canClose, panelId, paneId }),
		[resolvedOpen, setOpen, canClose, panelId, paneId],
	)

	return (
		<PanelCloseCheckContext value={addCheck}>
			<PanelStateContext value={value}>{children}</PanelStateContext>
		</PanelCloseCheckContext>
	)
}
