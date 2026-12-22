'use client'

import type {
	Announcements,
	CollisionDetection,
	DroppableContainer,
	KeyboardCoordinateGetter,
	UniqueIdentifier,
} from '@dnd-kit/core'
import {
	DndContext,
	MeasuringStrategy,
	closestCenter,
	closestCorners,
	useDroppable,
} from '@dnd-kit/core'
import {
	SortableContext,
	sortableKeyboardCoordinates,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { ArrowUpDown, Plus, Trash } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { Button } from '../../components/button'
import { Card, CardBody, CardHeader } from '../../components/card'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { Input } from '../../components/input'
import type { MenuMoveItem } from '../../components/menu/menu-move'
import { announce } from '../../core/announcer'
import { cn } from '../../core/cn'
import { createContext } from '../../core/create-context'
import { dataAttr } from '../../core/data-attr'
import type { PaletteColor } from '../../core/recipe/colors'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { IntlMessage } from '../../primitives/intl'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import type { IntlShape } from '../../primitives/intl/types'
import { PortalDragOverlay } from '../../primitives/portal/portal-drag-overlay'
import { sortableMessages, sortablePickedUpText } from '../../primitives/sortable/sortable-messages'
import { useSortableContext } from '../../primitives/sortable/use-sortable-context'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { k } from '../../recipes/kata/grid-group'
import { sameElements } from '../../utilities/same-elements'
import { columnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import type { GridItemMoves } from './engine/grid-reorder-move'
import type { GridGroupManagerZone, ZoneMap } from './engine/grid-zone/map'
import {
	GROUP_PREFIX,
	UNGROUPED,
	findZoneId,
	groupIdFromDragId,
	isGroupDragId,
	zoneDropId,
} from './engine/grid-zone/map'
import { GridColumnPinControl } from './grid-column-pin-control'
import type { PinColumn } from './grid-context-menu-utilities'
import type { GridColumnGroup } from './grid-group-types'
import { GridManagerCheckboxRow } from './grid-manager-checkbox-row'
import { GridManagerColorMenu } from './grid-manager-color-menu'
import { GridManagerGrip } from './grid-manager-grip'
import { GridManagerMoveMenu } from './grid-manager-move-menu'
import type { GridColumnManagerItem } from './types'
import { isColumnShown } from './use-grid-column-visibility'
import { useGridGroupManager } from './use-grid-group-manager'
import { useGridItemMoves } from './use-grid-item-moves'
import { useGridZoneSortable } from './use-grid-zone-sortable'

/**
 * Whether droppable `containerId` belongs to the same sortable as the active
 * drag `activeId`: both group ids, or both zone/column ids. The partition that
 * keeps a group drag away from column slots and vice versa: shared by
 * {@link groupAwareCollision} (pointer) and {@link groupAwareKeyboardCoordinates}
 * (keyboard).
 *
 * @internal
 */
function sameDragKind(activeId: string, containerId: string): boolean {
	return isGroupDragId(activeId) === isGroupDragId(containerId)
}

/**
 * Collision detection that keeps the two sortables apart. A group drag only
 * considers group droppables, and a column drag only the zone/column droppables.
 * A dragged group therefore never targets a column slot, and vice versa. Group reorder uses
 * `closestCenter` (a plain vertical list); column moves use `closestCorners`,
 * which resolves empty zones (see the multi-container notes in `useGridGroupManager`).
 *
 * @internal
 */
const groupAwareCollision: CollisionDetection = (args) => {
	const activeId = String(args.active.id)

	const droppableContainers = args.droppableContainers.filter((container) =>
		sameDragKind(activeId, String(container.id)),
	)

	return (isGroupDragId(activeId) ? closestCenter : closestCorners)({
		...args,
		droppableContainers,
	})
}

/**
 * Keyboard coordinate getter that scopes arrow-key reordering to the active
 * drag's own sortable: the keyboard analogue of {@link groupAwareCollision}.
 * The `sortableKeyboardCoordinates` weighs every droppable in the context. The
 * group and column droppables share one `DndContext`. A lifted group's first
 * arrow press therefore lands on an intervening column row or zone, rather than
 * the next group. The group-only `groupAwareCollision` then reads no change, and
 * the reorder stalls until a second press. Restricting the candidate droppables to
 * the active drag's kind steps straight to the next group (or column) on the
 * first press.
 *
 * @internal
 */
export const groupAwareKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
	const activeId = String(args.active)

	const { droppableContainers } = args.context

	// Rebuild the same map class holding only same-kind droppables, so the getter
	// (which reads `.getEnabled()` and `.get()`) sees a genuine map with its
	// candidates already scoped: no group/column cross-targeting.
	const Scoped = droppableContainers.constructor as new (
		entries: Iterable<[UniqueIdentifier, DroppableContainer]>,
	) => typeof droppableContainers

	const scoped = new Scoped(
		[...droppableContainers].filter(([id]) => sameDragKind(activeId, String(id))),
	)

	return sortableKeyboardCoordinates(event, {
		...args,
		context: { ...args.context, droppableContainers: scoped },
	})
}

/**
 * Reads the groups of the editor, for the "Move to" items of a column row. A
 * row reads them only when its menu opens. The reader keeps one identity, so a
 * rename renders no row.
 *
 * @internal
 */
const [GroupManagerGroupsContext, useGroupManagerGroups] =
	createContext<() => GridColumnGroup[]>('GridGroupManagerGroups')

/**
 * Whether the editor renders the drag grips of its groups and column rows (see
 * {@link GridGroupManagerProps.reorderable}).
 *
 * @internal
 */
const [GroupManagerReorderableContext, useGroupManagerReorderable] = createContext<boolean>(
	'GridGroupManagerReorderable',
)

/** The key of a group, as the group moves read it. @internal */
const groupKey = (group: GridColumnGroup) => String(group.id)

/** The key of a column row, as the zone moves read it: the live id itself. @internal */
const rowKey = (id: string) => id

/** Props for {@link GridGroupManager}. @internal */
export type GridGroupManagerProps = {
	groups: GridColumnGroup[]
	onGroupsChange: (groups: GridColumnGroup[]) => void
	/** Orderable (non-frozen) data columns, in display order. */
	columns: GridColumnManagerItem[]
	/**
	 * Whether a column passes the manager's filter: the whole set when no query is
	 * typed. Resolved here to the ids that pass, which is all a zone needs. It
	 * renders the members it holds among them, and keeps its full membership behind
	 * them. The zone map is also what commits group membership on drop.
	 */
	matches: (item: GridColumnManagerItem) => boolean
	/** The user-hidden set; a row's checkbox reflects and toggles it. */
	hidden: Set<string | number>
	onToggle: (id: string | number) => void
	/** Pins a column to an edge. Its presence gives each column row a pin control. */
	onPinChange?: PinColumn
	/** Current column order; a within-ungrouped drag reorders it. */
	order: (string | number)[]
	/** Commits the next column order after a within-ungrouped reorder. */
	onOrderChange: (order: (string | number)[]) => void
	/**
	 * Renders the drag grips of the columns and the groups, and the place moves
	 * of their move menus. When `false`, the editor renders no grip, and a
	 * column changes its group only through its "Move to" items.
	 */
	reorderable: boolean
}

/**
 * The dnd-kit announcements of the group editor, in the language of `intl`. Each names the
 * column or the group, and the zone or the position it lands in, never the generated id that
 * dnd-kit reads by default.
 *
 * @param intl - The intl of the reader.
 * @param groups - The groups in their order.
 * @param columnsById - The columns by their stringified id.
 * @param zoneMap - The live zone map, which says the zone that holds each column.
 * @internal
 */
export function groupManagerAnnouncements(
	intl: IntlShape,
	groups: readonly GridColumnGroup[],
	columnsById: ReadonlyMap<string, GridColumnManagerItem>,
	zoneMap: ZoneMap,
): Announcements {
	const groupIndex = (id: string) => groups.findIndex((group) => String(group.id) === id)

	const groupName = (id: string) => {
		const group = groups[groupIndex(id)]

		return intl.formatMessage(gridMessages.columnGroupName, {
			group: group ? columnLabel(group) : id,
		})
	}

	const name = (id: UniqueIdentifier) => {
		const key = String(id)

		if (isGroupDragId(key)) return groupName(groupIdFromDragId(key))

		const column = columnsById.get(key)

		return intl.formatMessage(gridMessages.columnName, {
			column: column ? columnLabel(column) : key,
		})
	}

	// A column lands in a zone. A group lands at a position in the group list.
	const place = (active: UniqueIdentifier, over: UniqueIdentifier) => {
		const key = String(over)

		if (isGroupDragId(String(active))) {
			return intl.formatMessage(gridMessages.groupPosition, {
				position: groupIndex(groupIdFromDragId(key)) + 1,
				total: groups.length,
			})
		}

		const zone = findZoneId(zoneMap, key)

		if (zone === undefined) return intl.formatMessage(gridMessages.editor)

		return zone === UNGROUPED ? intl.formatMessage(gridMessages.ungrouped) : groupName(zone)
	}

	return {
		onDragStart: ({ active }) => sortablePickedUpText(intl, name(active.id)),
		onDragOver: ({ active, over }) =>
			over
				? intl.formatMessage(gridMessages.isOver, {
						item: name(active.id),
						place: place(active.id, over.id),
					})
				: undefined,
		onDragEnd: ({ active, over }) =>
			over
				? intl.formatMessage(gridMessages.droppedIn, {
						item: name(active.id),
						place: place(active.id, over.id),
					})
				: intl.formatMessage(gridMessages.droppedWhereStarted, { item: name(active.id) }),
		onDragCancel: ({ active }) =>
			intl.formatMessage(gridMessages.returnedWhereStarted, { item: name(active.id) }),
	}
}

/**
 * The column-manager's group editor: a "New group" button, a zone per group, and
 * an ungrouped pool. Each zone carries a name {@link Input}, a color
 * {@link Menu}, a remove button, and its member columns. Columns drag between zones (pointer or
 * keyboard) to change membership. Each row also carries a move menu, the path of
 * the drag with no drag (WCAG 2.5.7), and with `onPinChange` a pin control. The move menu moves the column up or down in its zone,
 * and its "Move to" items move the column to another group. Each group also has
 * a move menu that moves the group in the list of groups. A menu move commits
 * through the path of a drop. Without `reorderable`, the editor drops the grips
 * and the place moves, and the "Move to" items are the only way to change a group. Group
 * edits commit through `onGroupsChange`; visibility stays on the shared hidden
 * set. Under the manager's filter each zone renders only its matching members,
 * holding the rest in place (see `matches`).
 *
 * @internal
 */
export function GridGroupManager({
	groups,
	onGroupsChange,
	columns,
	matches,
	hidden,
	onToggle,
	onPinChange,
	order,
	onOrderChange,
	reorderable,
}: GridGroupManagerProps) {
	// The filter resolved once, to the ids that pass it, so each zone selects its
	// rows by lookup rather than re-running the predicate over its own members, and
	// a drop moves only among them.
	const visibleColumnIds = useMemo(
		() => new Set(columns.filter(matches).map((column) => String(column.id))),
		[columns, matches],
	)

	const manager = useGridGroupManager({
		groups,
		onGroupsChange,
		columns,
		order,
		onOrderChange,
		shown: visibleColumnIds,
	})

	// String-keyed lookup so a zone (whose live ids are stringified) and the drag
	// overlay can resolve a column id back to its manager item.
	const byId = useMemo(
		() => new Map(columns.map((column) => [String(column.id), column])),
		[columns],
	)

	const activeItem = manager.activeId ? byId.get(manager.activeId) : undefined

	// The group zones (sortable) and the fixed ungrouped pool that leads them.
	const groupZones = manager.zones.filter((zone) => zone.group)

	const ungroupedZone = manager.zones.find((zone) => !zone.group)

	// A rename gives a new list of the same group ids. The held list keeps the
	// value of the group sortable, so the rows under it do not render.
	const groupSortIds = useStableValue(
		groupZones.map((zone) => `${GROUP_PREFIX}${zone.id}`),
		sameElements,
	)

	const rootRef = useRef<HTMLDivElement>(null)

	const newGroupRef = useRef<HTMLButtonElement>(null)

	// The group that Remove group took out, and its index, until the commit that
	// drops its zone. The focused remove button goes with the zone.
	const removedRef = useRef<{ id: string | number; index: number } | null>(null)

	const readGroups = useStableEvent(() => groups)

	const removeGroup = useStableEvent((id: string | number) => {
		removedRef.current = { id, index: groups.findIndex((group) => group.id === id) }

		manager.removeGroup(id)
	})

	// The next group's name input takes focus, else the previous one, else New group.
	useLayoutEffect(() => {
		const removed = removedRef.current

		removedRef.current = null

		if (!removed || groups.some((group) => group.id === removed.id)) return

		const names = rootRef.current?.querySelectorAll<HTMLInputElement>('[data-group-name]')

		const successor = names?.[removed.index] ?? names?.[removed.index - 1] ?? newGroupRef.current

		focusFromInput(successor)
	}, [groups])

	// The column that a "Move to" item moves, or whose Move trigger held focus as
	// its row unmounted. The move remounts the row in another zone, and the new row
	// takes focus on its Move trigger in the same commit.
	const movedRef = useRef<string | number | null>(null)

	// The rows run their layout effects first, so a record that no row took is
	// dropped here, and no later mount of that row takes focus.
	useLayoutEffect(() => {
		movedRef.current = null
	})

	const intl = useIntl()

	const describeGroup = useCallback(
		(group: GridColumnGroup) =>
			intl.formatMessage(gridMessages.columnGroupName, { group: columnLabel(group) }),
		[intl],
	)

	// The menu path of a drop in another zone, with the words of that drop. The
	// focus is in the menu at the action, so the action records the column.
	const assign = useStableEvent((columnId: string | number, groupId: string | number | null) => {
		movedRef.current = columnId

		manager.assign(columnId, groupId)

		const group = groups.find((candidate) => candidate.id === groupId)

		announce(
			intl.formatMessage(gridMessages.droppedIn, {
				item: intl.formatMessage(gridMessages.columnName, {
					column: columnLabel(byId.get(String(columnId)) ?? { id: columnId }),
				}),
				place: group ? describeGroup(group) : intl.formatMessage(gridMessages.ungrouped),
			}),
			{ assertive: true },
		)
	})

	// The menu path of the group drag, with the commit of a group drop. A group
	// drop reports the groups alone, so the menu drops the move.
	const commitGroups = useCallback(
		(next: GridColumnGroup[]) => onGroupsChange(next),
		[onGroupsChange],
	)

	const groupMoves = useGridItemMoves({
		items: groups,
		getKey: groupKey,
		commit: commitGroups,
		describe: describeGroup,
	})

	const shared = {
		byId,
		visibleColumnIds,
		groups,
		hidden,
		onToggle,
		onPinChange,
		renameGroup: manager.renameGroup,
		recolorGroup: manager.recolorGroup,
		removeGroup,
		assign,
		reorderZone: manager.reorderZone,
		movedRef,
	}

	const announcements = useMemo(
		() => groupManagerAnnouncements(intl, groups, byId, manager.zoneMap),
		[intl, groups, byId, manager.zoneMap],
	)

	// The grips start no drag under a lock, and a drag that a lock overtakes ends
	// as a cancel at its drop. The cancel drops the live zone map.
	const { contextProps } = useSortableContext({
		keyboard: 'sensor',
		keyboardCoordinateGetter: groupAwareKeyboardCoordinates,
		announcements,
		dragging: manager.activeId != null,
	})

	return (
		<GroupManagerGroupsContext value={readGroups}>
			<GroupManagerReorderableContext value={reorderable}>
				<DndContext
					{...contextProps}
					collisionDetection={groupAwareCollision}
					measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
					onDragStart={manager.handleDragStart}
					onDragOver={manager.handleDragOver}
					onDragEnd={manager.handleDragEnd}
					onDragCancel={manager.handleDragCancel}
				>
					<div ref={rootRef} className={k().manager.base}>
						{ungroupedZone && (
							<GridGroupManagerZoneView
								zone={ungroupedZone}
								columnIds={manager.zoneMap[UNGROUPED] ?? []}
								{...shared}
							/>
						)}

						{/* Groups reorder as a vertical list, dragged by the handle beside each
					    name; the grid's group order follows this order. */}
						<SortableContext items={groupSortIds} strategy={verticalListSortingStrategy}>
							{/* A list, so assistive tech reads the count of the groups. With no
						    group, no empty list adds a gap to the stack. */}
							{groupZones.length > 0 && (
								<ul className={k().manager.groups}>
									{groupZones.map((zone) => (
										<GridGroupManagerGroupZone
											key={zone.id}
											zone={zone}
											columnIds={manager.zoneMap[String(zone.id)] ?? []}
											groupMoves={reorderable && groups.length > 1 ? groupMoves : null}
											{...shared}
										/>
									))}
								</ul>
							)}
						</SortableContext>

						<Button
							ref={newGroupRef}
							type="button"
							variant="plain"
							onClick={manager.addGroup}
							className="self-start"
						>
							<Icon icon={Plus} />
							{intl.formatMessage(gridMessages.newGroup)}
						</Button>
					</div>

					{/* The dragged row's stand-in: a full, inert clone of the grip, disabled
				    checkbox, and label. The source row can therefore hide while dragging,
				    without the checkbox appearing to vanish. Mounted always; child gated on drag. */}
					<PortalDragOverlay>
						{activeItem ? (
							<GridGroupManagerColumnRowOverlay
								item={activeItem}
								checked={isColumnShown(activeItem, hidden)}
							/>
						) : null}
					</PortalDragOverlay>
				</DndContext>
			</GroupManagerReorderableContext>
		</GroupManagerGroupsContext>
	)
}

/** Props for {@link GridGroupManagerZoneView}. @internal */
type GridGroupManagerZoneViewProps = {
	zone: GridGroupManagerZone
	/** The zone's live member ids (stringified), from the drag-aware zone map. */
	columnIds: string[]
	/** Shared id → item lookup (string-keyed to match the live ids). */
	byId: Map<string, GridColumnManagerItem>
	/** Ids passing the manager's filter; the zone renders the members it holds among them. */
	visibleColumnIds: Set<string>
	groups: GridColumnGroup[]
	hidden: Set<string | number>
	onToggle: (id: string | number) => void
	onPinChange: PinColumn | undefined
	renameGroup: (id: string | number, title: string) => void
	recolorGroup: (id: string | number, color: PaletteColor | undefined) => void
	removeGroup: (id: string | number) => void
	assign: (columnId: string | number, groupId: string | number | null) => void
	/** Commits the next order of the members of a zone that are on the screen. */
	reorderZone: (zoneId: string, shown: string[]) => void
	/** The column whose new row takes the focus on its Move trigger. */
	movedRef: RefObject<string | number | null>
	/** The group-reorder drag handle, placed ahead of the name Input; absent on the ungrouped pool. */
	handle?: ReactNode
	/** The menu moves of the groups, or `null` when the groups do not reorder. */
	groupMoves?: GridItemMoves | null
}

/**
 * A group zone wrapped as a sortable item: the group reorders as a unit, dragged
 * by the handle beside its name. Sorts in place (one vertical list), so it dims
 * rather than hides while dragging.
 *
 * @internal
 */
function GridGroupManagerGroupZone(props: GridGroupManagerZoneViewProps) {
	const intl = useIntl()

	const { setNodeRef, setActivatorNodeRef, attributes, listeners, style, dragging } =
		useGridZoneSortable(`${GROUP_PREFIX}${props.zone.id}`)

	const handle = useGroupManagerReorderable() && (
		<GridManagerGrip
			sortable={{ setActivatorNodeRef, attributes, listeners, dragging }}
			label={intl.formatMessage(gridMessages.groupHandle, {
				group: props.zone.group ? columnLabel(props.zone.group) : '',
			})}
		/>
	)

	return (
		<li ref={setNodeRef} style={style} data-dragging={dataAttr(dragging)}>
			<GridGroupManagerZoneView {...props} handle={handle} />
		</li>
	)
}

/** One droppable zone: a group (with its config header) or the ungrouped pool, holding its column rows. @internal */
function GridGroupManagerZoneView({
	zone,
	columnIds,
	byId,
	visibleColumnIds,
	groups,
	hidden,
	onToggle,
	onPinChange,
	renameGroup,
	recolorGroup,
	removeGroup,
	assign,
	reorderZone,
	movedRef,
	handle,
	groupMoves = null,
}: GridGroupManagerZoneViewProps) {
	const intl = useIntl()

	const reorderable = useGroupManagerReorderable()

	const { setNodeRef } = useDroppable({ id: zoneDropId(zone.id) })

	// The zone's matching members: all of them with no query typed. Both the render
	// and the sortable run off these, so a drag animates over the rows on screen;
	// `columnIds` stays whole behind them, which is what a drop commits from.
	const filteredIds = useMemo(
		() => columnIds.filter((id) => visibleColumnIds.has(id)),
		[columnIds, visibleColumnIds],
	)

	// A rename gives each zone a new list of the same ids. The held list keeps the
	// sortable context of the zone, so the context renders no row.
	const visibleIds = useStableValue(filteredIds, sameElements)

	const describe = useCallback(
		(id: string) =>
			intl.formatMessage(gridMessages.columnName, { column: columnLabel(byId.get(id) ?? { id }) }),
		[intl, byId],
	)

	const commitOrder = useStableEvent((shown: string[]) => reorderZone(String(zone.id), shown))

	// The menu path of the drag in this zone, over the rows on the screen. The
	// moves keep their identity through a rename, so a rename renders no row.
	const moves = useGridItemMoves({
		items: visibleIds,
		getKey: rowKey,
		commit: commitOrder,
		describe,
	})

	const rowMoves = reorderable && visibleIds.length > 1 ? moves : null

	// Colors already taken by other groups: offered disabled, so a color maps to
	// at most one group. Memoized so a drag/hover re-render doesn't rescan every
	// group in every zone.
	const usedColors = useMemo(
		() =>
			new Set(groups.flatMap((group) => (group.id === zone.group?.id ? [] : (group.color ?? [])))),
		[groups, zone.group?.id],
	)

	const emptyLabel = intl.formatMessage(
		zone.group ? gridMessages.noColumnsInGroup : gridMessages.noUngroupedColumns,
	)

	return (
		<Card
			ref={setNodeRef}
			// A colored group tints its Card outline to match; the ungrouped pool and
			// colorless groups keep the default neutral outline.
			className={cn(k().manager.zone.base, k({ color: zone.group?.color }).outline)}
		>
			<CardHeader>
				{zone.group ? (
					<GridGroupManagerZoneHeader
						group={zone.group}
						handle={handle}
						moves={groupMoves}
						usedColors={usedColors}
						renameGroup={renameGroup}
						recolorGroup={recolorGroup}
						removeGroup={removeGroup}
					/>
				) : (
					<IntlMessage message={gridMessages.ungrouped} />
				)}
			</CardHeader>

			<CardBody>
				{visibleIds.length === 0 ? (
					// A zone whose members are all filtered out reads as a search result, not
					// as an empty group: it still holds the columns it holds. An `output`
					// (implicit `role="status"`) so emptying one zone is announced even while
					// the rest of the editor still has matches.
					<output className={k().manager.zone.empty}>
						{columnIds.length > 0 ? intl.formatMessage(intlMessages.noResults) : emptyLabel}
					</output>
				) : (
					<SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
						<ul className={k().manager.zone.rows}>
							{visibleIds.map((id) => {
								const item = byId.get(id)

								if (!item) return null

								return (
									<GridGroupManagerColumnRow
										key={id}
										item={item}
										zoneId={zone.id}
										movable={groups.length > 0}
										moves={rowMoves}
										hidden={hidden}
										onToggle={onToggle}
										onPinChange={onPinChange}
										assign={assign}
										movedRef={movedRef}
									/>
								)
							})}
						</ul>
					</SortableContext>
				)}
			</CardBody>
		</Card>
	)
}

/** Props for {@link GridGroupManagerZoneHeader}. @internal */
type GridGroupManagerZoneHeaderProps = {
	group: GridColumnGroup
	/** The group-reorder drag handle, rendered leading the name Input. */
	handle?: ReactNode
	/** The menu moves of the groups, or `null` when the groups do not reorder. */
	moves: GridItemMoves | null
	/** Colors already used by other groups; offered disabled so each maps to one group. */
	usedColors: Set<PaletteColor>
	renameGroup: (id: string | number, title: string) => void
	recolorGroup: (id: string | number, color: PaletteColor | undefined) => void
	removeGroup: (id: string | number) => void
}

/**
 * A group zone's config header: the reorder handle, name Input, move menu,
 * color Menu, and remove button. The move menu is the path of the handle with
 * no drag.
 *
 * @internal
 */
function GridGroupManagerZoneHeader({
	group,
	handle,
	moves,
	usedColors,
	renameGroup,
	recolorGroup,
	removeGroup,
}: GridGroupManagerZoneHeaderProps) {
	const intl = useIntl()

	const label = columnLabel(group)

	return (
		<div className={k().manager.zone.header}>
			{handle}

			<Input
				className={k().manager.zone.name}
				data-group-name=""
				aria-label={intl.formatMessage(gridMessages.groupNameFor, { group: label })}
				placeholder={intl.formatMessage(gridMessages.groupName)}
				value={typeof group.title === 'string' ? group.title : ''}
				onChange={(event) => renameGroup(group.id, event.target.value)}
			/>

			{moves && (
				<GridManagerMoveMenu itemKey={String(group.id)} moves={moves}>
					<IconButton
						aria-label={intl.formatMessage(gridMessages.moveGroupNamed, { group: label })}
						icon={ArrowUpDown}
					/>
				</GridManagerMoveMenu>
			)}

			<GridManagerColorMenu
				label={label}
				color={group.color}
				usedColors={usedColors}
				onRecolor={(color) => recolorGroup(group.id, color)}
			/>

			<IconButton
				color="red"
				aria-label={intl.formatMessage(gridMessages.removeGroupNamed, { group: label })}
				icon={Trash}
				onClick={() => removeGroup(group.id)}
			/>
		</div>
	)
}

/** Props for {@link GridGroupManagerColumnRow}. @internal */
type GridGroupManagerColumnRowProps = {
	item: GridColumnManagerItem
	zoneId: string | number
	/** Whether a group exists to move the column into or out of. */
	movable: boolean
	/** The menu moves of the zone, or `null` when the column does not change its place. */
	moves: GridItemMoves | null
	hidden: Set<string | number>
	onToggle: (id: string | number) => void
	onPinChange: PinColumn | undefined
	assign: (columnId: string | number, groupId: string | number | null) => void
	/** The column whose new row takes the focus on its Move trigger. */
	movedRef: RefObject<string | number | null>
}

/**
 * One column row inside a zone: drag grip, visibility checkbox, a move menu,
 * and a pin control where the manager can pin. The menu moves the column in its zone, and its "Move to" items move
 * the column to another group. The row is memoized, and its props keep their identity through a
 * rename, so a rename renders no row.
 *
 * @internal
 */
const GridGroupManagerColumnRow = memo(function GridGroupManagerColumnRow({
	item,
	zoneId,
	movable,
	moves,
	hidden,
	onToggle,
	onPinChange,
	assign,
	movedRef,
}: GridGroupManagerColumnRowProps) {
	// The shared sortable hides the source row (`opacity: 0`) while it drags, and
	// the editor's `<DragOverlay>` stands in, as in List and Kanban.
	const { setNodeRef, setActivatorNodeRef, attributes, listeners, style, dragging } =
		useSortableItem({ id: String(item.id) })

	const reorderable = useGroupManagerReorderable()

	const intl = useIntl()

	const label = columnLabel(item)

	const moveRef = useRef<HTMLButtonElement>(null)

	const readGroups = useGroupManagerGroups()

	// The menu means something once the column has a place to go: another place
	// in its zone, or a group to move into or out of. Else it opens empty.
	const menu = movable || moves !== null

	// A move to another zone mounts the row again, and its trigger leaves the
	// document. A "Move to" item records its column, because the menu holds the
	// focus then. The old row records its column when its trigger holds the focus,
	// as for a move that the consumer makes. The new row takes focus on its trigger.
	useLayoutEffect(() => {
		const trigger = moveRef.current

		if (!menu || !trigger) return

		if (movedRef.current === item.id) {
			movedRef.current = null

			focusFromInput(trigger)
		}

		return () => {
			if (trigger.contains(document.activeElement)) movedRef.current = item.id
		}
	}, [menu, movedRef, item.id])

	return (
		<li
			ref={setNodeRef}
			style={style}
			className={k().manager.row.base}
			data-dragging={dataAttr(dragging)}
		>
			{reorderable && (
				<GridManagerGrip
					sortable={{ setActivatorNodeRef, attributes, listeners, dragging }}
					label={intl.formatMessage(sortableMessages.reorderHandle, { item: label })}
				/>
			)}

			<GridManagerCheckboxRow
				className={k().manager.row.control}
				columnTitle={item.title}
				checked={isColumnShown(item, hidden)}
				// Held disabled through a drag so it stays put (visible, not toggled)
				// rather than hiding the row and snapping on drop.
				disabled={dragging || item.hideable === false}
				onChange={() => onToggle(item.id)}
				aria-label={intl.formatMessage(gridMessages.showColumn, { column: label })}
			/>

			{menu && (
				<GridManagerMoveMenu
					itemKey={String(item.id)}
					moves={moves}
					items={
						movable ? () => groupMoveItems(intl, readGroups(), item.id, zoneId, assign) : undefined
					}
				>
					<IconButton
						ref={moveRef}
						aria-label={intl.formatMessage(sortableMessages.moveHandle, { item: label })}
						icon={ArrowUpDown}
					/>
				</GridManagerMoveMenu>
			)}

			{onPinChange && (
				<GridColumnPinControl
					item={item}
					side={undefined}
					onPinChange={onPinChange}
					placement="bottom-end"
				/>
			)}
		</li>
	)
})

/**
 * The "Move to" items of the move menu of a column row: one for each other group,
 * and a remove item for a column in a group. The menu reads them when it opens.
 *
 * @internal
 */
function groupMoveItems(
	intl: IntlShape,
	groups: GridColumnGroup[],
	columnId: string | number,
	zoneId: string | number,
	assign: (columnId: string | number, groupId: string | number | null) => void,
): MenuMoveItem[] {
	const moveTo = groups
		.filter((group) => group.id !== zoneId)
		.map((group) => ({
			key: `to-${group.id}`,
			label: intl.formatMessage(gridMessages.moveTo, { group: columnLabel(group) }),
			onAction: () => assign(columnId, group.id),
		}))

	if (zoneId === UNGROUPED) return moveTo

	const label = intl.formatMessage(gridMessages.removeFromGroup)

	return [...moveTo, { key: 'ungroup', label, onAction: () => assign(columnId, null) }]
}

/**
 * Presentational clone of a column row for the {@link PortalDragOverlay}: the grip, a
 * disabled visibility checkbox, and the label. It carries no sortable refs, no
 * menus, and no handlers. It stands in for the source row (which hides while dragging) so
 * the dragged item, checkbox and all, tracks the pointer without vanishing.
 *
 * @internal
 */
function GridGroupManagerColumnRowOverlay({
	item,
	checked,
}: {
	item: GridColumnManagerItem
	checked: boolean
}) {
	const intl = useIntl()

	const label = columnLabel(item)

	return (
		<div className={cn(k().manager.row.base, k().manager.row.overlay)} data-dragging="">
			{/* The pointer rides the overlay, so its grip shows the held hand. */}
			<GridManagerGrip />

			<GridManagerCheckboxRow
				className={k().manager.row.control}
				columnTitle={item.title}
				checked={checked}
				disabled
				aria-label={intl.formatMessage(gridMessages.showColumn, { column: label })}
			/>
		</div>
	)
}
