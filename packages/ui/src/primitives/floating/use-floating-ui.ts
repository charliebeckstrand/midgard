'use client'

import { useInteractions } from '@floating-ui/react'
import type { HTMLProps, RefObject } from 'react'
import { type FloatingRole, useFloatingDismissal } from './use-floating-dismissal'
import { useFloatingFocusReturn, useFloatingFocusReturnReason } from './use-floating-focus-return'
import { type FloatingPanelOptions, useFloatingPanel } from './use-floating-panel'
import type { FloatingPositionResult } from './use-floating-position'

/**
 * Return shape of {@link useFloatingUi}: the refs, the positioned styles, the floating context, and the prop getters.
 *
 * @internal
 */
export type FloatingUiResult = FloatingPositionResult & {
	getReferenceProps: (userProps?: HTMLProps<Element>) => Record<string, unknown>
	getFloatingProps: (userProps?: HTMLProps<HTMLElement>) => Record<string, unknown>
}

/**
 * Options for {@link useFloatingUi}: the {@link FloatingPanelOptions} plus the open state, the dismiss wiring, and the role.
 *
 * @internal
 */
export type FloatingUiOptions = FloatingPanelOptions & {
	/**
	 * Popup role floating-ui stamps on the floating element, plus the matching
	 * `aria-haspopup`/`aria-controls`/`aria-expanded` on the reference. Pass
	 * `null` when the component hand-rolls its own roles on inner elements (the
	 * trigger button and the panel). A role here also stamps the positioning
	 * wrapper, nesting a duplicate widget around the real one
	 * (combobox-in-combobox, listbox-in-listbox). @defaultValue 'listbox'
	 */
	role?: FloatingRole | null
	/**
	 * When the panel closes, give the focus back to this element
	 * (`useFloatingFocusReturn`). A close by an outside press or by a focus-out
	 * gives nothing back, and neither does a close that left the focus on
	 * another element.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}

/**
 * Floating panel with built-in dismiss and role interactions: the common
 * pattern for listbox, combobox, dropdown menu, and date picker surfaces.
 *
 * Outside-press uses a custom document-level pointerdown listener. It checks
 * the press target directly against the floating panel and reference, with no
 * false positives from sibling portals inside a `Sheet`/`Dialog`. A press
 * inside a nested floating-ui portal counts as inside, mirroring
 * floating-ui's own node-tree handling.
 *
 * @returns The result of `useFloatingPanel`, plus `getReferenceProps` /
 * `getFloatingProps` prop-getters that fold in the dismiss + role
 * interactions; spread them on the reference and floating elements
 * respectively.
 *
 * @internal
 */
export function useFloatingUi({
	role: roleProp = 'listbox',
	returnFocusTo,
	onOpenChange,
	...rest
}: FloatingUiOptions): FloatingUiResult {
	const [handleOpenChange, closeReasonRef] = useFloatingFocusReturnReason(onOpenChange)

	const panel = useFloatingPanel({ ...rest, onOpenChange: handleOpenChange })

	useFloatingFocusReturn(panel.context, returnFocusTo, closeReasonRef)

	const { dismiss, role } = useFloatingDismissal(panel.context, panel.refs, {
		role: roleProp,
		dismissable: true,
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role])

	return { ...panel, getReferenceProps, getFloatingProps }
}
