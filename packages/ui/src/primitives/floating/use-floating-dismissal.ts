'use client'

import type {
	ElementProps,
	ExtendedRefs,
	FloatingRootContext,
	ReferenceType,
} from '@floating-ui/react'
import { useDismiss, useRole } from '@floating-ui/react'
import { useEffect } from 'react'
import { useEscapeLayer } from '../../hooks/use-escape-layer'
import { subscribeDocumentEvent } from '../../utilities/document-listener'
import { isOutsidePress } from '../../utilities/floating-portal-registry'
import { notifyOverlaySignal } from '../overlay/overlay-signal'

/** Ref shape {@link useFloatingOutsidePress} needs from a floating panel's `refs`. @internal */
type FloatingOutsidePressRefs = Pick<ExtendedRefs<ReferenceType>, 'floating' | 'domReference'>

/**
 * Closes `context` on a document `pointerdown` that `isOutsidePress` calls
 * outside the panel and its trigger, while `enabled`.
 *
 * @remarks
 * The listener stands in for floating-ui's own `outsidePress`, which its
 * callers disable (see {@link useFloatingDismissal} for why). `useDismissable`
 * asks the same test, so a Dialog and a Popover agree on each press.
 *
 * `context.onOpenChange` is floating-ui's own effect event: one identity for the
 * whole mount, always calling the newest `onOpenChange` this package handed
 * `useFloating`. So it is safe both to call directly and to name as a
 * dependency, and this needs no shadow of its own. Depending on the whole
 * `context` would not be safe: that object is rebuilt on every reposition, and
 * would resubscribe the listener each time.
 *
 * @internal
 */
function useFloatingOutsidePress(
	context: FloatingRootContext,
	refs: FloatingOutsidePressRefs,
	enabled: boolean,
): void {
	const { onOpenChange } = context

	useEffect(() => {
		if (!enabled) return

		const onPointerDown = (event: PointerEvent) => {
			const floating = refs.floating.current

			if (floating && isOutsidePress(event, floating, refs.domReference.current)) {
				onOpenChange(false, event, 'outside-press')
			}
		}

		return subscribeDocumentEvent('pointerdown', onPointerDown)
	}, [enabled, refs, onOpenChange])
}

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
 * Escape goes through the shared dismiss-layer stack, not through the flat
 * document listener of floating-ui. Then a surface inside a Dialog or a Sheet
 * consumes the press, and the surface below stays open. A tooltip stays out of
 * the stack. It closes on any Escape, and the layer below still gets the press.
 *
 * The outside press goes through {@link useFloatingOutsidePress}, not through
 * the built-in `outsidePress` of `useDismiss`. That option has a "third-party
 * element" escape hatch. It spares any outside press when another modal marks
 * sibling elements `inert`, which is the case inside a Dialog or a Sheet.
 *
 * Each open layer of the dismiss stack also sends the overlay signal, so an
 * open tooltip closes when the surface opens. A tooltip is not a layer, so it
 * sends no signal. An interactive tooltip that holds a control is a layer.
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

	const layered = roleProp !== 'tooltip'

	useEscapeLayer({
		open: context.open,
		enabled: dismissable,
		layered,
		onDismiss: (event) => context.onOpenChange(false, event, 'escape-key'),
	})

	useFloatingOutsidePress(context, refs, context.open && dismissable)

	useFloatingOverlaySignal(context.open && dismissable && layered, context.dataRef)

	// `enabled: false` keeps the Hook call unconditional (rules of hooks), and
	// gives no role props to a component that owns its roles.
	const role = useRole(context, { role: roleProp, enabled: roleProp !== undefined })

	return { dismiss, role }
}
