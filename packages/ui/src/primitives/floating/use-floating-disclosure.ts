'use client'

import type {
	ElementProps,
	ExtendedRefs,
	FloatingRootContext,
	OpenChangeReason,
	ReferenceType,
} from '@floating-ui/react'
import type { CSSProperties, RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useControllableFlag } from '../../hooks/use-controllable'
import type { FloatingRole } from './use-floating-dismissal'
import { useFloatingDismissal } from './use-floating-dismissal'
import { useFloatingFocusReturn, useFloatingFocusReturnReason } from './use-floating-focus-return'
import type { FloatingPanelOptions } from './use-floating-panel'
import { useFloatingPanel } from './use-floating-panel'

type FloatingDisclosureGate = (
	next: boolean,
	refs: ExtendedRefs<ReferenceType>,
	reason?: OpenChangeReason,
) => boolean

/**
 * Options for {@link useFloatingDisclosure}: the panel options, the open-state triad, the role, the gate, and the dismiss flag.
 *
 * @internal
 */
export type FloatingDisclosureOptions = Omit<FloatingPanelOptions, 'open' | 'onOpenChange'> & {
	open?: boolean
	defaultOpen?: boolean
	onOpenChange?: (open: boolean) => void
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
	 * the dismiss-layer stack, and an outside pointer press.
	 *
	 * Pass `false` for a surface that is not really a disclosure. An inline
	 * static menu renders open in the document flow and has no dismissed state.
	 * Registered, it would claim a slot on the dismiss stack and report a close
	 * it never performs. It would also swallow the Escape press meant for a
	 * Dialog above it.
	 *
	 * @defaultValue true
	 */
	dismissable?: boolean
}

// Explicit return type: `@floating-ui/react-dom` is a transitive dep TS
// can't express in a portable `.d.ts` (TS2742); same constraint as `useFloatingPosition`.
/**
 * Return shape of {@link useFloatingDisclosure}. It holds the open state and
 * its setters, the trigger ref, the floating-ui wiring, and the dismiss and role
 * interactions.
 *
 * @internal
 */
export type FloatingDisclosureResult = {
	open: boolean
	setOpen: (open: boolean) => void
	close: () => void
	triggerRef: RefObject<HTMLElement | null>
	refs: ExtendedRefs<ReferenceType>
	floatingStyles: CSSProperties
	context: FloatingRootContext
	/** The element that the panel opened from (`FloatingPositionResult.getReference`). */
	getReference: () => Element | null
	dismiss: ElementProps
	role: ElementProps
}

/**
 * Disclosure-level wrapper around `useFloatingPanel`: owns controllable
 * `open` state, the trigger ref, focus restoration, and the
 * dismiss + role interactions every floating overlay needs. Consumers
 * layer their own interaction hooks (hover, click, clientPoint, …) over
 * the returned `context` and combine them with `dismiss` + `role` via
 * `useInteractions`. A surface that renders inline rather than as a dismissable
 * overlay opts out of both dismiss affordances with `dismissable: false`.
 *
 * @returns `{ open, setOpen, close, triggerRef, refs, floatingStyles, context,
 * getReference, dismiss, role }`. These are the resolved open flag with its gated setter /
 * `close` shortcut, and the trigger ref focus restores to. They also carry
 * floating-ui's `refs` / `floatingStyles` / `context`. The `dismiss` and `role`
 * `ElementProps` come pre-built, to merge with the consumer's own interaction
 * hooks.
 *
 * @internal
 */
export function useFloatingDisclosure({
	open: openProp,
	defaultOpen,
	onOpenChange,
	role: roleProp,
	gate,
	dismissable = true,
	...panelOptions
}: FloatingDisclosureOptions): FloatingDisclosureResult {
	const [open, setOpenInner] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	// Refs, not effect events. A caller can call `setOpen` during render, as an
	// adjustment, and an effect event throws when render calls it. `gate` is also optional, and
	// `setOpen` tests it for presence, which an effect event cannot express.
	const gateRef = useRef(gate)

	const refsRef = useRef<ExtendedRefs<ReferenceType> | null>(null)

	// Floating-ui calls it with the event and the reason of the change. The gate
	// gets the reason.
	const setOpen = useCallback(
		(next: boolean, _event?: Event, reason?: OpenChangeReason) => {
			if (gateRef.current && refsRef.current && !gateRef.current(next, refsRef.current, reason))
				return

			setOpenInner(next)
		},
		[setOpenInner],
	)

	const close = useCallback(() => setOpen(false), [setOpen])

	const triggerRef = useRef<HTMLElement | null>(null)

	const [handleOpenChange, closeReasonRef] = useFloatingFocusReturnReason(setOpen)

	const { refs, floatingStyles, context, getReference } = useFloatingPanel({
		...panelOptions,
		open,
		onOpenChange: handleOpenChange,
	})

	useFloatingFocusReturn(context, triggerRef, closeReasonRef)

	// Synced before paint, not during render. Events run after the commit. A set
	// during render reads the gate and the refs of the last commit.
	useLayoutEffect(() => {
		gateRef.current = gate

		refsRef.current = refs
	})

	const { dismiss, role } = useFloatingDismissal(context, refs, { role: roleProp, dismissable })

	return {
		open,
		setOpen,
		close,
		triggerRef,
		refs,
		floatingStyles,
		context,
		getReference,
		dismiss,
		role,
	}
}
