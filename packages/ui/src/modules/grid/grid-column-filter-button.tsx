'use client'

import { ListFilter, ListFilterPlus } from 'lucide-react'
import {
	Suspense,
	lazy,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { IconButton } from '../../components/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { resolveOption } from '../../utilities/resolve-option'
import { isQueryActive } from '../query/engine/query-active'
import { createGroup, createRule } from '../query/engine/query-node'
import type { QueryField, QueryFieldType, QueryGroup } from '../query/engine/types'
import { columnLabel } from './engine/grid-column/label'
import { choicesQuery, filterChoices } from './engine/grid-filter/choices'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnFacets, GridColumnFilter } from './engine/grid-table/filter-view'
import { GridOverlayDensity } from './grid-region'
import type { GridColumn, GridColumnFilterOptions } from './types'

/**
 * The filter sheet, loaded on the first open. It carries the query builder, the
 * date picker, and the calendar, which a grid that nobody filters does not need.
 *
 * @internal
 */
const GridColumnFilterSheet = lazy(() =>
	import('./grid-column-filter-sheet').then((module) => ({
		default: module.GridColumnFilterSheet,
	})),
)

/** The subset of a column the filter sheet reads. @internal */
type FilterColumn = Pick<GridColumn<unknown>, 'id' | 'title' | 'filterable' | 'sortable'>

/** The filter of `filterable={true}`: a text editor. @internal */
const FILTER_DEFAULTS: { type: QueryFieldType } = { type: 'text' }

/** The filter options of a column, resolved over {@link FILTER_DEFAULTS}. @internal */
function filterOptions(column: FilterColumn): GridColumnFilterOptions & { type: QueryFieldType } {
	return resolveOption(column.filterable, FILTER_DEFAULTS) ?? FILTER_DEFAULTS
}

/**
 * Whether the sheet of the column reads facets: a `select` lists the values with
 * their row counts, and a `number` clamps to their span.
 *
 * @internal
 */
function takesFacets(column: FilterColumn): boolean {
	const { type } = filterOptions(column)

	return type === 'select' || type === 'number'
}

/**
 * The single query field that the sheet of a column edits. The `span` of a
 * `number` field is the faceted `[min, max]` of the data of the column, and its
 * `between` editor clamps to it.
 *
 * @internal
 */
function sheetField(column: FilterColumn, facets: GridColumnFacets | null): QueryField {
	const { type } = filterOptions(column)

	const span = type === 'number' ? facets?.span : undefined

	return {
		name: String(column.id),
		label: columnLabel(column),
		type,
		...(span ? { span } : {}),
	}
}

/**
 * The query a sheet opens on with no applied query: one new rule of the field,
 * `contains` for text. The checklist of a `select` opens with no value checked.
 *
 * @internal
 */
function seedQuery(field: QueryField): QueryGroup {
	if (field.type === 'select') return choicesQuery(field, [])

	const rule = createRule(field)

	return createGroup('and', [field.type === 'text' ? { ...rule, operator: 'contains' } : rule])
}

/**
 * Moves focus to the sort button of a column header, else to the header cell.
 * A header cell is not in the tab order, so it takes `tabindex="-1"` for as
 * long as it holds focus. Then a click on the header still focuses the grid.
 *
 * @internal
 */
function focusHeader(header: HTMLElement | null) {
	if (!header?.isConnected) return

	// The title leaf of a sortable header sits in its sort button.
	const sort = header.querySelector('[data-grid-content]')?.closest('button')

	if (sort) {
		focusFromInput(sort)

		return
	}

	if (!header.hasAttribute('tabindex')) {
		header.tabIndex = -1

		header.addEventListener('blur', () => header.removeAttribute('tabindex'), { once: true })
	}

	focusFromInput(header)
}

/**
 * Whether the focus needs a place after Apply or Clear swaps the trigger. The
 * owner of a controlled filter can refuse the swap and make it later, after the
 * reader moved to another control. That control keeps the focus.
 *
 * @param pressed - The control in the sheet or in the menu that was pressed.
 * @param header - The header cell of the trigger.
 * @internal
 */
function lacksFocus(pressed: Element | null, header: HTMLElement | null): boolean {
	const focused = document.activeElement

	if (focused === null || focused === document.body || focused === pressed) return true

	return header?.contains(focused) === true
}

/** Props for {@link GridColumnFilterButton}. @internal */
type GridColumnFilterButtonProps = {
	column: FilterColumn
	filter: GridColumnFilter
	/**
	 * The column's current query tree, threaded as a prop rather than read live
	 * off `filter`. A change therefore re-renders this button through the memoized
	 * header cell. That keeps the active accent and the sheet's reopened draft in
	 * step with what's actually applied.
	 */
	query: QueryGroup | undefined
	/** Whether the resting button shows. It is false on a grid with no rows. An applied filter shows its button in each case. */
	interactive: boolean
}

