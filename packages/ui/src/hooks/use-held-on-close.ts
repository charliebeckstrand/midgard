'use client'

import { useState } from 'react'

/**
 * The value of the last render in which `open` was `true`, while `open` is
 * `false`. While `open` is `true`, the live value.
 *
 * A panel stays mounted while its exit animation plays, and a caller often
 * clears what the panel shows when it closes it: the record of a drawer, or
 * the target of a form. Read directly, the body then goes empty or changes
 * halfway through the exit. Give the panel the held value, and the body stays
 * as it was at the close. Only an open render writes the held value, so the
 * next open shows its own value from its first render.
 *
 * The write occurs during render, so no commit shows a stale value. Give a
 * value that keeps its identity across the renders of one open, such as state,
 * a prop, or a memo. A new object on each render makes a write on each render,
 * and React stops the loop with an error.
 *
 * @example
 * ```tsx
 * const shown = useHeldOnClose(record, record !== null)
 *
 * <Drawer open={record !== null} onOpenChange={close}>
 *   <DrawerPanel>{shown?.name}</DrawerPanel>
 * </Drawer>
 * ```
 *
 * @param value - The value that the panel shows while it is open.
 * @param open - Whether the panel is open.
 * @returns `value` while `open` is `true`, otherwise the value of the last open render.
 */
export function useHeldOnClose<T>(value: T, open: boolean): T {
	const [held, setHeld] = useState(value)

	if (open && !Object.is(value, held)) setHeld(value)

	return open ? value : held
}
