'use client'

import { useEffect, useRef } from 'react'
import { useStableEvent } from './use-stable-event'

/**
 * Reports a panel's arrival exactly once, for a surface that animates it. The element
 * either mounts and unmounts with the open state (`Portal`), or stays mounted and
 * animates in place. A held `Collapse` or `Accordion` panel is the second kind.
 *
 * Two things make the report awkward enough to share. The reset happens while the panel is
 * closed rather than when the arrival is reported. A reopen therefore reports again, while
 * a second landing inside one arrival does not. And the exit animation lands on the same
 * `onAnimationComplete` the enter does. The leaving subtree keeps the props from the render
 * where the panel was still open. Thus an open flag in that render cannot tell the two apart.
 * What the motion library hands back can: the preset's own `animate` object on the way in,
 * its `exit` on the way out. An enter that lands after the close also hands back `animate`,
 * so the handler reads the open state of the newest render too.
 *
 * @param open - Current open state, as handed to the presence gate.
 * @param arrival - The active preset's `animate` target, compared by identity. Presets are
 * module constants, so the identity holds.
 * @param onOpenComplete - The caller's callback, raised once per arrival.
 * @returns `onAnimationComplete` to spread onto the animated element, plus `report`. A
 * panel that can arrive with no animation to land (Collapse's `animate={false}`) uses
 * `report` to say so.
 * @internal
 */
export function useOpenComplete(
	open: boolean,
	arrival: unknown,
	onOpenComplete?: () => void,
): { report: () => void; onAnimationComplete: (definition: unknown) => void } {
	const reportedRef = useRef(false)

	// A close clears the report, so the next open reports again. Only an event reads
	// the flag, so the commit of the close can clear it.
	useEffect(() => {
		if (!open) reportedRef.current = false
	}, [open])

	// It reads the latest callback, so a caller that binds a payload (an accordion
	// section that names itself) does not have to memoize it.
	const report = useStableEvent(() => {
		if (reportedRef.current) return

		reportedRef.current = true

		onOpenComplete?.()
	})

	// After a close, `AnimatePresence` holds a portal panel for its exit. Thus
	// Motion can call the handler of the last open render when the enter ends
	// late. A stable event reads `open` from the newest render. Thus a late
	// arrival does not report for a closed panel, and the next open still reports.
	const onAnimationComplete = useStableEvent((definition: unknown) => {
		if (open && definition === arrival) report()
	})

	return { report, onAnimationComplete }
}
