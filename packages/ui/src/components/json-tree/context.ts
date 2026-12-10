'use client'

import type { RefObject } from 'react'
import { createContext } from '../../core/create-context'
import type { KeyedStore } from '../../utilities/keyed-store'
import type { JsonTreeCollapsible } from './json-tree-utilities'
import type { JsonTreeSearchIndex, JsonTreeSearchStore } from './use-json-tree-search'

type JsonTreeContextValue = {
	depth: number
	defaultExpandDepth: number
	/** Which branches open and close. Each node resolves it for its own depth. */
	collapsible: JsonTreeCollapsible
	/**
	 * The search of the tree. The entry list of each branch reads the states of
	 * its entries from the store, so a new term renders only the parts whose
	 * state changes. The term itself stays out of the context value, because a
	 * new term would render each node of the tree.
	 */
	search: JsonTreeSearchStore
	/**
	 * The search index of a term over the current `data`. It changes with `data`
	 * alone. A new value renders each node, as each node takes a new value.
	 */
	searchIndex: JsonTreeSearchIndex
	path: string
	/** Whether the tree runs from a controlled `expanded` set. */
	controlled: boolean
	/**
	 * Whether each path is in the controlled `expanded` set. A node subscribes to
	 * its own path, so a toggle renders only the nodes whose open state changed.
	 * The set itself stays out of the context value, because a new set would
	 * render each node of the tree.
	 */
	expansion: KeyedStore<string, boolean>
	/** Toggles a path in the controlled set. It keeps its identity across renders. */
	toggleExpanded: (path: string) => void
	/**
	 * Uncontrolled toggles, keyed by node path, owned above every node so they
	 * outlive one. Collapsing a branch unmounts its descendants and takes their
	 * local state with it. Without this a reopened branch would forget every
	 * expansion inside it. The controlled path over `expanded` survives that. The
	 * windowed variant seeds from it and writes through too, so a swap of the
	 * variant keeps the toggles.
	 *
	 * A ref, not state: nodes seed their local state from it on mount and write
	 * through on toggle, so the memory costs no re-render. Holding it in the
	 * context value instead would re-key every nested provider on each toggle and
	 * re-render the whole tree.
	 */
	userOpen: RefObject<Map<string, boolean>>
}

export const [JsonTreeContext, useJsonTreeContext] = createContext<JsonTreeContextValue>('JsonTree')
