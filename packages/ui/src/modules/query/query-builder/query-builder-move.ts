import { createEmitter } from '../../../utilities/emitter'
import { findParent } from '../engine/query-tree'
import type { QueryGroup } from '../engine/types'

/** The place of a node: its group and its index among the children of the group. @internal */
export type QueryPlace = { groupId: string; index: number }

/**
 * The place of a node at the start of its keyboard lift: its group, and the ids
 * of the children of the group, with the node.
 *
 * @internal
 */
export type QueryOrigin = { groupId: string; ids: readonly string[] }

/**
 * The state that the groups of a builder share for a move from one group into
 * another. It keeps its identity for the life of the builder.
 *
 * @internal
 */
export type QueryMove = {
	/** The newest query tree. Call it from a handler or an effect, not from a render. */
	getRoot: () => QueryGroup
	/**
	 * The group that the live pointer drag moved its node into, or `null` while
	 * the node is in the group of the drag start.
	 */
	getDropGroupId: () => string | null
	/** Sets the group of {@link getDropGroupId}, and tells each listener when it changes. */
	setDropGroupId: (groupId: string | null) => void
	/** Adds a listener for the group of {@link getDropGroupId}, and returns the function that removes it. */
	subscribe: (listener: () => void) => () => void
	/**
	 * Marks the node that a keyboard move carries into the group. The group that
	 * then holds it lifts it and focuses its grip, so the next arrow key moves it
	 * on.
	 */
	carry: (id: string, groupId: string, lift?: boolean) => void
	/**
	 * Gives the node that a keyboard move carries into the group, and whether the
	 * group lifts it, or `null`. It ends the carry into that group. A return on
	 * Escape focuses the node and does not lift it.
	 */
	take: (groupId: string) => { id: string; lift: boolean } | null
	/**
	 * The place of the node at the start of its keyboard lift, or `null` while no
	 * step of the lift moved the node. A carry keeps it, so Escape puts the node
	 * back across groups too.
	 */
	getOrigin: (id: string) => QueryOrigin | null
	/** Sets the place of a node at the start of its keyboard lift, or clears it with `null`. */
	setOrigin: (origin: (QueryOrigin & { id: string }) | null) => void
	/** Records that a move changed the place of the node, so {@link getOrigin} gives its origin. */
	markMoved: (id: string) => void
}

/**
 * Makes the {@link QueryMove} state of one builder.
 *
 * @param getRoot - Gives the newest query tree.
 * @internal
 */
export function createQueryMove(getRoot: () => QueryGroup): QueryMove {
	let dropGroupId: string | null = null

	let carried: { id: string; groupId: string; lift: boolean } | null = null

	let origin: (QueryOrigin & { id: string }) | null = null

	let moved = false

	const changes = createEmitter()

	return {
		getRoot,
		getDropGroupId: () => dropGroupId,
		setDropGroupId: (next) => {
			if (next === dropGroupId) return

			dropGroupId = next

			changes.emit()
		},
		subscribe: changes.subscribe,
		carry: (id, groupId, lift = true) => {
			carried = { id, groupId, lift }
		},
		take: (groupId) => {
			if (carried?.groupId !== groupId) return null

			const { id, lift } = carried

			carried = null

			return { id, lift }
		},
		getOrigin: (id) => (moved && origin?.id === id ? origin : null),
		setOrigin: (next) => {
			origin = next

			moved = false
		},
		markMoved: (id) => {
			if (origin?.id === id) moved = true
		},
	}
}

/** A move of a node across the nesting of the tree. See {@link findCarry}. @internal */
export type QueryCarryWay = 'in' | 'above' | 'below' | 'out'

/**
 * The group and the index that a move takes a node to across the nesting of
 * the tree. `above` moves the node into the group just before it, as its last
 * node, and `below` into the group just after it, as its first node. `in`, the
 * move of the keyboard, is `above`, or else `below`. `out` moves the node out
 * of its group, to the place after that group in the group around it. It is
 * `null` when no such group is there.
 *
 * @internal
 */
export function findCarry(
	root: QueryGroup,
	id: string,
	way: QueryCarryWay,
): { group: QueryGroup; index: number } | null {
	const parent = findParent(root, id)

	if (parent === undefined) return null

	if (way === 'out') {
		const outer = findParent(root, parent.id)

		if (outer === undefined) return null

		return { group: outer, index: outer.children.indexOf(parent) + 1 }
	}

	const index = parent.children.findIndex((child) => child.id === id)

	const before = parent.children[index - 1]

	const above = before?.type === 'group' ? { group: before, index: before.children.length } : null

	const after = parent.children[index + 1]

	const below = after?.type === 'group' ? { group: after, index: 0 } : null

	if (way === 'above') return above

	if (way === 'below') return below

	return above ?? below
}
