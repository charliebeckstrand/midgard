'use client'

import { useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import type { AriaProps } from '../../types/aria-props'
import type { A11yRelation } from './use-a11y-scope'
import { useA11yScope } from './use-a11y-scope'

const PANEL_SLOTS = {
	title: 'labelledby',
	description: 'describedby',
} as const satisfies Record<string, A11yRelation>

/**
 * Dialog-root role.
 *
 * @internal
 */
export type A11yPanelRole = 'dialog' | 'alertdialog'

/**
 * Title / Description ids and registrars that {@link useA11yPanel} hands to
 * `PanelA11yContext`, so each slot adopts its derived id on mount.
 *
 * @internal
 */
export type A11yPanelProviderValue = {
	titleId: string
	descriptionId: string
	registerTitle: (renderedId?: string) => () => void
	registerDescription: (renderedId?: string) => () => void
}

/**
 * Return shape of {@link useA11yPanel}.
 *
 * @internal
 */
export type A11yPanel = {
	/** Spread onto the panel root: role, `aria-modal`, and the labeling refs. */
	ariaProps: AriaProps
	/** Feed into `PanelA11yContext` so Title / Description slots register and adopt their ids. */
	a11y: A11yPanelProviderValue
}

/**
 * Modal-panel labeling scope: `useA11yScope` specialized for dialog roots
 * (dialog, drawer, sheet). Sets `role` + `aria-modal`, derives the Title /
 * Description ids, and only wires `aria-labelledby` / `aria-describedby` once
 * those slots register. Non-modal panels omit `aria-modal` so AT keeps the
 * rest of the page reachable, matching the surface's actual focus behavior.
 *
 * @param role - Dialog-root role; `'alertdialog'` for destructive
 * confirmations. Defaults to `'dialog'`.
 * @param modal - Whether the panel traps AT to its subtree (`aria-modal`); pass
 * `false` for non-modal surfaces. Defaults to `true`.
 * @returns An `A11yPanel` with two fields. `ariaProps` spreads onto the panel
 * root (role, `aria-modal`, labeling refs). `a11y` is the
 * `A11yPanelProviderValue` to feed `PanelA11yContext`, so the Title / Description
 * slots register and adopt their ids.
 * @see {@link useA11yScope}
 * @see {@link useA11yDisclosure}
 *
 * @internal
 */
export function useA11yPanel(role: A11yPanelRole = 'dialog', modal = true): A11yPanel {
	const scope = useA11yScope({ slots: PANEL_SLOTS })

	const ariaProps = useMemo<AriaProps>(
		() => ({ role, 'aria-modal': ariaAttr(modal), ...scope.ariaProps }),
		[role, modal, scope.ariaProps],
	)

	const a11y = useMemo<A11yPanelProviderValue>(
		() => ({
			titleId: scope.ids.title,
			descriptionId: scope.ids.description,
			registerTitle: scope.register.title,
			registerDescription: scope.register.description,
		}),
		[scope.ids.title, scope.ids.description, scope.register.title, scope.register.description],
	)

	return { ariaProps, a11y }
}
