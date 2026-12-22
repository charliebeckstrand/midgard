'use client'

import type { ComponentProps, KeyboardEvent, Ref } from 'react'
import { useId, useRef } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useFloatingDeferredReference } from '../../primitives/floating/use-floating-deferred-reference'
import { TriggerElement, triggerDisclosureProps } from '../../primitives/trigger/trigger-element'
import { isActivationKey } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { useMenuActions, useMenuState } from './context'

/**
 * The key handlers of the trigger run after the handlers of the consumer, also
 * when the consumer calls `preventDefault()`. They hold the auto-repeat guard,
 * which a consumer cannot cancel (CONVENTIONS.md §3.9).
 */
const activation = { checkForDefaultPrevented: false }

/**
 * Whether the browser clicks `element` itself on Enter. A `<button>` and an
 * `<a>` get that click. Other elements, such as a `<div role="button">`, do not.
 *
 * @internal
 */
function clicksOnEnter(element: HTMLElement) {
	return element.tagName === 'BUTTON' || element.tagName === 'A'
}

/**
 * Opens a closed menu on ArrowDown, as Enter and Space do (the menu button
 * pattern of the APG). The key clicks the trigger, so it goes through the same
 * toggle and the same guards as a press, such as the canceled click of a
 * loading button. The click has no pointer behind it, so the menu opens on its
 * first row. A consumer that cancels the key keeps the menu closed, as a
 * canceled Enter does. A browser chord such as Cmd+ArrowDown opens nothing.
 *
 * Enter on a trigger that the browser does not click on Enter opens the menu
 * in the same way. The key is canceled, so its default action does not go to
 * the first row, which has the focus when the default action runs.
 *
 * @internal
 */
function openOnKey(event: KeyboardEvent) {
	if (event.defaultPrevented) return

	if (!(event.currentTarget instanceof HTMLElement)) return

	const opens =
		(event.key === 'ArrowDown' && !hasBrowserModifier(event)) ||
		(event.key === 'Enter' && !clicksOnEnter(event.currentTarget))

	if (!opens) return

	event.preventDefault()

	event.currentTarget.click()
}

/**
 * Props for {@link MenuTrigger}. The `<button>` of the trigger takes the rest.
 * With a single element child, the clone of the child takes the rest instead.
 */
export type MenuTriggerProps = ComponentProps<'button'> & {
	/**
	 * Whether ArrowDown opens the menu. Set `false` on a drag grip, whose arrow
	 * keys move its item or go to the next grip.
	 * @defaultValue true
	 * @internal
	 */
	arrowOpens?: boolean
}

/**
 * Disclosure trigger for a dropdown {@link Menu}. Clones a single child element
 * or renders its own `<button>`, wiring `aria-haspopup="menu"`,
 * `aria-expanded`, and `aria-controls`. It toggles open state on click, and
 * composes with the consumer's own `onClick`. A cloned child's own `ref`
 * merges with the floating reference, so the trigger element stays reachable
 * (e.g. as a focus target). The other props of the trigger, such as an
 * `aria-label`, go to a cloned child. The props of the child win a clash, and a
 * handler on both runs the two.
 *
 * The trigger names the dropdown panel through `aria-labelledby`. It keeps the
 * `id` of a cloned child or of the consumer, and else gets a generated `id`.
 *
 * The trigger writes `data-slot="menu-trigger"` only on a host element child,
 * such as a `<button>`, that has no `data-slot` of its own. A component child,
 * such as a `<Button>`, keeps the anchor that it writes for itself.
 *
 * Enter, Space, or ArrowDown opens the menu with the focus on its first row.
 * A press of the pointer opens the menu with the focus on the panel and no
 * active row. Focus goes back to the trigger when the menu closes. With
 * `keepFocus` on the Menu, a press of the pointer does not move the focus.
 * Then the close gives the focus back to the element that had it at the open.
 * Tab in the menu closes it, and the focus goes on to the tabbable after the
 * trigger.
 *
 * The trigger stamps `data-open` while the menu is open, and `data-disabled`
 * while it is disabled.
 */
export function MenuTrigger({
	children,
	className,
	ref,
	arrowOpens = true,
	...props
}: MenuTriggerProps) {
	const { open, menuId, getReferenceProps } = useMenuState()

	const { triggerRef, setReference } = useMenuActions()

	// The dropdown panel points its `aria-labelledby` at the trigger, so the
	// trigger always has an id. An id of the child or of the consumer stays.
	const fallbackId = useId()

	// Registration waits for the first open, so a closed menu renders once
	// rather than twice. That almost halves the cost of a closed menu, measured
	// at a fan-out of fifty (`__benchmarks__/browser/menu-mount.bench.tsx`).
	const setTrigger = useFloatingDeferredReference<HTMLElement>(
		setReference,
		open,
		triggerRef,
		ref as Ref<HTMLElement> | undefined,
	)

	// The menu opens once per discrete activation-key press on the trigger. The
	// trigger keeps native timing (Enter fires the button's click on keydown,
	// Space on keyup), but its OS auto-repeat is swallowed, so a held key neither
	// rapidly re-toggles the menu (Enter's per-repeat clicks) nor opens it when the
	// key was already down as focus arrived (released from a HoldButton whose
	// completion moved focus here). A fresh, non-repeat keydown arms; opening then
	// requires letting go and pressing again.
	const activationHeldRef = useRef(false)

	// A closed menu opens on ArrowDown, and on Enter where the browser does not
	// click the trigger. While the menu is open, the focus is in
	// the panel, which takes the navigation keys.
	const handleTriggerKeyDown = useStableEvent((event: KeyboardEvent) => {
		if (isActivationKey(event.key)) {
			// Swallow every auto-repeat's native click; only a fresh press arms and
			// activates. This stops a held Enter from rapid-toggling and a key held on
			// arrival (its first keydown landed elsewhere) from opening the menu.
			if (event.repeat) {
				event.preventDefault()
			} else {
				activationHeldRef.current = true
			}
		}

		if (!open && (arrowOpens || event.key !== 'ArrowDown')) openOnKey(event)
	})

	// Space activates a button on keyup; suppress that release when no fresh press
	// armed the trigger (the key was held on arrival). The cycle ends here, so the
	// next press must re-arm.
	const handleTriggerKeyUp = useStableEvent((event: KeyboardEvent) => {
		if (event.key !== 'Enter' && event.key !== ' ') return

		if (!activationHeldRef.current) event.preventDefault()

		activationHeldRef.current = false
	})

	// The props of the element route through `getReferenceProps`, which composes
	// their event handlers with the floating interactions instead of clobbering
	// them. The toggle itself is `useClick`'s, composed at the state level, so
	// only the key handlers wrap.
	return (
		<TriggerElement
			as="button"
			slot="menu-trigger"
			props={props}
			own={(elementProps) => ({
				...getReferenceProps({
					...elementProps,
					onKeyDown: composeEventHandlers(
						elementProps.onKeyDown as ((event: KeyboardEvent) => void) | undefined,
						handleTriggerKeyDown,
						activation,
					),
					onKeyUp: composeEventHandlers(
						elementProps.onKeyUp as ((event: KeyboardEvent) => void) | undefined,
						handleTriggerKeyUp,
						activation,
					),
				}),
				id: (elementProps.id as string | undefined) ?? fallbackId,
				...triggerDisclosureProps(open, menuId, 'menu', elementProps),
			})}
			ref={setTrigger}
			className={className}
		>
			{children}
		</TriggerElement>
	)
}