/**
 * Filter affordance for a filterable column header: an icon button opening a
 * right-side sheet ({@link GridColumnFilterSheet}). The sheet loads on the first
 * open. A `select` column gets a checklist of its values. Each other column gets
 * a single-field query builder. There
 * is no field selector and no nested groups, just operator + value rules joined
 * by AND/OR.
 *
 * Edits accumulate in a local draft, and nothing reaches the engine until the
 * sheet's **Apply** settles it. Dismissing (Cancel, Escape, backdrop) discards
 * the draft, so the applied filter stands. While a filter is applied the header
 * button turns into a menu. **Edit filters** reopens the sheet on the applied
 * query, and **Clear filters** lifts it outright. A filter is therefore cleared
 * without stepping through the sheet. The button reads accent from the applied
 * query, not the draft.
 *
 * It stays mounted while the grid has no rows, so an open sheet keeps its draft
 * when a refetch clears the rows.
 *
 * @internal
 */
export function GridColumnFilterButton({
	column,
	filter,
	query,
	interactive,
}: GridColumnFilterButtonProps) {
	const intl = useIntl()

	// The facets the sheet offers, which the grid computes from its rows as the
	// sheet opens (see `GridColumnFilter.facets`). They change with the rows and
	// the other filters, so each open reads them again. They stay after a close,
	// so the sheet keeps its options while it animates out.
	const [facets, setFacets] = useState<GridColumnFacets | null>(null)

	// The query that the sheet opened on, kept with the facets for the same reason.
	const [applied, setApplied] = useState<QueryGroup | undefined>(undefined)

	const field = useMemo(() => sheetField(column, facets), [column, facets])

	const [draft, setDraft] = useState<QueryGroup>(() => seedQuery(field))

	// The values that the checklist of a `select` offers, or `null` for the query
	// builder. The declared options come from the column, so an open sheet shows
	// options that arrive late. The draft keeps a checked value in the list when the
	// new options do not hold it.
	const choices = useMemo(() => {
		const { type, options } = filterOptions(column)

		return type === 'select' ? filterChoices(options, facets, [applied, draft]) : null
	}, [column, facets, applied, draft])

	const [open, setOpen] = useState(false)

	// Whether the sheet has opened at least once. The sheet and its code load on
	// the first open. After that the sheet stays mounted, because a closing sheet
	// has an exit to play. Adjusted during render, so the open render mounts it.
	const [sheetMounted, setSheetMounted] = useState(open)

	if (open && !sheetMounted) setSheetMounted(true)

	// Open the sheet on the applied query, so editing always resumes from what's in
	// effect. With no applied query it opens on the seed ({@link seedQuery}). An
	// unapplied draft is dropped on close.
	function openSheet() {
		const next = takesFacets(column) ? filter.facets(column.id, query) : null

		setFacets(next)

		setApplied(query)

		setDraft(query ?? seedQuery(sheetField(column, next)))

		setOpen(true)
	}

	function handleOpenChange(next: boolean) {
		if (next) openSheet()
		else setOpen(false)
	}

	// The `'menu'` affordance opens this column's sheet from the context menu (there
	// is no resting header funnel to click). The effect runs only on a fresh
	// request for this column, so a query change can't clobber an edit in flight. The
	// open consumes the request, so a button that mounts again does not open the
	// sheet again.
	const onOpenRequest = useEffectEvent(() => {
		openSheet()

		filter.requestOpen(null)
	})

	useEffect(() => {
		if (filter.openColumn === column.id) onOpenRequest()
	}, [filter.openColumn, column.id])

	// Settle the draft onto the engine and close. A draft of only blank rules
	// applies as "no constraint" (the evaluator skips value-less rules), so Apply
	// doubles as a clear.
	function apply() {
		const next = isQueryActive(draft)

		if (next !== active) settleTo(next)

		filter.setQuery(column.id, draft)

		setOpen(false)
	}

	// Clear the applied filter outright: the one-press path to undo a filter,
	// distinct from Apply's commit and Cancel's discard. Offered from the header
	// menu the button becomes while a filter is applied (the sheet is closed then,
	// so there's no open state to settle).
	function clear() {
		settleTo(false)

		filter.setQuery(column.id, undefined)
	}

	// Accent the button only when the applied query actually constrains rows (a
	// real value, or a value-less operator like "is Empty"), not merely because a
	// rule exists (a freshly seeded, added-then-emptied, or all-cleared query).
	const active = query != null && isQueryActive(query)

	// In the `'menu'` affordance the resting funnel is dropped: the filter lives in
	// the column's right-click menu, so the header keeps its full width. `'header'`
	// always shows it. A column with no sort button keeps it under `'menu'` too:
	// its header then has no focus stop, so the keyboard cannot open the menu, and
	// the funnel is the one keyboard path to the filter. Read only where no filter
	// is applied: an active filter turns the trigger into the edit/clear menu below
	// either way, and the sheet renders regardless, so the menu can open it under
	// both affordances.
	const showRestingFunnel = interactive && (filter.affordance !== 'menu' || !column.sortable)

	// Apply and Clear swap the resting funnel for the menu trigger, or back. The
	// sheet and the menu return focus to the trigger that opened them, which is
	// gone, so focus would fall to the page. The trigger of the new state takes it.
	// The `'menu'` affordance has no trigger with no filter applied, and an empty
	// grid hides the whole button. There the header of the column takes focus.
	const triggerRef = useRef<HTMLButtonElement>(null)

	// The applied state that Apply or Clear moved to, or `null` with no swap to follow.
	const refocusRef = useRef<boolean | null>(null)

	// The header cell of the trigger, read while the trigger is mounted.
	const headerRef = useRef<HTMLElement | null>(null)

	// The control in the sheet or in the menu that Apply or Clear pressed.
	const pressedRef = useRef<Element | null>(null)

	function settleTo(next: boolean) {
		refocusRef.current = next

		headerRef.current = triggerRef.current?.closest('th') ?? null

		pressedRef.current = document.activeElement
	}

	useLayoutEffect(() => {
		if (refocusRef.current !== active) return

		refocusRef.current = null

		if (!lacksFocus(pressedRef.current, headerRef.current)) return

		if (triggerRef.current) focusFromInput(triggerRef.current)
		else focusHeader(headerRef.current)
	}, [active])

	const label = columnLabel(column)

	return (
		<>
			{active ? (
				// An applied filter turns the trigger into a menu: edit the query in the
				// sheet, or clear the filter without opening it. The trigger keeps the
				// accent (`color`), the "+"-marked icon, and the applied-state name.
				//
				// `GridOverlayDensity` gives the panel the step around the grid, as it gives
				// the sheet below. The trigger stays on the scope of the table, where header
				// chrome belongs.
				<Menu placement="bottom-end">
					<MenuTrigger>
						<IconButton
							ref={triggerRef}
							color="blue"
							active
							// Name carries the applied state so it isn't conveyed by color
							// alone (WCAG 1.4.1 / 4.1.2); the menu's open state rides
							// aria-expanded, wired by MenuTrigger.
							aria-label={intl.formatMessage(gridMessages.filterActive, { column: label })}
							// The active icon adds a "+" so the applied state reads by shape,
							// not the accent color alone (WCAG 1.4.1).
							icon={ListFilterPlus}
							className={cn(k.filter.button.base)}
						/>
					</MenuTrigger>

					<GridOverlayDensity>
						<MenuContent>
							<MenuItem onAction={() => handleOpenChange(true)}>
								<MenuLabel>{intl.formatMessage(gridMessages.editFilters)}</MenuLabel>
							</MenuItem>

							<MenuItem onAction={clear}>
								<MenuLabel>{intl.formatMessage(gridMessages.clearFilters)}</MenuLabel>
							</MenuItem>
						</MenuContent>
					</GridOverlayDensity>
				</Menu>
			) : null}

			{!active && showRestingFunnel ? (
				<IconButton
					ref={triggerRef}
					aria-label={intl.formatMessage(gridMessages.filterNamed, { column: label })}
					aria-haspopup="dialog"
					aria-expanded={open}
					icon={ListFilter}
					data-open={dataAttr(open)}
					// The resting muted tint, dropped once a filter accents the button.
					className={cn(k.filter.button.base, k.filter.button.idle)}
					onClick={() => handleOpenChange(true)}
				/>
			) : null}

			{/* The sheet suspends on its first open, while its code loads. The
			    boundary keeps that wait here. The sheet then mounts open, and its
			    focus moves into the sheet as on every later open. */}
			{sheetMounted ? (
				<Suspense fallback={null}>
					<GridColumnFilterSheet
						open={open}
						onOpenChange={handleOpenChange}
						label={label}
						field={field}
						choices={choices}
						draft={draft}
						onDraftChange={setDraft}
						onApply={apply}
					/>
				</Suspense>
			) : null}
		</>
	)
}
