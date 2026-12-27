'use client'

import { Download, SlidersHorizontal } from 'lucide-react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import { useRef, useState } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { Loading } from '../../components/loading'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu'
import { Toolbar } from '../../components/toolbar'
import { Tooltip } from '../../components/tooltip'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { hasContent } from '../../utilities/children'
import { getTabbableElements } from '../../utilities/tabbable'
import type { GridExportAction } from './engine/grid-export/types'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnFilter, GridGlobalFilterView } from './engine/grid-table/filter-view'
import { exportIcon } from './grid-context-menu-utilities'
import { preloadDataDialogs } from './grid-data-dialogs'
import type { GridSelectionOptions } from './grid-data-types'
import { GridFilter } from './grid-filter'
import type { GridPhoneMenuProps } from './grid-phone-menu'
import { GridPhoneLine, filteredColumns, hasPhoneMenu } from './grid-phone-menu'
import type { GridToolbarButtonOptions } from './types'

/** Props for {@link GridToolbar}. @internal */
type GridToolbarProps = {
	/**
	 * Quick-search view when the grid is searchable; renders the search field at
	 * the start of the top row. `null` drops the field.
	 */
	filter: GridGlobalFilterView | null
	/** Whether the grid has a phone layout (see {@link GridDataProps.phoneColumns}). */
	phone: boolean
	/** What the sort and filter menus of the phone layout read. */
	phoneMenu: GridPhoneMenuProps
	/** The consumer's own content for the top row. @see {@link GridDataProps.toolbar} */
	content: ReactNode
	/** Render the column-manager trigger in the tools cluster at the end of the top row. */
	showColumnManager: boolean
	/** Label on the column-manager trigger (matches the dialog title). */
	columnManagerLabel: ReactNode
	/** The look of the column-manager trigger. */
	columnManagerButton: Required<GridToolbarButtonOptions>
	/** Opens the column-manager dialog. */
	onManageColumns: () => void
	/**
	 * One action per configured export type. Renders an "Export" dropdown in the
	 * tools cluster listing one menu item per action; empty hides it entirely.
	 */
	exportActions: GridExportAction[]
	/** The look of the "Export" trigger. */
	exportButton: Required<GridToolbarButtonOptions>
	/**
	 * Whether an async export is in flight: from this dropdown or from a right-click
	 * menu, since the grid counts them in one place (see {@link useGridExport}). Swaps
	 * the trigger's download icon for a spinner and gates re-activation until it
	 * settles; the grid's own "Exporting" overlay reads the same fact.
	 */
	exporting: boolean
	/**
	 * Per-column filter controls, or `null` when no column is filterable. Backs the
	 * "Clear filters" button, shown only while a filter constrains rows.
	 */
	columnFilters: GridColumnFilter | null
	/** Batch-action builder; its controls fill the second row while a row is selected. */
	batchActions: GridSelectionOptions['batchActions']
	/** Whether at least one row is selected: gates the batch-action row. */
	hasSelection: boolean
	/** Live selection handed to {@link GridToolbarProps.batchActions}. */
	selection: Set<string | number>
	/** Selection setter handed to {@link GridToolbarProps.batchActions}. */
	setSelection: (next: Set<string | number>) => void
}

/** Props for {@link GridToolTooltip}. @internal */
type GridToolTooltipProps = {
	button: Required<GridToolbarButtonOptions>
	/** The button, or the menu trigger that holds it. */
	children: ReactElement
}

/**
 * Puts the {@link GridToolbarButtonOptions.tooltip} of a tool button around the
 * button. `true` shows the accessible name of the button, which is its label
 * also when the button shows only its icon. A button with no tooltip renders
 * as is.
 *
 * The tooltip opens on hover and on keyboard focus. A tap opens the tool of
 * the button, so a touch screen shows no tooltip.
 *
 * @internal
 */
function GridToolTooltip({ button, children }: GridToolTooltipProps) {
	return <Tooltip content={button.tooltip}>{children}</Tooltip>
}

