import { isVirtualClick as isFloatingVirtualClick } from '@floating-ui/react/utils'

/**
 * Whether a click has no pointer behind it, as the click that a button fires
 * for Enter and Space. A screen reader press is such a click too. TalkBack on
 * Android sends a double tap as a click with a pointer type and the primary
 * button down, so the count of the click is not enough to tell it. A control
 * that opens on its first item after a key uses this one rule, as the menu
 * does.
 *
 * @param event - The click.
 * @returns `true` for a click from a key or a screen reader, and `false` for a
 * click from a pointer.
 * @example
 *   const onClick = (event: MouseEvent) => setOpenedByKey(isVirtualClick(event))
 */
export function isVirtualClick(event: MouseEvent): boolean {
	return isFloatingVirtualClick(event)
}
