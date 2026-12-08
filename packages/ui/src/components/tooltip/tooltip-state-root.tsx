'use client'

import type { ReactNode } from 'react'
import { memo, useLayoutEffect } from 'react'
import { TooltipContext, TooltipTriggerContext } from './context'
import type { TooltipState, TooltipStateOptions } from './use-tooltip-state'
import { useTooltipState } from './use-tooltip-state'
import { useTooltipTriggerValue } from './use-tooltip-trigger-value'

/** Props for {@link TooltipStateRoot}. @internal */
export type TooltipStateRootProps = TooltipStateOptions & { echo: boolean; children: ReactNode }

/**
 * Runs {@link useTooltipState} for a `<Tooltip>` that mounts after the module
 * loaded, and shares the state through context. It is the tree of a tooltip
 * with no lazy state: one render on mount, and no handover.
 * @internal
 */
export function TooltipStateRoot({ echo, children, ...options }: TooltipStateRootProps) {
	const { value } = useTooltipState(options)

	const triggerValue = useTooltipTriggerValue(value, echo)

	return (
		<TooltipContext value={value}>
			<TooltipTriggerContext value={triggerValue}>{children}</TooltipTriggerContext>
		</TooltipContext>
	)
}

/** Props for {@link TooltipStateHost}. @internal */
export type TooltipStateHostProps = TooltipStateOptions & {
	/** Receives each new tooltip state. */
	onState: (state: TooltipState) => void
}

/**
 * Runs {@link useTooltipState} for a `<Tooltip>` and gives each state to the
 * root, which shares its value through context. It renders nothing. The root
 * renders it beside its children when the module loads, so the children keep
 * their place in the tree and do not mount again.
 *
 * @remarks The host is memoized. The root renders again for each state that
 * the host gives, with the same props, and the memo stops that render at the
 * host.
 * @internal
 */
export const TooltipStateHost = memo(function TooltipStateHost({
	onState,
	...options
}: TooltipStateHostProps) {
	const { value, requested, heldDisabled } = useTooltipState(options)

	// Before paint, so the root shares the value in the same commit.
	useLayoutEffect(() => {
		onState({ value, requested, heldDisabled })
	}, [onState, value, requested, heldDisabled])

	return null
})
