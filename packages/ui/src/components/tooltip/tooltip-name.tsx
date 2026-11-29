'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { noop } from '../../utilities/noop'
import { useTooltipContext } from './context'

/**
 * The text of a node for its accessible name: the `aria-label` of an element,
 * or the text of its children. A node that `aria-hidden` hides gives no text.
 */
function readText(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''

	if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true') return ''

	const label = node.getAttribute('aria-label')

	if (label) return label

	return [...node.childNodes].map(readText).join('')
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

	const text = named?.length ? named.map(readText).join(' ') : readText(node)

	return text.replace(/\s+/g, ' ').trim()
}

/** The attributes that can change the accessible name of a trigger. */
const NAME_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'aria-hidden']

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
 * The accessible name of the trigger of the enclosing tooltip, as text. A
 * tooltip of `true` shows it. It follows a change of the name while the panel
 * is open, such as the "Copied" name of a `CopyButton`.
 * @internal
 */
export function TooltipName() {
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
