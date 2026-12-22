'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { useIdlePreload } from '../../hooks/use-idle-preload'
import { accessibleName } from '../../utilities/accessible-name'
import { noop } from '../../utilities/noop'
import { useTooltipContext } from './context'
import { tooltipBody } from './tooltip-body-loader'
import type { TooltipContentProps } from './tooltip-content'
import { TooltipContent } from './tooltip-content'

/**
 * The attributes that can change the accessible name of a trigger. A `class` or
 * a `style` can hide a part of the trigger with `display: none`.
 */
const NAME_ATTRIBUTES = [
	'aria-label',
	'aria-labelledby',
	'aria-hidden',
	'hidden',
	'alt',
	'class',
	'style',
]

/**
 * Calls `onChange` when the name of `node` can change: an attribute or the
 * text of `node`, or of an element that its `aria-labelledby` names.
 */
function observeName(node: Element, onChange: () => void): () => void {
	const observer = new MutationObserver(onChange)

	const watch = {
		attributes: true,
		attributeFilter: NAME_ATTRIBUTES,
		characterData: true,
		childList: true,
		subtree: true,
	}

	observer.observe(node, watch)

	for (const id of node.getAttribute('aria-labelledby')?.split(/\s+/) ?? []) {
		const named = node.ownerDocument.getElementById(id)

		if (named) observer.observe(named, watch)
	}

	return () => observer.disconnect()
}

/**
 * The accessible name of the trigger of the enclosing tooltip, as text. It
 * follows a change of the name while the panel is open, such as the "Copied"
 * name of a `CopyButton`.
 */
function useTriggerName(): string {
	const trigger = useTooltipContext().reference

	const subscribe = useCallback(
		(onChange: () => void) => (trigger instanceof Element ? observeName(trigger, onChange) : noop),
		[trigger],
	)

	return useSyncExternalStore(
		subscribe,
		() => (trigger instanceof Element ? accessibleName(trigger) : ''),
		() => '',
	)
}

/**
 * The panel of a tooltip of `true`: the accessible name of the trigger. A
 * trigger with no name, such as an `Icon` with no `label`, gets no panel, so
 * the tooltip does not show an empty surface.
 * @internal
 */
export function TooltipName(props: Omit<TooltipContentProps, 'children'>) {
	const name = useTriggerName()

	// The panel mounts only with a name, so the idle load does not wait for it.
	useIdlePreload(tooltipBody)

	return name ? <TooltipContent {...props}>{name}</TooltipContent> : null
}
