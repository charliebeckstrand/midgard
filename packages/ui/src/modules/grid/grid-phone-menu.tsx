'use client'

import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter, ListFilterPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import {
	Menu,
	MenuContent,
	MenuItem,
	MenuLabel,
	MenuSeparator,
	MenuTrigger,
} from '../../components/menu'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { isQueryActive } from '../query/engine/query-active'
import type { GridSortState } from './context'
import { columnLabel, findColumnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import { EMPTY_SORT, sameColumn } from './engine/grid-sort/state'
import type { GridColumnFilter } from './engine/grid-table/filter-view'
import type { GridSortOptions } from './grid-data-types'
import type { GridColumn } from './types'

/** Props for {@link GridPhoneMenu}. @internal */
export type GridPhoneMenuProps = {
	/** The visible columns, in display order. */
	columns: readonly Pick<GridColumn<unknown>, 'id' | 'title' | 'sortable'>[]
	/** The active sort, in priority order. The menu shows and changes the first entry. */
	sort: GridSortState[]
	setSort: (sort: GridSortState[]) => void
	/** Whether the sort menu offers "Clear sort", as the third click of a column header does. */
	clearable: boolean
	/** Whether the toolbar has the sort button ({@link GridSortOptions.toolbar}). */
	sortButton: boolean
	/** Whether the sort button shows its icon alone ({@link GridSortOptions.toolbar}). */
	sortIconOnly: boolean
	/** The column filters, or `null` when no column filters. */
	filters: GridColumnFilter | null
}

/** The columns of the sort menu: each one that sorts, or none for a toolbar with no sort button. */
function sortableColumns({
	columns,
	sortButton,
}: Pick<GridPhoneMenuProps, 'columns' | 'sortButton'>) {
	return sortButton ? columns.filter((column) => column.sortable) : []
}

/**
 * Whether the phone layout has a control to show in the toolbar: a sort menu
 * with a column, or a column that filters. @internal
 */
export function hasPhoneMenu({
	columns,
	sortButton,
	filters,
}: Pick<GridPhoneMenuProps, 'columns' | 'sortButton' | 'filters'>): boolean {
	return (
		sortableColumns({ columns, sortButton }).length > 0 ||
		columns.some((column) => filters?.canFilter(column.id))
	)
}

/** The visible columns whose filter constrains rows. @internal */
export function filteredColumns<C extends Pick<GridColumn<unknown>, 'id'>>(
	columns: readonly C[],
	filters: GridColumnFilter | null,
): C[] {
	return columns.filter((column) => {
		const query = filters?.canFilter(column.id) ? filters.getQuery(column.id) : undefined

		return query !== undefined && isQueryActive(query)
	})
}

/**
 * The sort menu and the filter menu of the phone layout, where the header row
 * is hidden. The icon of the sort button is the arrow that the header of the
 * sorted column shows on a wide screen. The title of that column is in the
 * accessible name of the button, and on the button without `sortIconOnly`. The
 * two buttons have no border, so the search field is the one box of the row.
 * They are `flush`, so the last icon ends at the edge of the rows.
 *
 * The filter menu opens the same sheet as the filter button of the column
 * header, which stays mounted in the hidden row. While a filter is on, the
 * filter button takes the look of that header button and names the columns
 * that filter. The filter menu then offers "Clear filters".
 *
 * @internal
 */
export function GridPhoneMenu({
	columns,
	sort,
	setSort,
	clearable,
	sortButton,
	sortIconOnly,
	filters,
}: GridPhoneMenuProps) {
	const intl = useIntl()

	const sortable = sortableColumns({ columns, sortButton })

	const filterable = columns.filter((column) => filters?.canFilter(column.id))

	const filtered = filteredColumns(filterable, filters)

	const filtering = filtered.length > 0

	const [active] = sort

	const direction = active?.direction ?? 'asc'

	const label = active && findColumnLabel(columns, active.column)

	const arrow = direction === 'asc' ? ArrowUp : ArrowDown

	const sortIcon = active ? arrow : ArrowUpDown

	const sortName =
		label === undefined
			? intl.formatMessage(gridMessages.sort)
			: intl.formatMessage(gridMessages.sortBy, { column: label })

	return (
		<div data-slot="grid-phone-menu" className={cn(k.phone.toolbar.menu)}>
			{sortable.length > 0 && (
				<Menu placement="bottom-end">
					<MenuTrigger>
						{sortIconOnly ? (
							<IconButton variant="flush" icon={sortIcon} aria-label={sortName} />
						) : (
							<Button
								type="button"
								variant="flush"
								prefix={<Icon icon={sortIcon} />}
								aria-label={sortName}
							>
								{label ?? intl.formatMessage(gridMessages.sort)}
							</Button>
						)}
					</MenuTrigger>
					<MenuContent title={intl.formatMessage(gridMessages.sort)}>
						{sortable.map((column) => (
							<MenuItem
								key={column.id}
								checked={active !== undefined && sameColumn(active.column, column.id)}
								onAction={() => setSort([{ column: column.id, direction }])}
							>
								<MenuLabel>{columnLabel(column)}</MenuLabel>
							</MenuItem>
						))}
						{active && (
							<>
								<MenuSeparator />
								<MenuItem
									checked={direction === 'asc'}
									onAction={() => setSort([{ column: active.column, direction: 'asc' }])}
								>
									<MenuLabel>{intl.formatMessage(gridMessages.sortAscending)}</MenuLabel>
								</MenuItem>
								<MenuItem
									checked={direction === 'desc'}
									onAction={() => setSort([{ column: active.column, direction: 'desc' }])}
								>
									<MenuLabel>{intl.formatMessage(gridMessages.sortDescending)}</MenuLabel>
								</MenuItem>
								{clearable && (
									<MenuItem onAction={() => setSort(EMPTY_SORT)}>
										<MenuLabel>{intl.formatMessage(gridMessages.clearSort)}</MenuLabel>
									</MenuItem>
								)}
							</>
						)}
					</MenuContent>
				</Menu>
			)}

			{filters && filterable.length > 0 && (
				<Menu placement="bottom-end">
					<MenuTrigger>
						<IconButton
							variant="flush"
							color={filtering ? 'blue' : undefined}
							icon={filtering ? ListFilterPlus : ListFilter}
							aria-label={
								filtering
									? intl.formatMessage(gridMessages.filterActive, {
											column: intl.formatList(filtered.map(columnLabel)),
										})
									: intl.formatMessage(gridMessages.filter)
							}
						/>
					</MenuTrigger>
					<MenuContent title={intl.formatMessage(gridMessages.filter)}>
						{filterable.map((column) => (
							<MenuItem
								key={column.id}
								checked={filtered.includes(column)}
								onAction={() => filters.requestOpen(column.id)}
							>
								<MenuLabel>{columnLabel(column)}</MenuLabel>
							</MenuItem>
						))}
						{filtering && (
							<>
								<MenuSeparator />
								<MenuItem onAction={() => filters.clear()}>
									<MenuLabel>{intl.formatMessage(gridMessages.clearFilters)}</MenuLabel>
								</MenuItem>
							</>
						)}
					</MenuContent>
				</Menu>
			)}
		</div>
	)
}

/** Props for {@link GridPhoneLine}. @internal */
type GridPhoneLineProps = {
	/** What the menus read, or `null` for no menus on this line. */
	menu: GridPhoneMenuProps | null
	/**
	 * Whether another line shows the menus. This line then keeps its boxes, so the
	 * control does not mount again, and lose its focus, when the menus move.
	 */
	menuElsewhere?: boolean
	/** The control before the menus: the search field, or the content of the consumer. */
	children: ReactNode
}

/**
 * One line of the toolbar: a control, then the menus of the phone layout. From
 * the `sm` breakpoint, the line lays out as the control alone.
 *
 * @internal
 */
export function GridPhoneLine({ menu, menuElsewhere = false, children }: GridPhoneLineProps) {
	// With no control and no menus, the boxes would add an empty line.
	if (!menu || (menuElsewhere && !children)) return children

	return (
		<div className={cn(k.phone.toolbar.row)}>
			<div className={cn(k.phone.toolbar.lead)}>{children}</div>
			{menuElsewhere ? null : <GridPhoneMenu {...menu} />}
		</div>
	)
}
