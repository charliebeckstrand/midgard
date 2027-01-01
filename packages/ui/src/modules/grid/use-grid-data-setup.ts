'use client'

import { useComposedRefs } from 'motion/react'
import type { RefCallback } from 'react'
import { useMemo, useRef } from 'react'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { useStableValue } from '../../hooks/use-stable-value'
import { useDensityScope } from '../../primitives/density/context'
import { useDensityStep } from '../../primitives/density/use-density-step'
import { useIntl } from '../../primitives/intl/context'
import { samePhone, shownPhone } from './engine/grid-phone'
import { resolveCursorRequest } from './grid-data-resolvers'
import type { GridDataProps, GridEditSource } from './grid-data-types'
import type { GridCursorInput } from './use-grid-cursor'
import { useGridDataActivation } from './use-grid-data-activation'
import { useGridDataColumns } from './use-grid-data-columns'
import { useGridIndexRefs } from './use-grid-index'
import type { GridScrollRowIntoView } from './use-grid-navigation'
import { useGridRangeFiguresOps } from './use-grid-range-figures'
import { useGridRowHeight } from './use-grid-row-height'

/**
 * The first phase of {@link GridData}, ahead of the cursor: the invariants of
 * the props, the density, the refs of the grid, the columns with their pin
 * state, row grouping and the gates it sets, the index refs, and the
 * activation of the click handlers. It ends with the input of the cursor
 * phase, which the read-only cursor and the editing cursor take alike.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridDataSetup<T>(props: GridDataProps<T>) {
	const {
		columns,
		rows,
		getKey,
		preferences,
		phoneColumns,
		phoneLead,
		phoneLeadSize,
		grandTotalRow = false,
		columnOrder: columnOrderConfigProp,
		pinning: pinningConfig,
		columnManager: columnManagerConfigProp,
		columnGroups: groupsConfig,
		groupBy: groupByConfig,
		rowSection,
		expandable: expandableConfig,
		pagination: paginationConfig,
		columnSizing: columnSizingConfigProp,
		navigable = false,
		range = false,
		onActiveCellChange,
		onCollapsedChange,
		editable,
		onRowClick,
		onCellClick,
		onRowDoubleClick,
		onCellDoubleClick,
		rowLabel,
		header,
		maxHeight,
		windowed,
		infiniteScroll: infiniteScrollConfig,
		tableProps,
		size,
		condensed = false,
		truncate = true,
	} = props

	// The wrapper has an automatic height, so a percentage `maxHeight` sets no
	// limit.
	useDevWarning(
		maxHeight?.trim().endsWith('%') === true,
		`<Grid maxHeight="${maxHeight}">: a percentage can't bind. The grid's wrapper is auto-height, so the scroll region gets no cap. Use a fixed CSS length, or \`maxHeight="fill"\` inside a CSS-sized parent.`,
	)

	// The painted step: an explicit `size`, or `sm` under `condensed`, which is a
	// tight preset for every density-derived metric. It becomes the scope of the
	// table. Without it, the table writes no scope, and the cells, the resize
	// metrics, and the reveal padding take the step of the nearest scope in CSS.
	// So the server markup is right at the first paint.
	const density = condensed ? 'sm' : size

	// Read here, above the scope of the table, so it is the density scope
	// *surrounding* the grid: what an overlay the grid spawns renders at (see
	// `GridOverlayDensity`). It is the scope, not the step, so it comes from the
	// markup and does not change after hydration.
	const overlayScope = useDensityScope()

	// The step as a JS value, for the work after mount that needs a number: the
	// virtualizer's row estimate and the autosizer's refit key. With no scope of
	// its own, the table takes the step around the grid.
	const step = useDensityStep(density)

	// Sticky header pins the header row while the body scrolls (forcing a scroll
	// wrapper); resolved from the `header` config's `position`.
	const stickyHeader = header?.position === 'sticky'

	// The grid's root. The autosizer measures it to fit resizable columns to the
	// available width, and a pin narration reads its direction.
	const wrapperRef = useRef<HTMLDivElement>(null)

	// Published by the virtualized body while mounted (null otherwise), so the cursor
	// can scroll an off-window row into the rendered window before pointing
	// `aria-activedescendant` at it.
	const scrollRowIntoViewRef = useRef<GridScrollRowIntoView | null>(null)

	// The grid's scroll container (sticky/virtualized), attached through the scroll
	// region; the cursor measures it for the viewport-relative PageUp/Down step.
	const scrollRef = useRef<HTMLDivElement>(null)

	// The grid `<table>`, the tab stop of the cursor, attached through
	// `resolveTableProps`.
	const tableRef = useRef<HTMLTableElement>(null)

	// Phase 1: the columns, the pin state, row grouping, and the gates it sets.
	const {
		columnOrderConfig,
		columnSizingConfig,
		columnManagerConfig,
		rowGrouping,
		groupingMode,
		detail,
		gated,
		infiniteScroll,
		group,
		columnView,
	} = useGridDataColumns<T>({
		columns,
		rowCount: rows.length,
		preferences,
		columnOrder: columnOrderConfigProp,
		pinning: pinningConfig,
		columnManager: columnManagerConfigProp,
		columnSizing: columnSizingConfigProp,
		columnGroups: groupsConfig,
		onCollapsedChange,
		groupBy: groupByConfig,
		expandable: expandableConfig,
		sectioned: rowSection !== undefined,
		windowed,
		infiniteScroll: infiniteScrollConfig,
		pagination: paginationConfig,
		wrapperRef,
	})

	// A grouped or a master-detail body renders rows of its own, so it has no sections.
	const section = groupingMode.active || detail.active ? undefined : rowSection

	// Under pagination, the row count is the total of the server or of the client
	// rows, which holds no subtitle. A subtitle then takes no row index, as an open
	// panel takes none.
	const paginated = gated.pagination != null

	const sections = useMemo(
		() => (section ? { read: section, indexed: !paginated } : null),
		[section, paginated],
	)

	// A sectioned body has rows between the data rows, as a grouped one has.
	const grouped = groupingMode.active || sections !== null

	// The columns of the phone layout, or `null` with none. A grouped or a
	// master-detail body, a body with fields, and a grand total keep the table.
	const phone = useStableValue(
		phoneColumns && !groupingMode.active && !detail.active && !editable && !grandTotalRow
			? shownPhone(phoneColumns, columnView.layoutHidden, phoneLead, phoneLeadSize)
			: null,
		samePhone,
	)

	// A windowed grid takes its estimate from a measured row (see
	// `useGridRowHeight`). A grid with no window reads no estimate, so it
	// measures nothing.
	const { rowHeight, mixed, measureRef, readRenderedRow } = useGridRowHeight(
		gated.windowed,
		{
			density: step,
			truncate,
			columnIds: columnView.pinnedColumns.flatMap(({ id }) =>
				columnView.layoutHidden.has(String(id)) ? [] : [id],
			),
		},
		!grouped && !detail.active,
	)

	// The consumer's `tableProps.ref`, the grid's own ref, and the row measure,
	// on one node. The cursor reads the grid's ref to reseat focus on its own
	// tab stop.
	const tableElementRef: RefCallback<HTMLTableElement> = useComposedRefs(
		tableRef,
		measureRef,
		tableProps?.ref,
	)

	const {
		grouping,
		setGrouping,
		groupRow,
		expanded: groupExpanded,
		setExpanded: setGroupExpanded,
		manualExpanded,
		toggleGroup,
		header: groupLabel,
	} = rowGrouping

	const { groupingActive, manualGroupingActive } = groupingMode

	// The inputs of phase 2, the keyboard cursor and its editing layer. The
	// cursor reads the index state that the view phase resolves, through these
	// refs.
	const intl = useIntl()

	const editSource: GridEditSource<T> = { rows, columns, getKey, rowLabel, intl }

	const indexRefs = useGridIndexRefs(editSource)

	// The figures of the range, which the cursor speaks and the footer shows.
	const rangeFigures = useGridRangeFiguresOps(props.footer?.rangeFigures)

	const activation = useGridDataActivation<T>({
		refs: indexRefs,
		source: editSource,
		onRowClick,
		onCellClick,
		onRowDoubleClick,
		onCellDoubleClick,
	})

	const cursorInput: GridCursorInput<T> = {
		// A click handler turns the cursor on, so Enter or Space fires it.
		navigable: resolveCursorRequest(navigable, {
			onRowClick,
			onCellClick,
			onRowDoubleClick,
			onCellDoubleClick,
		}),
		// The binding is the opt-in, as `true` is. `useGridRangeValue` reads its value.
		range: range !== false,
		rangeFigures,
		editable,
		columns: columnView.pinnedColumns,
		onRowActivate: activation.onRowActivate,
		onCellActivate: activation.onCellActivate,
		onActiveCellChange,
		selectableRef: indexRefs.selectableRef,
		toggleActiveRow: activation.toggleActiveRow,
		scrollRowIntoViewRef,
		scrollContainerRef: scrollRef,
		tableRef,
		phone,
		refs: indexRefs,
		editSource,
	}

	return {
		density,
		phone,
		overlayScope,
		step,
		stickyHeader,
		wrapperRef,
		scrollRowIntoViewRef,
		scrollRef,
		columnOrderConfig,
		columnSizingConfig,
		columnManagerConfig,
		groupingMode,
		detail,
		sections,
		grouped,
		gated,
		infiniteScroll,
		group,
		columnView,
		rowHeight,
		mixed,
		readRenderedRow,
		tableElementRef,
		grouping,
		setGrouping,
		groupRow,
		groupExpanded,
		setGroupExpanded,
		manualExpanded,
		toggleGroup,
		groupLabel,
		groupingActive,
		manualGroupingActive,
		indexRefs,
		activation,
		cursorInput,
	}
}

/** What {@link useGridDataSetup} gives the later phases of {@link GridData}. @internal */
export type GridDataSetup<T> = ReturnType<typeof useGridDataSetup<T>>
