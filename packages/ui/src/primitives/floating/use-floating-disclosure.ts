'use client'

import type {
	ElementProps,
	ExtendedRefs,
	OpenChangeReason,
	ReferenceType,
} from '@floating-ui/react'
import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import type { FloatingRole } from './use-floating-dismissal'
import { useFloatingDismissal } from './use-floating-dismissal'
import { useFloatingFocusReturn, useFloatingFocusReturnReason } from './use-floating-focus-return'
import type { FloatingPanelOptions } from './use-floating-panel'
import { useFloatingPanel } from './use-floating-panel'
import type { FloatingPositionResult } from './use-floating-position'

type FloatingDisclosureGate = (
	next: boolean,
	refs: ExtendedRefs<ReferenceType>,
	reason?: OpenChangeReason,
) => boolean

/**
 * Options for {@link useFloatingDisclosure}: the panel options with the open
 * state of the caller, the role, the gate, the dismiss flag, and the focus
 * return.
 *
 * @internal
 */
export type FloatingDisclosureOptions = FloatingPanelOptions & {
	/**
	 * Popup role floating-ui stamps on the floating element plus the reference's
	 * `aria-haspopup`/`aria-controls`/`aria-expanded`. Omit it when the
	 * component hand-rolls those on inner elements. A role here also stamps
	 * the positioning wrapper with a duplicate.
	 */
	role?: FloatingRole
	/**
	 * Vetoes an open-state transition when it returns `false`. A transition that
	 * an interaction hook of floating-ui requests gives its reason, such as
	 * `'hover'`. A call to `setOpen` gives no reason.
	 */
	gate?: FloatingDisclosureGate
	/**
	 * Whether the surface answers the shared dismiss affordances: Escape through
	 * the layer stack, and an outside pointer press.
	 *
	 * Pass `false` for a surface that is not really a disclosure. An inline
	 * static menu renders open in the document flow and has no dismissed state.
	 * Registered, it would claim a slot on the layer stack and report a close
	 * it never performs. It would also swallow the Escape press meant for a
	 * Dialog above it.
	 *
	 * @defaultValue true
	 */
	dismissable?: boolean
	/**
	 * When the panel closes, give the focus back to this element
	 * (`useFloatingFocusReturn`). A close by an outside press or by a focus-out
	 * gives nothing back, and neither does a close that left the focus on
	 * another element. With no element, no close gives the focus back.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}

// Explicit return type: `@floating-ui/react-dom` is a transitive dep TS
// can't express in a portable `.d.ts` (TS2742); same constraint as `useFloatingPosition`.
/**
 * Return shape of {@link useFloatingDisclosure}: the result of the position
 * engine, the gated setters of the open state, and the dismiss and role
 * interactions.
 *
 * @internal
 */
export type FloatingDisclosureResult = FloatingPositionResult & {
	/** Asks the caller for an open state, through the gate. */
	setOpen: (open: boolean) => void
	/** `setOpen(false)`. */
	close: () => void
	dismiss: ElementProps
	role: ElementProps
}

/** Whether `gate` lets the open state go to `next`. With no gate or no refs yet, it does. */
function isAllowed(
	gate: FloatingDisclosureGate | undefined,
	refs: ExtendedRefs<ReferenceType> | null,
	next: boolean,
	reason?: OpenChangeReason,
): boolean {
	return !gate || !refs || gate(next, refs, reason)
}

/**
 * A floating panel beside its reference that opens and closes: the position
 * engine of `useFloatingPanel`, the dismiss and role interactions, the gate,
 * and the focus return. The caller owns the open state, and gives it as
 * `open` and `onOpenChange`.
 *
 * Each open-state request goes through one chain. The outer handler records
 * the reason of a close for the focus return
 * (`useFloatingFocusReturnReason`). The gate comes next, and then the
 * `onOpenChange` of the caller. The interaction hooks, the dismiss listeners,
 * and `FloatingFocusManager` send their requests through `context.onOpenChange`,
 * the outer handler. The returned `setOpen` and `close` go through the gate
 * and record no reason, so their close gives the focus back.
 *
 * Callers layer their own interaction hooks (hover, click, clientPoint, …)
 * over the returned `context`, and combine them with `dismiss` and `role`
 * through `useInteractions`. A surface that renders inline rather than as a
 * dismissable overlay opts out of both dismiss affordances with
 * `dismissable: false`.
 *
 * @returns The result of `useFloatingPanel`, plus the gated `setOpen` and
 * `close`, and the `dismiss` and `role` interactions.
 *
 * @internal
 */
export function useFloatingDisclosure({
	onOpenChange,
	role: roleProp,
	gate,
	dismissable = true,
	returnFocusTo,
	...panelOptions
}: FloatingDisclosureOptions): FloatingDisclosureResult {
	// Refs, not effect events. A caller can call `setOpen` during render, as an
	// adjustment, and an effect event throws when render calls it. `gate` is
	// also optional, and `isAllowed` tests it for presence, which an effect event
	// cannot express.
	const gateRef = useRef(gate)

	const onOpenChangeRef = useRef(onOpenChange)

	const refsRef = useRef<ExtendedRefs<ReferenceType> | null>(null)

	const setOpen = useCallback((next: boolean) => {
		if (isAllowed(gateRef.current, refsRef.current, next)) onOpenChangeRef.current?.(next)
	}, [])

	const close = useCallback(() => setOpen(false), [setOpen])

	// A plain closure, as in `useFloatingFocusReturnReason`: the engine calls the
	// newest one, so a request from an interaction hook reads the gate and the
	// owner of the current render.
	const requestOpen = (next: boolean, event?: Event, reason?: OpenChangeReason) => {
		if (isAllowed(gate, refsRef.current, next, reason)) onOpenChange?.(next, event, reason)
	}

	const [handleOpenChange, closeReasonRef] = useFloatingFocusReturnReason(requestOpen)

	const panel = useFloatingPanel({ ...panelOptions, onOpenChange: handleOpenChange })

	useFloatingFocusReturn(panel.context, returnFocusTo, closeReasonRef)

	// Synced before paint, not during render. Events run after the commit. A set
	// during render reads the gate, the owner, and the refs of the last commit.
	useLayoutEffect(() => {
		gateRef.current = gate

		onOpenChangeRef.current = onOpenChange

		refsRef.current = panel.refs
	})

	const { dismiss, role } = useFloatingDismissal(panel.context, panel.refs, {
		role: roleProp,
		dismissable,
	})

	return { ...panel, setOpen, close, dismiss, role }
}
