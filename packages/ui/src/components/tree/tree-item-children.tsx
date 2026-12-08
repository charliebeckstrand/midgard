'use client'

import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { createElement, isValidElement, useLayoutEffect, useMemo } from 'react'
import { dataAttr } from '../../core/data-attr'
import { useFocusPanelReturn } from '../../primitives/focus/use-focus-panel-return'
import * as m from '../../primitives/motion/motion-elements'
import type { MountPresenceMotion } from '../../primitives/mount/mount-presence'
import { MountPresence } from '../../primitives/mount/mount-presence'
import { useMountHold } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/tree'
import { flattenFragments } from '../../utilities/children'
import { TreeContext, TreePositionContext, useTreeContext } from './context'
import { ITEM_SELECTOR } from './tree-constants'

/**
 * Stamps each element child with its 1-based sibling position via
 * `TreePositionContext`, feeding the items' `aria-posinset`/`aria-setsize`.
 * The children of a Fragment count as siblings at this level, because a
 * Fragment adds no tree level.
 */
export function stampTreePositions(children: ReactNode): ReactNode {
	const items = flattenFragments(children)

	const setsize = items.filter(({ node }) => isValidElement(node)).length

	let index = 0

	return items.map(({ node, key }) => {
		if (!isValidElement(node)) return node

		index += 1

		return createElement(TreePositionContext, { key, value: { posinset: index, setsize } }, node)
	})
}

/**
 * When an item of a closed group holds the Tab stop, demotes that item and
 * gives the stop to the branch row that owns the group.
 *
 * @remarks
 * Only the stop changes. A disabled row has no `tabindex`, so it takes no
 * focus, and a `-1` would make it focusable by a click.
 */
function seatStopOnBranch(group: HTMLElement | null): void {
	const items = group ? Array.from(group.querySelectorAll<HTMLElement>(ITEM_SELECTOR)) : []

	const stop = items.find((item) => item.tabIndex === 0)

	if (!stop) return

	stop.tabIndex = -1

	const branch = group && branchRow(group)

	if (branch) branch.tabIndex = 0
}

/** The row of the branch that owns `group`. */
function branchRow(group: HTMLElement): HTMLElement | null {
	return group.closest('[data-slot="tree-item"]')?.querySelector<HTMLElement>(ITEM_SELECTOR) ?? null
}

/**
 * The ref of a group. As React removes the group, its cleanup gives the Tab
 * stop of an item in the group to the branch row. React calls the cleanup
 * before it removes the element, so the items are still in the document. A
 * group of a tree with `animate` off leaves in the commit that closes it, so
 * the effect of the close finds no group.
 */
function seatStopOnRemove(group: HTMLDivElement | null) {
	return () => seatStopOnBranch(group)
}

/** Hoisted: `TreeItemChildren` renders once per branch, and these never vary. */
const DEFER = { defer: true } as const

const SWAP = { defer: false } as const

type TreeItemChildrenProps = {
	/** The id that the treeitem row refers to through `aria-owns`. */
	id: string
	open: boolean
	/** Whether the branch is disabled. Each item of the group is then disabled too. */
	disabled: boolean
	label: ReactNode
	children: ReactNode
}

/**
 * A branch's collapsible `role="group"`. Under the tree's `mount` policy a
 * closed branch either unmounts (`active`) or rests in `<Activity mode="hidden">`
 * (`lazy`, `always`).
 *
 * @remarks
 * A held group stays mounted, so its items keep their own uncontrolled open
 * state across a parent's collapse. That is the reason the policy exists. Under
 * each policy the group animates between its open and closed states in place.
 * It unmounts or rests only once the closing height transition lands, since an
 * unmount or `display: none` cannot animate. In a tree with `animate` off, the
 * group opens and closes at once.
 *
 * @internal
 */
export function TreeItemChildren({ id, open, disabled, label, children }: TreeItemChildrenProps) {
	const { depth, indent, mount, animate } = useTreeContext()

	const hold = useMountHold(open, mount, animate ? DEFER : SWAP)

	const childContextValue = useMemo(
		() => ({ depth: depth + 1, disabled, indent, mount, animate }),
		[depth, disabled, indent, mount, animate],
	)

	// A held group that closes stays mounted, and roving does not see its
	// `data-open` change. When a caller closes it while one of its items holds
	// the Tab stop, that item keeps the stop in a hidden group, and Tab skips the
	// tree. Move the stop to the branch row that closed.
	useLayoutEffect(() => {
		if (!open) seatStopOnBranch(document.getElementById(id))
	}, [open, id])

	// A close with the focus in the group gives the focus to the branch row.
	const returnRef = useFocusPanelReturn(open, branchRow)

	const setGroup = useComposedRefs(seatStopOnRemove, returnRef)

	const groupProps = {
		id,
		role: 'group',
		'aria-label': typeof label === 'string' ? label : undefined,
		'data-slot': 'tree-group',
		// Roving skips the items of a group without this mark. See `ROVING_ITEM_SELECTOR`.
		'data-open': dataAttr(open),
		className: k({ indent }).group,
	}

	const group = (motionProps: MountPresenceMotion) => (
		<TreeContext value={childContextValue}>
			<m.div ref={setGroup} {...groupProps} {...motionProps}>
				{stampTreePositions(children)}
			</m.div>
		</TreeContext>
	)

	// With `animate` off, the group goes to each target at once and its hold
	// does not wait. The group keeps its motion props, so a change of `animate`
	// keeps the group and the state of its items, and a move in progress lands.
	return (
		<MountPresence open={open} hold={hold} preset={animate ? k.motion : k.still} name="tree-group">
			{group}
		</MountPresence>
	)
}
