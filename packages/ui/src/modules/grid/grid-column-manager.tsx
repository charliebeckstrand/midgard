'use client'

import { ArrowUpDown, EllipsisVertical, GripVertical, Lock, Pin } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { useCallback, useMemo, useState } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { List, ListHandle, ListItem } from '../../components/list'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu'
import { SearchInput } from '../../components/search-input'
import { cn } from '../../core/cn'
import { foldText } from '../../core/fold-text'
import { useDirectionScope } from '../../primitives/direction/context'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { useDeferredQueryValue } from '../../primitives/query/use-query-value'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/grid-column-manager'
import { toggleItem } from '../../utilities/toggle-item'
import { columnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import type { PinSide } from './engine/grid-pin/overrides'
import { effectivePinSide, pinMenuChoices } from './engine/grid-pin/overrides'
import { applyColumnReorder } from './engine/grid-reorder-compute'
import type { GridItemMoves } from './engine/grid-reorder-move'
import type { PinColumn } from './grid-context-menu-utilities'
import { pinChoiceIcon } from './grid-context-menu-utilities'
import type { GridPreferences } from './grid-data-types'
import { GridGroupManager } from './grid-group-manager'
import type { GridColumnGroup } from './grid-group-types'
import { GridManagerCheckboxRow } from './grid-manager-checkbox-row'
import { GridManagerMoveMenu } from './grid-manager-move-menu'
import type { GridColumnManagerItem } from './types'
import { isColumnShown, useGridColumnVisibility } from './use-grid-column-visibility'
import { useGridItemMoves } from './use-grid-item-moves'

/** Props for {@link GridColumnManager}. @internal */
export type GridColumnManagerProps = {
	/** The columns that the manager lists, in declaration order. */
	columns: GridColumnManagerItem[]

	/**
	 * Shows the filter field of the manager: a {@link SearchInput} above
	 * the lists. It narrows every group (frozen, orderable, and the group
	 * editor's zones) to the columns whose label contains the typed text, with
	 * case and accents ignored (`foldText`).
	 *
	 * Filtering is display-only. A visibility toggle, a pin, or a reorder made
	 * while a query is active commits exactly as it would unfiltered. It holds
	 * every filtered-out column in its slot and its group, so the field never has
	 * to be cleared before editing. `false` drops it and lists every column.
	 * @defaultValue true
	 */
	filterable?: boolean

	/**
	 * The controlled order of the columns, as a list of column ids. The ids of
	 * columns that the list does not hold append at the end, in declaration
	 * order. With no `order`, the manager holds the order itself, in declaration
	 * order at first.
	 */
	order?: (string | number)[]

	/** Fires when the order changes, with the next order. The order holds every column id. */
	onOrderChange?: (order: (string | number)[]) => void

	/**
	 * Lets the user drag the scrolling columns to reorder them. When `false`, the
	 * orderable list drops its drag handles and renders read-only: visibility
	 * toggles and pin controls still work. The group editor drops its grips and
	 * the place moves of its move menus too, and a column changes its group only
	 * through its "Move to" items.
	 * {@link Grid} forwards its {@link GridProps.columnReorder} flag here, so the
	 * manager only reorders columns when the grid opts in.
	 * @defaultValue true
	 */
	reorderable?: boolean

	/** The controlled set of the ids of the hidden columns. With no `hidden`, the manager holds the set itself, empty at first. */
	hidden?: Set<string | number>

	/** Fires when a visibility toggle changes the hidden columns, with the next set of their ids. */
	onHiddenChange?: (hidden: Set<string | number>) => void

	/**
	 * Pins a column to an edge, or unpins it with `false`. Its presence turns each
	 * column's pin indicator into an interactive control. A menu offers Pin left /
	 * Pin right / Unpin on the scrolling and pinned columns, and a static lock
	 * shows on {@link GridColumnManagerItem.locked} ones. Omit it for a read-only
	 * view where frozen columns still list in their groups but can't be moved.
	 */
	onPinChange?: PinColumn

	/**
	 * Column groups the manager can edit. When paired with `onGroupsChange`, the
	 * orderable region becomes a group editor. It holds a "New group" button, a
	 * zone per group (name, color, remove), and an ungrouped pool. Columns drag
	 * between zones to change membership. Omit both for the flat reorderable list.
	 */
	groups?: GridColumnGroup[]

	/** Commits the next groups from the group editor; its presence turns on the editor. */
	onGroupsChange?: (groups: GridColumnGroup[]) => void

	/**
	 * Fires when the user presses the save-preset button, with the current order
	 * and hidden ids as a {@link GridPreferences} snapshot. The grid adds the
	 * widths and the runtime pins before the snapshot reaches the consumer.
	 * Presence of the handler also shows the button.
	 */
	onSavePreset?: (preset: GridPreferences) => void
}

/** Props for {@link GridColumnPinControl}. @internal */
type GridColumnPinControlProps = {
	item: GridColumnManagerItem
	/** The column's current frozen edge, or `undefined` when it scrolls. */
	side: PinSide | undefined
	onPinChange: PinColumn
	className?: string
	/** Dropdown placement: `bottom-start` for the leading (frozen) slot, `bottom-end` for the trailing (scrolling) one. */
	placement: 'bottom-start' | 'bottom-end'
}

/**
 * Per-column pin control: a menu button opening a menu that freezes the column
 * to an edge or releases it. A scrolling column offers Pin left / Pin right; a
 * frozen one offers the opposite edge and Unpin, as the pin items of the header
 * context menu do. The trigger shows an overflow glyph while the column scrolls
 * and switches to a pin glyph once it's frozen.
 *
 * @internal
 */
function GridColumnPinControl({
	item,
	side,
	onPinChange,
	className,
	placement,
}: GridColumnPinControlProps) {
	// The pin labels and their arrows name the physical edge. The dialog of the
	// grid gives the direction of the grid as its direction scope.
	const rtl = useDirectionScope() === 'rtl'

	const intl = useIntl()

	return (
		<Menu placement={placement} className={className}>
			<MenuTrigger>
				<IconButton
					variant="flush"
					className={k().pin}
					aria-label={intl.formatMessage(gridMessages.pinColumn, { column: columnLabel(item) })}
					icon={side ? <Glyph icon={Pin} /> : <Glyph icon={EllipsisVertical} />}
				/>
			</MenuTrigger>
			<MenuContent>
				{pinMenuChoices(intl, side, rtl).map((choice) => (
					<MenuItem key={choice.key} onAction={() => onPinChange(item.id, choice.target)}>
						<Icon icon={pinChoiceIcon(choice.target, rtl)} />
						<MenuLabel>{choice.label}</MenuLabel>
					</MenuItem>
				))}
			</MenuContent>
		</Menu>
	)
}

/** Props for {@link GridColumnMoveControl}. @internal */
type GridColumnMoveControlProps = {
	item: GridColumnManagerItem
	moves: GridItemMoves
}

/**
 * Per-column move control of the orderable list: the path of the drag grip
 * with no drag (see {@link GridManagerMoveMenu}). Its trigger takes the look
 * of the pin control beside it.
 *
 * @internal
 */
function GridColumnMoveControl({ item, moves }: GridColumnMoveControlProps) {
	const intl = useIntl()

	return (
		<GridManagerMoveMenu itemKey={String(item.id)} moves={moves}>
			<IconButton
				variant="flush"
				className={k().pin}
				aria-label={intl.formatMessage(sortableMessages.moveHandle, { item: columnLabel(item) })}
				icon={ArrowUpDown}
			/>
		</GridManagerMoveMenu>
	)
}

/**
 * Leading slot for a frozen row, aligned to where a scrolling row's drag grip
 * sits:
 *
 * - A locked column gets a static lock (its freeze is immutable).
 * - A pinned column gets the interactive {@link GridColumnPinControl}.
 * - Where no `onPinChange` handler is supplied, a non-interactive pin
 *   indicator.
 *
 * @internal
 */
function frozenLeading(item: GridColumnManagerItem, onPinChange: PinColumn | undefined): ReactNode {
	if (item.locked) return <GridColumnStaticLead icon={<Glyph icon={Lock} />} />

	if (onPinChange) {
		return (
			<GridColumnPinControl
				item={item}
				side={item.pinned}
				onPinChange={onPinChange}
				className={k().lead}
				placement="bottom-start"
			/>
		)
	}

	return <GridColumnStaticLead icon={<Glyph icon={Pin} />} />
}

/**
 * The static glyph that leads a frozen row with no pin control. The checkbox
 * label names the state, so the glyph is hidden from assistive technology. With
 * no `icon`, it holds the empty place of a grip.
 * @internal
 */
function GridColumnStaticLead({ icon }: { icon?: ReactElement }) {
	return (
		<span className={k().lead}>
			<span aria-hidden="true" className={k().icon}>
				<Icon icon={icon ?? GripVertical} className={cn(!icon && 'invisible')} />
			</span>
		</span>
	)
}

/** Props for {@link GridColumnManagerFrozenGroup}. @internal */
type GridColumnManagerFrozenGroupProps = {
	items: GridColumnManagerItem[]
	getKey: (item: GridColumnManagerItem) => string
	onPinChange: PinColumn | undefined
}

/**
 * One fixed group of frozen columns: the prepended left group or the appended
 * right group. Each row is checked and disabled (a frozen column always shows
 * and can't be hidden or reordered), led by its pin control or its lock.
 *
 * @internal
 */
function GridColumnManagerFrozenGroup({
	items,
	getKey,
	onPinChange,
}: GridColumnManagerFrozenGroupProps) {
	const intl = useIntl()

	return (
		<List items={items} getKey={getKey} variant="plain">
			{(col) => (
				<ListItem prefix={frozenLeading(col, onPinChange)}>
					<GridManagerCheckboxRow
						columnTitle={col.title}
						checked
						disabled
						aria-label={intl.formatMessage(gridMessages.frozenColumn, {
							column: columnLabel(col),
							state: col.locked ? 'locked' : 'pinned',
						})}
					/>
				</ListItem>
			)}
		</List>
	)
}

/** Props for {@link GridColumnManagerOrderableList}. @internal */
type GridColumnManagerOrderableListProps = {
	items: GridColumnManagerItem[]
	getKey: (item: GridColumnManagerItem) => string
	hidden: Set<string | number>
	onToggle: (id: string | number) => void
	onPinChange: PinColumn | undefined
	/** Whether rows can be dragged to reorder; off renders a read-only list. */
	reorderable: boolean
	onReorder: (items: GridColumnManagerItem[]) => void
	/**
	 * Whether a list of frozen rows shows too. A row with no grip then keeps the
	 * place of the grip empty, so its checkbox lines up with those rows.
	 */
	besideFrozen: boolean
}

/**
 * The flat orderable-column region: a checkbox row per scrolling column,
 * drag-sortable when `reorderable` and read-only otherwise (no drag handles).
 * Each row toggles its column's hidden state and, with `onPinChange`, carries a
 * trailing pin control. A reorderable row also carries a move control, the
 * path of the grip with no drag (see {@link GridColumnMoveControl}). Columns
 * with `hideable: false` show but can't be unchecked, also when the hidden set
 * names them.
 *
 * @internal
 */
function GridColumnManagerOrderableList({
	items,
	getKey,
	hidden,
	onToggle,
	onPinChange,
	reorderable,
	onReorder,
	besideFrozen,
}: GridColumnManagerOrderableListProps) {
	const intl = useIntl()

	// A menu move speaks the column by the name that a key step of the list
	// speaks: the title, with no "column" word.
	const moves = useGridItemMoves({ items, getKey, commit: onReorder, describe: columnLabel })

	// The list shows a grip only when a row can take another place.
	const gripped = reorderable && items.length > 1

	// The row places the grip itself, and its suffix holds the move menu of the
	// manager in place of the `ListItemMenu` of the list.
	const renderRow = (col: GridColumnManagerItem) => (
		<ListItem
			prefix={gripped || !besideFrozen ? <ListHandle /> : <GridColumnStaticLead />}
			suffix={
				<>
					{gripped && <GridColumnMoveControl item={col} moves={moves} />}
					{onPinChange && (
						<GridColumnPinControl
							item={col}
							side={undefined}
							onPinChange={onPinChange}
							placement="bottom-end"
						/>
					)}
				</>
			}
		>
			<GridManagerCheckboxRow
				columnTitle={col.title}
				checked={isColumnShown(col, hidden)}
				disabled={col.hideable === false}
				onChange={() => onToggle(col.id)}
				aria-label={intl.formatMessage(gridMessages.showColumn, { column: columnLabel(col) })}
			/>
		</ListItem>
	)

	// A read-only list has no `onReorder`, so no grip renders. The reorderable
	// list inserts no handle and no move menu (`handle={false}`): each row places
	// its grip and the move menu of the manager. It commits moves through
	// `onReorder`.
	return reorderable ? (
		<List
			items={items}
			getKey={getKey}
			onReorder={onReorder}
			handle={false}
			variant="plain"
			aria-label={intl.formatMessage(gridMessages.reorderColumns)}
		>
			{renderRow}
		</List>
	) : (
		<List
			items={items}
			getKey={getKey}
			variant="plain"
			aria-label={intl.formatMessage(gridMessages.columns)}
		>
			{renderRow}
		</List>
	)
}

/**
 * Standalone column-manager editor: a checkbox field per orderable column,
 * drag-sortable in the middle when `reorderable` (read-only otherwise). The
 * field toggles each column's hidden state and reorders the rest. Frozen
 * columns list in two fixed groups around it (left-pinned prepended,
 * right-pinned appended), each checked and disabled. With `onPinChange`, every
 * column's pin indicator becomes an interactive control. It offers Pin left /
 * Pin right / Unpin on the scrolling and pinned columns, and a static lock
 * shows on {@link GridColumnManagerItem.locked} ones. Columns with
 * `hideable: false` show but cannot be unchecked, also when the hidden set
 * names them. With `onSavePreset`, a footer button captures the current order
 * and hidden ids as a {@link GridPreferences} snapshot. Order and hidden set are
 * each controllable.
 *
 * The pin labels and their arrows name the physical edge. The manager reads
 * its own computed direction once it mounts, which is the direction of the
 * grid.
 *
 * A filter field heads the editor unless {@link GridColumnManagerProps.filterable}
 * turns it off, narrowing every group to the columns whose label matches the
 * typed text. It only narrows what renders: edits made under a query commit as
 * they would unfiltered.
 *
 * @remarks Client component. {@link Grid} renders this inside its own
 * dialog when `columnManager` is configured. No barrel exports it, so a
 * consumer reaches it only through the grid.
 *
 * @internal
 */
export function GridColumnManager({
	columns,
	filterable = true,
	order: orderProp,
	onOrderChange,
	reorderable = true,
	hidden: hiddenProp,
	onHiddenChange,
	onPinChange,
	groups,
	onGroupsChange,
	onSavePreset,
}: GridColumnManagerProps) {
	const { order, setOrder, hidden, setHidden, byId } = useGridColumnVisibility({
		columns,
		order: orderProp,
		onOrderChange,
		hidden: hiddenProp,
		onHiddenChange,
	})

	const [query, setQuery] = useState('')

	// The field echoes each keystroke at once while the filtered re-render (every
	// group, and under the group editor its whole zone tree) settles behind it.
	// A cleared field lists every column in the same commit.
	const deferredQuery = useDeferredQueryValue(query)

	// One folded needle for every group's filter; empty (matching everything)
	// with no query, or with the field turned off.
	const needle = filterable ? foldText(deferredQuery.trim()) : ''

	const matches = useCallback(
		(item: GridColumnManagerItem) => !needle || foldText(columnLabel(item)).includes(needle),
		[needle],
	)

	// Frozen columns split to their edge (locked wins over pinned) and list in
	// declaration order, since they can't be reordered; the scrolling columns
	// follow the controllable order in between. Each group drops its non-matching
	// columns from the render: pinned rows are inert here, so filtering them is
	// display and nothing else.
	const leftColumns = useMemo(
		() => columns.filter((column) => effectivePinSide(column) === 'left' && matches(column)),
		[columns, matches],
	)

	const rightColumns = useMemo(
		() => columns.filter((column) => effectivePinSide(column) === 'right' && matches(column)),
		[columns, matches],
	)

	// Orderable columns follow the controllable order. That order is complete
	// (see `useGridColumnVisibility`), so a stored order that is stale or empty
	// can't drop columns from the manager.
	const orderableColumns = useMemo(
		() =>
			order
				.map((id) => byId.get(id))
				.filter(
					(column): column is GridColumnManagerItem =>
						!!column && effectivePinSide(column) === undefined,
				),
		[order, byId],
	)

	// What the flat list renders under a query. The group editor keeps the full set
	// instead and takes `matches` to filter its own rows, because its zone map is
	// also what commits group membership on drop: pruning its input would drop
	// every filtered-out column out of its group.
	const visibleOrderable = useMemo(
		() => orderableColumns.filter(matches),
		[orderableColumns, matches],
	)

	const toggle = useCallback(
		(id: string | number) => {
			setHidden((prev) => toggleItem(prev ?? new Set<string | number>(), id))
		},
		[setHidden],
	)

	const getKey = useCallback((item: GridColumnManagerItem) => String(item.id), [])

	const handleReorder = useCallback(
		(items: GridColumnManagerItem[]) => {
			const reorderedIds = items.map((item) => item.id)

			// Ids outside the manager's set (select/actions) and frozen columns keep
			// their position; only the orderable data columns are repermuted. Under a
			// query the dragged rows are just the matching ones, so the predicate
			// narrows to them too and every filtered-out column holds its slot: the
			// same contract that holds the pinned ones.
			setOrder(
				applyColumnReorder(order, reorderedIds, (id) => {
					const col = byId.get(id)

					return !!col && effectivePinSide(col) === undefined && matches(col)
				}),
			)
		},
		[order, byId, setOrder, matches],
	)

	const handleSavePreset = useCallback(() => {
		onSavePreset?.({ order, hidden: [...hidden] })
	}, [onSavePreset, order, hidden])

	// No column anywhere matches: the three groups partition `columns`, so one
	// scan answers for all of them (and, under the group editor, its zone tree).
	const noMatches = !!needle && !columns.some(matches)

	const intl = useIntl()

	const filterPlaceholder = intl.formatMessage(gridMessages.filterColumns)

	return (
		<div data-slot="grid-column-manager" className={k().base}>
			{filterable && (
				<SearchInput
					value={query}
					onValueChange={setQuery}
					placeholder={filterPlaceholder}
					aria-label={filterPlaceholder}
				/>
			)}
			{noMatches ? (
				// An `output` (implicit `role="status"`), so the empty result is
				// announced, as in the panels of Combobox and CommandPalette.
				<output className={k().empty}>{intl.formatMessage(intlMessages.noResults)}</output>
			) : (
				<>
					{leftColumns.length > 0 && (
						<GridColumnManagerFrozenGroup
							items={leftColumns}
							getKey={getKey}
							onPinChange={onPinChange}
						/>
					)}
					{groups && onGroupsChange ? (
						// The group editor owns the orderable region: columns move between
						// group zones and the ungrouped pool, keeping their membership.
						<GridGroupManager
							groups={groups}
							onGroupsChange={onGroupsChange}
							columns={orderableColumns}
							matches={matches}
							hidden={hidden}
							onToggle={toggle}
							order={order}
							onOrderChange={setOrder}
							reorderable={reorderable}
						/>
					) : (
						// A frozen row can match while no scrolling row does. The editor then
						// lists the frozen row alone: the status is for no match at all.
						visibleOrderable.length > 0 && (
							<GridColumnManagerOrderableList
								items={visibleOrderable}
								getKey={getKey}
								hidden={hidden}
								onToggle={toggle}
								onPinChange={onPinChange}
								reorderable={reorderable}
								onReorder={handleReorder}
								besideFrozen={leftColumns.length + rightColumns.length > 0}
							/>
						)
					)}
					{rightColumns.length > 0 && (
						<GridColumnManagerFrozenGroup
							items={rightColumns}
							getKey={getKey}
							onPinChange={onPinChange}
						/>
					)}
				</>
			)}
			{onSavePreset && (
				<div className={k().footer}>
					<Button type="button" variant="soft" size="sm" onClick={handleSavePreset}>
						{intl.formatMessage(gridMessages.savePreset)}
					</Button>
				</div>
			)}
		</div>
	)
}