/**
 * The visible label of a tool button, or an `sr-only` copy of it for an
 * icon-only button. The copy keeps the label as the accessible name, and the
 * Button reads a visually hidden child as no label, so it stays square. A
 * `ReactNode` label works too, where an `aria-label` takes only a string.
 *
 * @internal
 */
function toolLabel(label: ReactNode, button: Required<GridToolbarButtonOptions>): ReactNode {
	return button.iconOnly ? <span className="sr-only">{label}</span> : label
}

/** Props for {@link GridExportMenu}. @internal */
type GridExportMenuProps = Pick<GridToolbarProps, 'exportActions' | 'exportButton' | 'exporting'>

/**
 * The "Export" dropdown of the tools cluster: one menu item for each action,
 * with the icon of the action, as in the right-click menu.
 *
 * While an export runs, the trigger shows a spinner in place of the download
 * icon and ignores activation. The trigger does not use `disabled` for this
 * gate. A browser moves focus off a disabled button, so a keyboard user that
 * starts an export lands on `body`. The trigger thus uses `aria-disabled`, and
 * the open handler refuses to open the menu. The trigger keeps focus.
 *
 * @internal
 */
function GridExportMenu({ exportActions, exportButton, exporting }: GridExportMenuProps) {
	const intl = useIntl()

	const [open, setOpen] = useState(false)

	const label = intl.formatMessage(gridMessages.export)

	return (
		<Menu placement="bottom-start" open={open} onOpenChange={(next) => setOpen(next && !exporting)}>
			<GridToolTooltip button={exportButton}>
				<MenuTrigger>
					{/* The spinner takes the prefix slot of the download icon, so the two
					    never show together. */}
					<Button
						type="button"
						variant="plain"
						prefix={exporting ? <Loading /> : <Icon icon={Download} />}
						aria-disabled={ariaAttr(exporting)}
						data-disabled={dataAttr(exporting)}
					>
						{toolLabel(label, exportButton)}
					</Button>
				</MenuTrigger>
			</GridToolTooltip>
			<MenuContent>
				{exportActions.map((action) => (
					// The action carries its own pending tracking, so firing it is all
					// this item does: the trigger's spinner and the grid's overlay both
					// follow from the count it flips.
					<MenuItem key={action.type} onAction={action.run}>
						<Icon icon={exportIcon(action.type)} />
						<MenuLabel>{action.label}</MenuLabel>
					</MenuItem>
				))}
			</MenuContent>
		</Menu>
	)
}

/** Props for {@link GridBatchBar}. @internal */
type GridBatchBarProps = Pick<GridToolbarProps, 'batchActions' | 'selection' | 'setSelection'> & {
	toolbarRef: RefObject<HTMLDivElement | null>
}

/** The "Batch actions" row of the toolbar, shown while a row is selected. @internal */
function GridBatchBar({ toolbarRef, batchActions, selection, setSelection }: GridBatchBarProps) {
	const intl = useIntl()

	const batchRef = useRef<HTMLDivElement>(null)

	// An empty selection unmounts the batch row. Move focus out of it first, as
	// "Clear filters" does. A stable event, because the batch actions get it in
	// render and it reads refs.
	const setBatchSelection = useStableEvent((next: Set<string | number>) => {
		const toolbar = toolbarRef.current

		if (next.size === 0 && toolbar && batchRef.current?.contains(document.activeElement)) {
			focusFromInput(toolbarFocusFallback(toolbar))
		}

		setSelection(next)
	})

	return (
		<Toolbar ref={batchRef} aria-label={intl.formatMessage(gridMessages.batchActions)}>
			{batchActions?.({ selection, setSelection: setBatchSelection })}
		</Toolbar>
	)
}

/** Props for {@link GridClearFilters}. @internal */
type GridClearFiltersProps = {
	onClear: () => void
	className: string
}

