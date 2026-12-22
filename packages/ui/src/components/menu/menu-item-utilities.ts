import type { KeyboardEvent, MouseEvent } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { isActivationKey, isHeldActivation } from '../../utilities/keyboard-navigation'

/**
 * Composed click activation for a menu item: runs the consumer's `onClick`
 * first, then selection (`onAction` + close). A no-op when disabled.
 *
 * @internal
 */
export function handleMenuItemClick<E extends HTMLElement>(
	event: MouseEvent<E>,
	consumerOnClick: ((event: MouseEvent<E>) => void) | undefined,
	onSelect: () => void,
	disabled?: boolean,
): void {
	if (disabled) return

	composeEventHandlers(consumerOnClick, onSelect, { checkForDefaultPrevented: false })(event)
}

/**
 * Keyboard activation for a menu item. Runs the consumer's `onKeyDown` first.
 * Then Enter or Space clicks the row, so a key runs the consumer's `onClick`
 * and the selection as a pointer click does ({@link handleMenuItemClick}).
 * Enter on a `link` stays native, because the browser clicks an anchor itself.
 * A no-op when disabled.
 *
 * @remarks
 * An auto-repeat of Enter or Space does nothing. A key that opens the menu
 * moves the focus to the first row, so the repeats of a held key come to that
 * row ({@link isHeldActivation}).
 *
 * The click is the activation that the row exists to perform, so a consumer
 * `preventDefault()` does not cancel it (CONVENTIONS §3.9).
 *
 * @internal
 */
export function handleMenuItemKeyDown<E extends HTMLElement>(
	event: KeyboardEvent<E>,
	consumerOnKeyDown: ((event: KeyboardEvent<E>) => void) | undefined,
	{ link, disabled }: { link: boolean; disabled?: boolean },
): void {
	if (disabled) return

	composeEventHandlers(
		consumerOnKeyDown,
		(keyEvent) => {
			if (!isActivationKey(keyEvent.key)) return

			const held = isHeldActivation(keyEvent)

			if (link && keyEvent.key === 'Enter' && !held) return

			keyEvent.preventDefault()

			if (!held) keyEvent.currentTarget.click()
		},
		{ checkForDefaultPrevented: false },
	)(event)
}
