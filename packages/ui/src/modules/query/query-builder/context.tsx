'use client'

import type { ReactNode } from 'react'
import { useCallback, useSyncExternalStore } from 'react'
import { createContext } from '../../../core/create-context'
import type { Orientation } from '../../../types/orientation'
import type { Responsive } from '../../../utilities/responsive'
import type { QueryField } from '../engine/types'
import type { QueryValueEditor } from '../query-value-editor-provider'
import type { QueryTreeActions } from '../use-query-tree'
import type { QueryBuilderDndParts } from './query-builder-dnd'
import type { QueryMove } from './query-builder-move'

/** Registers (or, with `null`, unregisters) a focusable control under `key`. @internal */
export type FocusRegister = (key: string, el: HTMLElement | null) => void

/** Field configuration shared down the tree: the field list, a name lookup, and the disabled flag. Stable across tree edits. @internal */
export type QueryBuilderStateContextValue = {
	fields: QueryField[]
	getField: (name: string) => QueryField | undefined
	disabled: boolean
	/** When false, the "Add group" action is hidden so the query stays a flat rule list. @defaultValue true */
	allowGroups: boolean
	/** When false, rules omit their field selector: for a single fixed field. @defaultValue true */
	fieldSelector: boolean
	/** The axis of the parts of each rule, single or per breakpoint. */
	orientation: Responsive<Orientation>
	/** When true, the query keeps at least one rule: a group's last rule hides its remove control. @defaultValue false */
	requireRule: boolean
	/** When true, each node that can move shows a drag grip, and a node moves among its siblings and into other groups. @defaultValue false */
	reorderable: boolean
	/** The parts of the pointer drag. Absent while the builder does not reorder, or until their module arrives. */
	dnd?: QueryBuilderDndParts
}

/** Tree-edit actions provided to rule/group consumers; referentially stable across edits. Aliases the headless {@link QueryTreeActions}. @internal */
export type QueryBuilderActionsContextValue = QueryTreeActions

// Config (state) and actions are stable across tree edits, so a sibling rule
// edit does not render a consumer that reads only configuration.

const [QueryBuilderStateContext, useQueryBuilderState] =
	createContext<QueryBuilderStateContextValue>('QueryBuilderState')

const [QueryBuilderActionsContext, useQueryBuilderActions] =
	createContext<QueryBuilderActionsContextValue>('QueryBuilderActions')

// Focus registry: rules/groups register their remove (and add) controls by key;
// removal uses the registry to move focus to a surviving neighbor.
const [QueryBuilderFocusContext, useQueryBuilderFocus] =
	createContext<FocusRegister>('QueryBuilderFocus')

// The move of a node from one group into another: the group that a pointer
// drag moved its node into, and the node that a keyboard move carries.
const [QueryBuilderMoveContext, useQueryBuilderMove] = createContext<QueryMove>('QueryBuilderMove')

export { useQueryBuilderActions, useQueryBuilderMove, useQueryBuilderState }

/** The custom value editors of the builders below a `QueryValueEditorProvider`, by key. @internal */
export type QueryValueEditors = Readonly<Record<string, QueryValueEditor>>

export const [QueryValueEditorsContext, useQueryValueEditors] = createContext<QueryValueEditors>(
	'QueryValueEditors',
	{ default: {} },
)

/**
 * The custom value editor of `field`, or `undefined` when the field names no
 * key or no provider holds its key.
 *
 * @internal
 */
export function useQueryValueEditor(field: QueryField): QueryValueEditor | undefined {
	const editors = useQueryValueEditors()

	return field.editor && Object.hasOwn(editors, field.editor) ? editors[field.editor] : undefined
}

/**
 * Whether the live pointer drag moved its node into the group `groupId` from
 * another group. Only the group that the node enters or leaves renders again.
 *
 * @internal
 */
export function useDropTarget(groupId: string): boolean {
	const { subscribe, getDropGroupId } = useQueryBuilderMove()

	return useSyncExternalStore(
		subscribe,
		() => getDropGroupId() === groupId,
		() => false,
	)
}

/**
 * Callback ref that registers the element under `key` for the lifetime it's
 * mounted. Memoized on `key`; the ref identity stays stable across renders.
 *
 * @internal
 */
export function useFocusableRef(key: string) {
	const register = useQueryBuilderFocus()

	return useCallback((el: HTMLElement | null) => register(key, el), [register, key])
}

/** The component-level provider wires the four contexts. @internal */
export function QueryBuilderProvider({
	state,
	actions,
	register,
	move,
	children,
}: {
	state: QueryBuilderStateContextValue
	actions: QueryBuilderActionsContextValue
	register: FocusRegister
	move: QueryMove
	children: ReactNode
}) {
	return (
		<QueryBuilderActionsContext value={actions}>
			<QueryBuilderStateContext value={state}>
				<QueryBuilderFocusContext value={register}>
					<QueryBuilderMoveContext value={move}>{children}</QueryBuilderMoveContext>
				</QueryBuilderFocusContext>
			</QueryBuilderStateContext>
		</QueryBuilderActionsContext>
	)
}