/** The "Clear filters" button of the toolbar, shown while a filter constrains rows. @internal */
function GridClearFilters({ onClear, className }: GridClearFiltersProps) {
	const intl = useIntl()

	return (
		<Button type="button" variant="soft" color="amber" className={className} onClick={onClear}>
			{intl.formatMessage(gridMessages.clearFilters)}
		</Button>
	)
}

/** Props for {@link GridTools}. @internal */
type GridToolsProps = GridExportMenuProps &
	Pick<
		GridToolbarProps,
		'showColumnManager' | 'columnManagerLabel' | 'columnManagerButton' | 'onManageColumns'
	> & {
		className: string
	}

/**
 * The "Table tools" cluster: the column-manager trigger, and the "Export"
 * dropdown when an export type is active. @internal
 */
function GridTools({
	className,
	showColumnManager,
	columnManagerLabel,
	columnManagerButton,
	onManageColumns,
	...exportMenu
}: GridToolsProps) {
	const intl = useIntl()

	return (
		<Toolbar aria-label={intl.formatMessage(gridMessages.tableTools)} className={className}>
			{showColumnManager && (
				<GridToolTooltip button={columnManagerButton}>
					<Button
						type="button"
						variant="plain"
						aria-haspopup="dialog"
						onClick={onManageColumns}
						onPointerEnter={preloadDataDialogs}
						onFocus={preloadDataDialogs}
					>
						<Icon icon={SlidersHorizontal} />
						{toolLabel(columnManagerLabel, columnManagerButton)}
					</Button>
				</GridToolTooltip>
			)}

			{exportMenu.exportActions.length > 0 && <GridExportMenu {...exportMenu} />}
		</Toolbar>
	)
}

/**
 * The element that takes focus from a control that unmounts: "Clear filters",
 * or a batch action that empties the selection. It is the search field of the
 * toolbar when it has one, else the first Tab stop on screen of the table that
 * follows the toolbar. The phone layout hides the header row. The control unmounts in the commit that clears the filters or
 * the selection, so the browser drops focus to `body` unless it moves first
 * (WCAG 2.4.3).
 *
 * @internal
 */
function toolbarFocusFallback(toolbar: HTMLElement): HTMLElement | undefined {
	const search = toolbar.querySelector<HTMLElement>('[data-slot="grid-filter"] input')

	if (search) return search

	return getTabbableElements(toolbar.closest('[data-slot="grid"]')).find(
		(element) =>
			element.closest('table') !== null &&
			element.checkVisibility() &&
			Boolean(toolbar.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING),
	)
}

/** Props for {@link GridToolbarRow}. @internal */
type GridToolbarRowProps = Omit<
	GridToolbarProps,
	'phone' | 'phoneMenu' | 'batchActions' | 'hasSelection' | 'selection' | 'setSelection'
> & {
	/** What the menus of the phone layout read, or `null` with no menus. */
	menu: GridPhoneMenuProps | null
	/** Whether the row holds only the menus, so it leaves with them. */
	menuOnly: boolean
	/** Moves the focus out of a control of the row before the control unmounts. */
	releaseFocus: () => void
}

