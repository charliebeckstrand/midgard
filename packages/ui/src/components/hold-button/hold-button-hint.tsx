'use client'

import { TooltipAnchor } from '../tooltip/tooltip-anchor'

/**
 * The visible hint of the armed confirm step of {@link HoldButton}, in a tooltip
 * above the button. It loads with its own chunk on the first arm, so a page with a
 * hold button does not load the floating surface before a reader arms one.
 *
 * @remarks The hint is `aria-hidden`. The button announces the confirm step and
 * carries it in its description, so a screen reader does not hear it two times.
 * The panel takes no pointer events, so it does not cover a control under it.
 * @internal
 */
export function HoldButtonHint({
	anchor,
	children,
}: {
	/**
	 * The button while the confirm step is armed, or `null`. `null` closes the
	 * panel with its exit, and does not remove it at once.
	 */
	anchor: HTMLElement | null
	/** The text of the hint. */
	children: string
}) {
	return (
		<TooltipAnchor open={anchor !== null} reference={anchor} placement="top">
			<span data-slot="hold-button-hint" aria-hidden="true" className="whitespace-nowrap">
				{children}
			</span>
		</TooltipAnchor>
	)
}
