'use client'

import { useCallback, useMemo, useState } from 'react'
import { useControllableFlag } from '../../hooks/use-controllable'
import { useIntl } from '../../primitives/intl/context'
import { resolveOption } from '../../utilities/resolve-option'
import type { GridSortState } from './context'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnResize } from './engine/grid-table/resize-view'
import { SURFACES_OFF, resolveToolSurfaces } from './engine/grid-tools'
import type { GridWidthAction } from './grid-auto-size-confirm-dialog'
import type { GridColumnManagerOptions } from './grid-data-types'
import type { GridColumnSizingState, GridContextMenuOptions } from './types'

/** Context menus are on by default (both header and cell); `contextMenu={false}` disables them. @internal */
const DEFAULT_CONTEXT_MENU = { column: true, cell: true } as const

/** The column manager takes no option that it must fill in. @internal */
const NO_MANAGER_OPTIONS: GridColumnManagerOptions = {}

/**
 * A width action as the menu runs it: `run` outright, or a request for the
 * confirm dialog while a sizing preference is in play. A reset clears the
 * preference that the grid started with, so the click reads the widths of that
 * moment. `null` when the grid offers no such action. @internal
 */
function confirmed(
	action: GridWidthAction,
	run: (() => void) | null,
	hasSizingPreference: boolean,
	readSizingPreference: () => GridColumnSizingState,
	setAction: (action: GridWidthAction) => void,
	setOpen: (open: boolean) => void,
): (() => void) | null {
	if (!run) return null

	if (!hasSizingPreference) return run

	return () => {
		if (Object.keys(readSizingPreference()).length === 0) {
			run()

			return
		}

		setAction(action)

		setOpen(true)
	}
}

/**
 * Resolves the column-manager gates, lifts the dialog's open state, and derives
 * the header context-menu actions (sort a column, open the manager). The manager
 * takes the standard {@link GridToolSurfaces}: the context-menu item by default,
 * the toolbar button opt-in, and `columnManager={false}` as the off switch.
 * Split out of `GridData` so its body stays within the cognitive-complexity
 * budget.
 *
 * @internal
 */
