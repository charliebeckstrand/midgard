'use client'

import { createContext } from '../../core/create-context'
import type { Mount } from '../../primitives/mount'

type TreeContextValue = {
	depth: number
	/** A disabled item disables each item in its group, so the group passes it down. */
	disabled: boolean
	indent: boolean
	mount: Mount
	/** Whether the current-row mark travels and the branches animate their open and close. */
	animate: boolean
}

export const [TreeContext, useTreeContext] = createContext<TreeContextValue>('Tree')

type TreePositionContextValue = {
	/** 1-based position among rendered siblings. */
	posinset?: number
	/** Number of rendered siblings at this level. */
	setsize?: number
}

/**
 * Per-item sibling position, stamped by `Tree` / `TreeItemChildren`; each
 * treeitem emits it as `aria-setsize`/`aria-posinset`. With collapsible
 * branches the DOM child count diverges from the logical set.
 */
export const [TreePositionContext, useTreePosition] = createContext<TreePositionContextValue>(
	'TreePosition',
	{ default: {} },
)
