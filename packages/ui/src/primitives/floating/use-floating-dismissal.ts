'use client'

import type {
	ElementProps,
	ExtendedRefs,
	FloatingRootContext,
	ReferenceType,
} from '@floating-ui/react'
import { useDismiss, useRole } from '@floating-ui/react'
import { useEffect } from 'react'
import { useLayer } from '../../hooks/use-layer'
import { notifyOverlaySignal } from '../overlay/overlay-signal'

/**
 * Sends the overlay signal while `active`, as an `Overlay` does when it opens.
 * An open tooltip closes on the signal. The `source` is the floating root of the
 * surface, so the signal does not close the surface itself. The cleanup tells
 * the listeners that the surface closed.
 *
 * @internal
 */
function useFloatingOverlaySignal(active: boolean, source: object): void {
	useEffect(() => {
		if (!active) return

		return notifyOverlaySignal(source)
	}, [active, source])
}

/**
 * The popup role that floating-ui stamps on the floating element, with the
 * `aria-haspopup`, `aria-controls`, and `aria-expanded` of the reference.
 *
 * @internal
 */
export type FloatingRole = 'dialog' | 'tooltip'

/** Options for {@link useFloatingDismissal}. @internal */
type FloatingDismissalOptions = {
	/**
	 * The popup role. Omit it for a surface that owns its roles on its trigger and
	 * its panel. A role here also stamps the positioning wrapper.
	 */
	role?: FloatingRole
	/** Whether the surface answers Escape and an outside press. */
	dismissable: boolean
}

/**
 * The dismiss and role wiring that {@link useFloatingUi} and
 * `useFloatingDisclosure` share.
 *
 * Escape and the outside press go through the layer stack, not through the
 * flat document listeners of floating-ui. Then a surface inside a Dialog or a
 * Sheet consumes the press, and the surface below stays open. A tooltip is a
 * transient layer. It closes on any Escape and on any press outside it, and
 * the layer below still gets the press.
 *
 * The built-in `outsidePress` of `useDismiss` is off. That option has a
 * "third-party element" escape hatch. It spares any outside press when another
 * modal marks sibling elements `inert`, which is the case inside a Dialog or a
 * Sheet.
 *
 * Each open layer that is not transient also sends the overlay signal, so an
 * open tooltip closes when the surface opens. A tooltip is transient, so it
 * sends no signal. An interactive tooltip that holds a control is not.
 *
 * Dismissals go through `context.onOpenChange`, so the close reason gets to the
 * focus return of `useFloatingFocusReturn` and to the `openchange` listeners of
 * floating-ui. The `'escape-key'` reason arms the re-open block of `useFocus`.
 *
 * @returns The `dismiss` and `role` interactions, for `useInteractions`.
 * @internal
 */
export function useFloatingDismissal(
	context: FloatingRootContext,
	refs: ExtendedRefs<ReferenceType>,
	{ role: roleProp, dismissable }: FloatingDismissalOptions,
): { dismiss: ElementProps; role: ElementProps } {
	const dismiss = useDismiss(context, { escapeKey: false, outsidePress: false })

	const transient = roleProp === 'tooltip'

	useLayer({
		open: context.open,
		enabled: dismissable,
		transient,
		onEscape: (event) => context.onOpenChange(false, event, 'escape-key'),
		element: () => refs.floating.current,
		reference: () => refs.domReference.current,
		onOutsidePress: (event) => context.onOpenChange(false, event, 'outside-press'),
	})

	useFloatingOverlaySignal(context.open && dismissable && !transient, context.dataRef)

	// `enabled: false` keeps the Hook call unconditional (rules of hooks), and
	// gives no role props to a component that owns its roles.
	const role = useRole(context, { role: roleProp, enabled: roleProp !== undefined })

	return { dismiss, role }
}
