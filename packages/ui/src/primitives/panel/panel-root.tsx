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

	const setOpen = useCallback(
		(next: boolean) => {
			function close(): boolean {
				for (const check of checks) {
					const passed = check()

					if (passed === true) continue

					// A check that passes after a question passes at once the next time,
					// so the close starts again and reaches the checks after it.
					if (passed !== false) {
						passed.then((closes) => {
							if (closes) close()
						})
					}

					return false
				}

				setOpenState(false)

				return true
			}

			if (!next) return close()

			setOpenState(true)

			return true
		},
		[checks, setOpenState],
	)

	const panelId = useId()

	const paneId = useId()

	const value = useMemo(
		() => ({ open: resolvedOpen, setOpen, panelId, paneId }),
		[resolvedOpen, setOpen, panelId, paneId],
	)

	return (
		<PanelCloseCheckContext value={addCheck}>
			<PanelStateContext value={value}>{children}</PanelStateContext>
		</PanelCloseCheckContext>
	)
}