/** The top row of the toolbar: the search, the content of the consumer, and the tools. @internal */
function GridToolbarRow({
	filter,
	menu,
	menuOnly,
	content,
	columnFilters,
	releaseFocus,
	...tools
}: GridToolbarRowProps) {
	const showContent = hasContent(content)

	// The filter menu of the phone layout has its own "Clear filters". A filter on a
	// column that the reader hides is not in that menu, so its button stays.
	const menuClears = menu !== null && filteredColumns(menu.columns, menu.filters).length > 0

	return (
		<div className={cn(k.toolbar.bar, menuOnly && k.phone.toolbar.only)}>
			{/* The menus of the phone layout share a line with the content of the
			    consumer, else with the search. */}
			<GridPhoneLine menu={menu} menuElsewhere={showContent}>
				{filter && <GridFilter filter={filter} />}
			</GridPhoneLine>

			{/* Grouped with the search on the row's start (filter-related), across
			    from the table tools; surfaces only while a filter constrains rows. */}
			{columnFilters?.active && (
				<GridClearFilters
					className={cn(menuClears && k.phone.toolbar.wide)}
					onClear={() => {
						releaseFocus()

						columnFilters.clear()
					}}
				/>
			)}

			{/* The consumer's own, across from the search and ahead of the tools.
			    It is the grid's row to lay out. A filter the consumer adds belongs
			    beside the one the grid renders, rather than under it. */}
			{showContent && (
				<GridPhoneLine menu={menu}>
					<div className={cn(k.toolbar.content)}>{content}</div>
				</GridPhoneLine>
			)}

			{showsTools(tools) && (
				<GridTools
					{...tools}
					// The content ahead already takes the free space. A second auto
					// margin would split it and open a gap between the two.
					className={cn(!showContent && k.toolbar.actions)}
				/>
			)}
		</div>
	)
}

/** Whether the "Table tools" cluster has a tool to show. @internal */
function showsTools({
	showColumnManager,
	exportActions,
}: Pick<GridToolbarProps, 'showColumnManager' | 'exportActions'>): boolean {
	return showColumnManager || exportActions.length > 0
}

/**
 * The Grid's toolbar region: the single place its above-table controls are
 * assembled. The top row carries the quick-search field at the start, and a
 * "Table tools" cluster at the end. While a column filter constrains rows, an
 * amber "Clear filters" button joins the search and lifts them all. On a phone,
 * the filter menu of the phone layout holds that action instead. The button stays
 * when the only filter is on a column that the reader hides. The tools
 * cluster holds the column-manager trigger and, when any export type is active,
 * an "Export" dropdown listing one item per action. That dropdown's trigger
 * swaps the download icon for a spinner while an async export is in flight. The
 * export can start from this dropdown or from a right-click menu. Each tool
 * sets the look of its own button through {@link GridToolbarButtonOptions}: the icon
 * and the label, or the icon alone, with the label in an optional tooltip. A
 * second row hosts the batch actions while a row is selected, so the search
 * stays reachable beside them. The tools and batch actions are each their own labeled
 * {@link Toolbar}: "Table tools" and "Batch actions". The search stays a plain
 * field, so the toolbars' roving-tabindex arrow navigation never swallows the
 * text cursor.
 *
 * Renders nothing when none of its slots are active, so an unconfigured grid
 * carries no toolbar chrome (and no stray gap above the table).
 *
 * @internal
 */
export function GridToolbar({
	phone,
	phoneMenu,
	batchActions,
	hasSelection,
	selection,
	setSelection,
	...row
}: GridToolbarProps) {
	const toolbarRef = useRef<HTMLDivElement>(null)

	const showBatch = Boolean(batchActions) && hasSelection

	const showRow =
		Boolean(row.filter) ||
		row.columnFilters?.active === true ||
		showsTools(row) ||
		hasContent(row.content)

	const menu = phone && hasPhoneMenu(phoneMenu) ? phoneMenu : null

	if (!showRow && !showBatch && !menu) return null

	return (
		<div
			ref={toolbarRef}
			data-slot="grid-toolbar"
			// A toolbar that holds only the menus of the phone layout leaves with them.
			className={cn(k.toolbar.base, !showRow && !showBatch && k.phone.toolbar.only)}
		>
			{(showRow || menu) && (
				<GridToolbarRow
					{...row}
					menu={menu}
					menuOnly={!showRow}
					releaseFocus={() => {
						if (toolbarRef.current) focusFromInput(toolbarFocusFallback(toolbarRef.current))
					}}
				/>
			)}

			{showBatch && (
				<GridBatchBar
					toolbarRef={toolbarRef}
					batchActions={batchActions}
					selection={selection}
					setSelection={setSelection}
				/>
			)}
		</div>
	)
}
