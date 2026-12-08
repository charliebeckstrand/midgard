'use client'

import { useInteractions } from '@floating-ui/react'
import type { HTMLProps, RefObject } from 'react'
import { useFloatingDismissal } from './use-floating-dismissal'
import { useFloatingFocusReturn, useFloatingFocusReturnReason } from './use-floating-focus-return'
import type { FloatingPanelOptions } from './use-floating-panel'
import { useFloatingPanel } from './use-floating-panel'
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
 * Options for {@link useFloatingUi}: the {@link FloatingPanelOptions} plus the open state, the dismiss wiring, and the focus return.
 *
 * @internal
 */
export type FloatingUiOptions = FloatingPanelOptions & {
	/**
	 * When the panel closes, give the focus back to this element
	 * (`useFloatingFocusReturn`). A close by an outside press or by a focus-out
	 * gives nothing back, and neither does a close that left the focus on
	 * another element.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}

/**
 * Floating panel with built-in dismiss interactions: the common pattern for
 * listbox, combobox, submenu, and date picker surfaces.
 *
 * It stamps no popup role. Each caller owns its roles on its trigger and its
 * panel, because a role from floating-ui also stamps the positioning wrapper
 * and nests a duplicate widget around the real one.
 *
 * Outside-press uses a custom document-level pointerdown listener. It checks
 * the press target directly against the floating panel and reference, with no
 * false positives from sibling portals inside a `Sheet`/`Dialog`. A press
 * inside a nested floating-ui portal counts as inside, mirroring
 * floating-ui's own node-tree handling.
 *
 * @returns The result of `useFloatingPanel`, plus `getReferenceProps` /
 * `getFloatingProps` prop-getters that fold in the dismiss
 * interactions; spread them on the reference and floating elements
 * respectively.
 *
 * @internal
 */
export function useFloatingUi({
	returnFocusTo,
	onOpenChange,
	...rest
}: FloatingUiOptions): FloatingUiResult {
	const [handleOpenChange, closeReasonRef] = useFloatingFocusReturnReason(onOpenChange)

	const panel = useFloatingPanel({ ...rest, onOpenChange: handleOpenChange })

	useFloatingFocusReturn(panel.context, returnFocusTo, closeReasonRef)

	const { dismiss } = useFloatingDismissal(panel.context, panel.refs, { dismissable: true })

	const { getReferenceProps, getFloatingProps } = useInteractions([dismiss])

	return { ...panel, getReferenceProps, getFloatingProps }
}
