'use client'

import type { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import type { PaletteColor } from '../../core/recipe/colors'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { gridMessages } from './engine/grid-messages'
import { applyColumnReorder } from './engine/grid-reorder-compute'
import type { ZoneMap } from './engine/grid-zone/map'
import {
	addGroupTo,
	assignColumn,
	buildManagerZones,
	groupIdFromDragId,
	isGroupDragId,
	moveBetweenZones,
	patchGroupIn,
	removeGroupFrom,
	reorderGroups,
	settleDragEnd,
	zoneMapToStores,
} from './engine/grid-zone/map'
import type { GridGroupManagerProps } from './grid-group-manager'

/** Options for {@link useGridGroupManager}. @internal */
type GridGroupManagerOptions = Pick<
	GridGroupManagerProps,
	'groups' | 'onGroupsChange' | 'columns' | 'order' | 'onOrderChange'
> & {
	/** The ids of the columns that pass the manager's filter. A drop moves only among them. */
	shown: ReadonlySet<string>
}

/** Whether the dragged item sits below the over-item's vertical midpoint (for the insertion nudge). @internal */
function isBelowOverMidpoint(event: DragOverEvent): boolean {
	const overRect = event.over?.rect

	const translated = event.active.rect.current.translated

	return !!overRect && !!translated && translated.top > overRect.top + overRect.height / 2
}

/**
 * State and handlers for the column-manager's group editor. The zones (groups +
 * ungrouped pool) and the create/remove/rename/recolor/assign actions commit
 * through `onGroupsChange`. `reorderZone` is the menu path of a reorder in one
 * zone, and it commits as a drop does. Dragging follows the house multi-container pattern
 * (see {@link Kanban}). A local {@link ZoneMap} override re-parents the active
 * column between zones live in `onDragOver`, so it never disappears and the
 * reflow animates. `onDragEnd` then settles the same-zone order and translates
 * the map back into the split stores via {@link zoneMapToStores}. `zoneMap` is
 * the render source (override while dragging, else derived from props);
 * `activeId` drives the drag overlay.
 *
 * @internal
 */
export function useGridGroupManager({
	groups,
	onGroupsChange,
	columns,
	order,
	onOrderChange,
	shown,
}: GridGroupManagerOptions) {
	const intl = useIntl()

	const baseId = useId()

	const idCounter = useRef(0)

	// The dragged column id (drives the overlay), and the live zone→ids override
	// that wins over the derived zones during a drag. Both null/absent when idle.
	const [activeId, setActiveId] = useState<string | null>(null)

	const [override, setOverride] = useState<ZoneMap | null>(null)

	const orderableIds = useMemo(() => columns.map((column) => column.id), [columns])

	const zones = useMemo(() => buildManagerZones(groups, orderableIds), [groups, orderableIds])

	// Zone→ids derived from props: the render source when idle, and the seed the
	// drag override starts from. Recomputed from the committed props after a drop,
	// so it equals the just-settled override (no flicker).
	const baseZoneMap = useMemo<ZoneMap>(
		() => Object.fromEntries(zones.map((zone) => [String(zone.id), zone.columnIds.map(String)])),
		[zones],
	)

	const zoneMap = override ?? baseZoneMap

	const addGroup = useCallback(() => {
		const taken = new Set(groups.map((group) => group.id))

		// `useId` is unique in one document only. A group that the consumer
		// restores can hold an id that an earlier session made, so the counter
		// goes past each id that a group holds.
		let id: string

		do {
			idCounter.current += 1

			id = `${baseId}-group-${idCounter.current}`
		} while (taken.has(id))

		onGroupsChange(
			addGroupTo(groups, {
				id,
				title: intl.formatMessage(gridMessages.newGroup),
				columns: [],
			}),
		)
	}, [groups, onGroupsChange, baseId, intl])

	// The editor hands these four to every zone and every column row, so each
	// keeps one identity for the mount and reads the newest groups. A rename then
	// renders no row that it does not change.
	const removeGroup = useStableEvent((id: string | number) =>
		onGroupsChange(removeGroupFrom(groups, id)),
	)

	const renameGroup = useStableEvent((id: string | number, title: string) =>
		onGroupsChange(patchGroupIn(groups, id, { title })),
	)

	const recolorGroup = useStableEvent((id: string | number, color: PaletteColor | undefined) =>
		onGroupsChange(patchGroupIn(groups, id, { color })),
	)

	const assign = useStableEvent((columnId: string | number, groupId: string | number | null) =>
		onGroupsChange(assignColumn(groups, columnId, groupId)),
	)

	const handleDragStart = useCallback(
		(event: DragStartEvent) => {
			const id = String(event.active.id)

			setActiveId(id)

			// Only a column drag needs the live zone map; a group reorder is a plain
			// single-list sort committed on drop.
			if (!isGroupDragId(id)) setOverride(baseZoneMap)
		},
		[baseZoneMap],
	)

	const handleDragOver = useCallback(
		(event: DragOverEvent) => {
			const { active, over } = event

			if (!over || isGroupDragId(String(active.id))) return

			const below = isBelowOverMidpoint(event)

			setOverride((prev) =>
				moveBetweenZones(prev ?? baseZoneMap, String(active.id), String(over.id), below),
			)
		},
		[baseZoneMap],
	)

	const commit = useCallback(
		(map: ZoneMap) => {
			const next = zoneMapToStores(groups, order, orderableIds, map)

			if (next.groups !== groups) onGroupsChange(next.groups)

			if (next.order !== order) onOrderChange(next.order)
		},
		[groups, order, orderableIds, onGroupsChange, onOrderChange],
	)

	// The menu path of a reorder in one zone. `shown` is the next order of the
	// members on the screen. A member that the filter hides keeps its slot, as in
	// the flat list. The map commits as a drop commits it.
	const reorderZone = useStableEvent((zoneId: string, shown: string[]) => {
		const moved = new Set(shown)

		commit({
			...baseZoneMap,
			[zoneId]: applyColumnReorder(baseZoneMap[zoneId] ?? [], shown, (id) =>
				moved.has(String(id)),
			).map(String),
		})
	})

	const handleDragEnd = useCallback(
		(event: DragEndEvent) => {
			const { active, over } = event

			const draggedId = String(active.id)

			if (isGroupDragId(draggedId)) {
				// Reorder the whole group to the group it was dropped on.
				const next = over
					? reorderGroups(groups, groupIdFromDragId(draggedId), groupIdFromDragId(String(over.id)))
					: groups

				if (next !== groups) onGroupsChange(next)
			} else if (over && override) {
				commit(settleDragEnd(override, draggedId, String(over.id), (id) => shown.has(id)))
			}

			setOverride(null)

			setActiveId(null)
		},
		[override, commit, groups, onGroupsChange, shown],
	)

	const handleDragCancel = useCallback(() => {
		setOverride(null)

		setActiveId(null)
	}, [])

	return {
		zones,
		zoneMap,
		activeId,
		addGroup,
		removeGroup,
		renameGroup,
		recolorGroup,
		assign,
		reorderZone,
		handleDragStart,
		handleDragOver,
		handleDragEnd,
		handleDragCancel,
	}
}
