'use client'

import type { ReactNode } from 'react'
import { useCallback } from 'react'
import type { SetBoundValue } from '../../hooks/use-controllable'
import { useIntl } from '../../primitives/intl/context'
import { columnLabel } from './engine/grid-column/label'
import type { GridMenuResolution } from './engine/grid-menu-targeting'
import { gridMessages } from './engine/grid-messages'
import { patchGroupIn } from './engine/grid-zone/map'
import { columnGroupMenuItems } from './grid-context-menu-utilities'
import type { GridColumnGroup } from './grid-group-types'

/**
 * Resolves the column-group band menu for a right-clicked group by its id, or
 * `null` when grouping is off or the group offers no action. The menu takes
 * the name "<group> group menu". Backs the badge
 * menu's Clear color / Manage columns items; clearing commits the recolored
 * groups through the binding {@link useGridGroup} owns. It recolors the groups
 * of the time that the item runs, because they can change while the menu is open.
 *
 * @internal
 */
export function useGridColumnGroupMenu(args: {
	groups: GridColumnGroup[]
	setGroups: (groups: SetBoundValue<GridColumnGroup[]>) => void
	/** Whether column groups are configured: off leaves the band inert. */
	enabled: boolean
	/** Opens the column-manager dialog, or `null` when none is reachable. */
	chooseColumns: (() => void) | null
	/** Label for the "Manage columns" item. */
	manageLabel: ReactNode
}): (id: string) => GridMenuResolution | null {
	const { groups, setGroups, enabled, chooseColumns, manageLabel } = args

	const intl = useIntl()

	return useCallback(
		(id: string): GridMenuResolution | null => {
			if (!enabled) return null

			const group = groups.find((candidate) => String(candidate.id) === id)

			if (!group) return null

			const items = columnGroupMenuItems({
				intl,
				group,
				onClearColor: () => setGroups((prev) => patchGroupIn(prev, group.id, { color: undefined })),
				chooseColumns,
				manageLabel,
			})

			const name = intl.formatMessage(gridMessages.groupMenu, { group: columnLabel(group) })

			return items.length > 0 ? { items, name } : null
		},
		[groups, setGroups, enabled, chooseColumns, manageLabel, intl],
	)
}
