'use client'

import { useCallback, useMemo } from 'react'
import { useControllableBinding } from '../../hooks/use-controllable'
import { toggleItem } from '../../utilities/toggle-item'
import { EMPTY_SET } from './engine/grid-constants'
import { resolveDetailExpansion } from './engine/grid-group/resolve'
import type { GridExpandableOptions } from './grid-data-types'

/** Stable default predicate for grids that don't restrict which rows expand. @internal */
const ALWAYS_EXPANDABLE = () => true

/**
 * Resolves the {@link GridExpandableOptions} binding into master-detail state: the
 * controllable expanded-key set (uncontrolled from `defaultValue`, else an empty
 * set). The state also holds a stable per-key toggle, the detail renderer, and
 * the per-row expandability predicate. Then {@link resolveDetailExpansion} gives
 * whether it is active and the body wiring of the data rows and the group
 * leaves. The result is one
 * object while its parts hold, so the memoized body does not render again.
 *
 * @param config - The `expandable` binding, or `undefined` when the grid isn't expandable.
 * @param idScope - The grid's own id, the prefix of each panel id.
 * @param paginated - Whether the grid pages its rows after the grouping gates
 *   (see `resolveGroupingGates`); an open panel then takes no row index.
 * @internal
 */
export function useGridExpansion<T>(
	config: GridExpandableOptions<T> | undefined,
	idScope: string,
	paginated: boolean,
) {
	const [expanded, setExpanded] = useControllableBinding(config, EMPTY_SET)

	// The functional-updater form keeps the toggle referentially stable across
	// expansion edits, so the memoized rows don't churn when a panel opens.
	const toggle = useCallback(
		(key: string | number) => setExpanded((prev) => toggleItem(prev, key)),
		[setExpanded],
	)

	const active = config != null
	const render = config?.render ?? null
	const isRowExpandable = config?.isRowExpandable ?? ALWAYS_EXPANDABLE

	return useMemo(
		() =>
			resolveDetailExpansion(
				{ active, expanded, toggle, render, isRowExpandable },
				idScope,
				paginated,
			),
		[active, expanded, toggle, render, isRowExpandable, idScope, paginated],
	)
}
