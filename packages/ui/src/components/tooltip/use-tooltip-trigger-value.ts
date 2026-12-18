'use client'

import { useMemo } from 'react'
import type { TooltipContextValue, TooltipTriggerContextValue } from './context'

/**
 * The trigger part of the value of a `<Tooltip>`, for
 * `TooltipTriggerContext`. It keeps its identity while the panel moves, so a
 * reposition renders only the panel.
 *
 * @param value - The value of the tooltip.
 * @param echo - Whether the panel repeats the text of the trigger.
 * @internal
 */
export function useTooltipTriggerValue(
	value: TooltipContextValue,
	echo: boolean,
): TooltipTriggerContextValue {
	const { open, enabled, setReference, getReferenceProps, triggerId } = value

	return useMemo(
		() => ({ open, enabled, echo, setReference, getReferenceProps, triggerId }),
		[open, enabled, echo, setReference, getReferenceProps, triggerId],
	)
}