export function useGridMenuActions<T>({
	contextMenu,
	columnManager,
	resize,
	setSort,
	hasData,
	hasSizingPreference,
	readSizingPreference,
}: {
	contextMenu: boolean | GridContextMenuOptions<T> | undefined
	/**
	 * The `columnManager` prop as passed, `false` and all: the surfaces read the
	 * off switch straight off it. Its visibility bindings are seeded elsewhere;
	 * nothing read here is seeded.
	 */
	columnManager: boolean | GridColumnManagerOptions | undefined
	resize: GridColumnResize | null
	setSort: (sort: GridSortState[]) => void
	/** Right-click menus stand down with no source data (its items act on rows). */
	hasData: boolean
	/**
	 * Whether the grid started with a saved column-width preference. "Auto-size
	 * all columns" and "Reset column widths" then confirm before they run, because
	 * each discards the saved widths.
	 */
	hasSizingPreference: boolean
	/** Reads the saved widths that are in play now (see `useGridTable`). It is stable. */
	readSizingPreference: () => GridColumnSizingState
}) {
	const intl = useIntl()

	// Context menus are on by default (`false` opts out). With no data they stand
	// down *behaviorally* (`contextMenuEnabled`), never structurally: resolving
	// the config to `undefined` here would unmount the menu wrapper and remount
	// the whole table region when data arrives, tearing the scroll container out
	// from under the virtualizer mid-commit (rows then never render).
	// A side that the object leaves out keeps its default, `true`.
	const menu = useMemo(
		() => resolveOption(contextMenu ?? true, DEFAULT_CONTEXT_MENU) ?? undefined,
		[contextMenu],
	)

	// `columnManager={false}` is the master off switch, and it carries itself: a
	// manager that is off has no surfaces and no `open` binding either.
	const manager = resolveOption(columnManager ?? true, NO_MANAGER_OPTIONS)

	const surfaces = manager ? resolveToolSurfaces(manager) : SURFACES_OFF

	const managerLabel = manager?.label ?? intl.formatMessage(gridMessages.manageColumns)

	// Two entry points to the dialog: the opt-in toolbar button, and the header
	// menu's "Manage columns" item (on by default, but only ever shown inside a
	// column menu, so the menu's own switch gates it too).
	const showButton = surfaces.toolbar

	const menuItemReachable = surfaces.contextMenu && Boolean(menu?.column)

	// A host that drives the dialog from its own chrome binds `open` and turns
	// both surfaces off; the dialog still mounts, or the binding would be inert.
	const openBound = manager?.open !== undefined || manager?.defaultOpen !== undefined

	const renderDialog = showButton || menuItemReachable || openBound

	const [open, setOpen] = useControllableFlag({
		value: manager?.open,
		defaultValue: manager?.defaultOpen,
		onValueChange: manager?.onOpenChange,
	})

	// The menu sets a single-column sort, replacing any multi-column sort; Clear
	// sort empties it. (Multi-column sorting is the header Shift-click path.)
	const sortColumn = useCallback(
		(column: string | number, direction: GridSortState['direction']) =>
			setSort([{ column, direction }]),
		[setSort],
	)

	const clearSort = useCallback(() => setSort([]), [setSort])

	// "Auto-size all columns" and "Reset column widths" each discard the saved
	// widths. With a sizing preference in play, each detours through a
	// confirmation. Without one, each runs outright. The pending action outlives
	// the close, so the dialog keeps its copy while it animates out.
	const [widthConfirmOpen, setWidthConfirmOpen] = useState(false)

	const [widthAction, setWidthAction] = useState<GridWidthAction>('auto-size')

	const autoSizeAll = resize?.autoSizeAll ?? null

	const resetWidths = resize?.resetWidths ?? null

	const autoSizeColumns = useMemo(
		() =>
			confirmed(
				'auto-size',
				autoSizeAll,
				hasSizingPreference,
				readSizingPreference,
				setWidthAction,
				setWidthConfirmOpen,
			),
		[autoSizeAll, hasSizingPreference, readSizingPreference],
	)

	// A reset of the automatic widths changes nothing, so the item shows only while a
	// column holds a width of its own.
	const customized = resize?.customized ?? false

	const resetColumnWidths = useMemo(
		() =>
			confirmed(
				'reset',
				customized ? resetWidths : null,
				hasSizingPreference,
				readSizingPreference,
				setWidthAction,
				setWidthConfirmOpen,
			),
		[customized, resetWidths, hasSizingPreference, readSizingPreference],
	)

	const confirmWidthAction = useMemo(() => {
		if (!autoSizeAll || !resetWidths) return null

		return (action: GridWidthAction) => (action === 'reset' ? resetWidths() : autoSizeAll())
	}, [autoSizeAll, resetWidths])

	// Opens the dialog for an item of a menu builder, on any surface that mounts it.
	const openColumnManager = useMemo(
		() => (renderDialog ? () => setOpen(true) : null),
		[renderDialog, setOpen],
	)

	// Backs the menu's "Manage columns" item (the header menu's and the
	// column-group band's alike); `null` keeps it out. Gated on the menu item
	// rather than on `renderDialog`, so a manager placed on the toolbar alone
	// stays off the menus, and non-null still implies a mounted dialog.
	const chooseColumns = menuItemReachable ? openColumnManager : null

	return {
		contextMenu: menu,
		// Right-click menus stand down with no source data (their items act on rows).
		contextMenuEnabled: hasData,
		renderDialog,
		showButton,
		managerButton: surfaces.button,
		managerLabel,
		columnManagerOpen: open ?? false,
		setColumnManagerOpen: setOpen,
		sortColumn,
		clearSort,
		// Header "Auto-size all columns" and "Reset column widths": only when
		// resizing is on, and the reset only while a column holds its own width. Each
		// detours through the confirm dialog while a sizing preference is in play.
		autoSizeColumns,
		resetColumnWidths,
		// The confirm dialog's wiring: open state, the pending action, and its run.
		widthConfirmOpen,
		setWidthConfirmOpen,
		widthAction,
		confirmWidthAction,
		// Header "Auto-size this column": sizes one column to its content; only
		// when resizing is on.
		autoSizeColumn: resize?.autoSizeColumn ?? null,
		chooseColumns,
		openColumnManager,
	}
}
