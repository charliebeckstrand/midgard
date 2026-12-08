'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { useIdlePreload } from '../../hooks/use-idle-preload'
import { noop } from '../../utilities/noop'
import { useTooltipContext } from './context'
import { tooltipBody } from './tooltip-body-loader'
import type { TooltipContentProps } from './tooltip-content'
import { TooltipContent } from './tooltip-content'

/**
 * The text of a node for its accessible name: the `aria-label` of an element,
 * the `alt` of an image, or the text of its children. A node that `aria-hidden` or `hidden` hides
 * gives no text, unless `aria-labelledby` names it (`referenced`). A label is
 * a word of its own, so spaces go around it.
 */
function readText(node: Node, referenced = false): string {
	if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''

	if (!(node instanceof Element)) return ''

	if (!referenced && (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('hidden'))) {
		return ''
	}

	const label = node.getAttribute('aria-label')

	if (label) return ` ${label} `

	if (node instanceof HTMLImageElement) return ` ${node.alt} `

	return [...node.childNodes].map((child) => readText(child)).join('')
}

/**
 * The accessible name of a trigger: the text of the elements that
 * `aria-labelledby` names, the `aria-label`, or the text of its children, in
 * that order. It is the subset of the accessible name computation that a
 * trigger of the library uses.
 */
function readName(node: Element): string {
	const ids = node.getAttribute('aria-labelledby')

	const named = ids
		?.split(/\s+/)
		.map((id) => node.ownerDocument.getElementById(id))
		.filter((element) => element !== null)

	const text = named?.length
		? named.map((element) => readText(element, true)).join(' ')
		: readText(node)

	return text.replace(/\s+/g, ' ').trim()
}

/** The attributes that can change the accessible name of a trigger. */
const NAME_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'aria-hidden', 'hidden', 'alt']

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
		() => (trigger instanceof Element ? readName(trigger) : ''),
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
