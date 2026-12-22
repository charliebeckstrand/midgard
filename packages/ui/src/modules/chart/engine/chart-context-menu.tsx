'use client'

import { Clipboard, Download, Image as ImageIcon, Maximize2, Table2 } from 'lucide-react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import { cloneElement, isValidElement, use, useCallback, useMemo, useRef, useState } from 'react'
import { Button } from '../../../components/button'
import { ContextMenu } from '../../../components/context-menu'
import type { ContextMenuItem, ContextMenuOptions } from '../../../components/context-menu/types'
import { Dialog, DialogClose, DialogFooter, DialogPanel } from '../../../components/dialog'
import { downloadBlob } from '../../../core/download-blob'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { PlotMenuContext } from '../../../plot/context'
import { Glyph } from '../../../primitives/glyph/glyph'
import { HeaderActionsContext } from '../../../primitives/header/context'
import { useHeaderActions } from '../../../primitives/header/use-header-actions'
import { useIntl } from '../../../primitives/intl/context'
import { intlMessages } from '../../../primitives/intl/intl-messages'
import { copyText, downloadCsv } from '../../../utilities/export-output'
import { ChartDataDialog } from './chart-data-dialog'
import type { ChartImageType } from './chart-export'
import { chartFileName, rasterizeImage, readoutToCsv } from './chart-export'
import type { ChartMenuDefaultKey } from './chart-menu-entries'
import { NO_MENU_TARGET, chartMenuDefaultKeys, chartMenuEntries } from './chart-menu-entries'
import { chartMenuName, chartMessages } from './chart-messages'
import type { ChartMenuMark } from './context'
import { ChartFullscreenContext } from './context'
import type { ChartReadoutSource } from './types'
import { resolveChartContextMenu, useChartMenuShown } from './use-chart-menu'

/**
 * The mark the pointer was over when the right-click landed. A menu item can act on that mark,
 * rather than the chart as a whole. A chart whose crosshair snaps reads the whole column, so
 * there any point in the plot targets its column, and on a scatter the nearest point of that
 * column. Each field is `null` when the click landed
 * off any mark (bare plot, plot padding, the legend, the header).
 */
export type ChartContextMenuTarget = {
	/**
	 * The datum's index within the chart's categories, the same index
	 * {@link SectorChartProps.onCategoryClick} reports. Use it to read the underlying value out
	 * of your own data by position. On a heatmap, it is the cell under the pointer or the
	 * keyboard cursor, row by row: its row times the column count, plus its column. On a
	 * scatter, it is the row of the point in `data`, as `onPointClick` reports it.
	 */
	index: number | null
	/**
	 * The index in `series` of the series that holds the point, on a scatter. The points of a
	 * scatter have no shared categories, so the series and {@link index} together name one
	 * point. It is `null` on a chart that is not a scatter or a bubble chart.
	 */
	series: number | null
	/**
	 * The text that the chart writes for the mark: the label of its category on the band axis,
	 * which the tooltip title also shows. A date category reads in the same format as the axis,
	 * so an item label can name the mark without a second formatter. On a heatmap, it is the
	 * column and the row of the cell, as the keyboard cursor speaks them. On a scatter, it is the
	 * text of the point, as the keyboard cursor speaks it. On a choropleth, it is the region id
	 * of the row, as the CSV writes it.
	 */
	label: string | null
}

/**
 * The outcome of one image export, delivered to {@link ChartContextMenuOptions.onExport}.
 *
 * Shaped like the form's `SubmitOutcome`, because it answers the same question: the operation
 * finished, and the caller needs to know which way. `type` is on both arms, so a caller that
 * offers PNG and JPG can tell which one the reader asked for.
 */
export type ChartExportOutcome =
	| { ok: true; type: ChartImageType; fileName: string }
	| { ok: false; type: ChartImageType; error: unknown }

/**
 * A chart's right-click menu configuration: the shared {@link ContextMenuOptions}
 * (custom `items`, `insert`) plus the chart's own export
 * options.
 */
export type ChartContextMenuOptions = Omit<ContextMenuOptions, 'items'> & {
	/**
	 * Custom entries to add to the menu, rendered in array order.
	 *
	 * Pass a function to build them from the mark under the pointer. It is the hook
	 * for a per-mark action ("View the shipments behind this bar"), whose label can
	 * name the mark it will act on. It is called with `index: null` when the
	 * right-click missed every mark, so an item that needs one can be omitted.
	 *
	 * The menu reads the mark with `tooltip={false}` too. The pointer then lights
	 * the mark. The plot takes a tab stop, and a menu key opens on the mark under
	 * the cursor.
	 *
	 * An item with the key of a default item replaces that default in its place.
	 * The keys are `'fullscreen'`, `'view-data'`, `'copy-data'`, `'download-png'`,
	 * `'download-jpg'`, and `'download-csv'`. Thus a dashboard tile can give its
	 * own Fullscreen, which enlarges the whole tile, and keep the other defaults.
	 * A replaced `'view-data'` item also gives its action to the View data
	 * button of the header row. With no `onAction`, it removes that button.
	 */
	items?: ContextMenuItem[] | ((target: ChartContextMenuTarget) => ContextMenuItem[])
	/**
	 * Include the legend in the downloaded PNG / JPG. Off exports the plot and
	 * header alone, cropped so that no gap remains where the legend was.
	 * @defaultValue true
	 */
	downloadLegend?: boolean
	/**
	 * Shows a menu button where the primary pointer is coarse, such as a phone.
	 * The button opens the same menu. Off, a touch hold on the chart is the one
	 * way to the menu on a touch screen. A fine pointer never shows the button,
	 * and opens the menu on a right-click or a key either way.
	 * @defaultValue false
	 */
	button?: boolean
	/**
	 * Fires when the fullscreen dialog opens or closes, whatever drove it: the Fullscreen
	 * item, the Close button, `Escape`, or an outside press.
	 *
	 * Observation only. The menu owns the dialog and there is no `open` option to pair
	 * with. Use it to suspend work behind the enlarged chart, or to mirror the view
	 * elsewhere. Never fires without a `fullscreen` element to open.
	 */
	onFullscreenChange?: (fullscreen: boolean) => void
	/**
	 * The callback that receives the outcome of each Download PNG or Download JPG
	 * action, success or failure.
	 *
	 * The menu shows nothing when an image export fails, so this callback is the one
	 * report of a failure. An image that the browser cannot decode, a tainted canvas,
	 * and a canvas that gives no blob all arrive as `{ ok: false }`. Use it to report
	 * the failure, or to count a successful download. The CSV and copy actions do not
	 * report here.
	 */
	onExport?: (outcome: ChartExportOutcome) => void
}

/**
 * The state-mirror reports the fullscreen copy must not raise.
 *
 * Each names a switchboard or a view the copy holds separately from the chart it
 * was cloned from. They are the legend's hidden set and emphasis, and the map's
 * view transform, when a map element declares it. Shed on the clone rather than at each chart, because
 * the clone is the one place that knows a second instance exists.
 *
 * @internal
 */
const FULLSCREEN_SHED_REPORTS = ['onHiddenItemsChange', 'onEmphasisChange', 'onViewChange'] as const

/**
 * The shed, narrowed to the keys this element actually declares.
 *
 * `cloneElement` merges by key, so naming a prop the element does not take adds
 * it. An unknown prop rides the chart's rest spread onto the plot element, where
 * React warns and drops it. Only keys already present are overridden.
 *
 * A controlled `hiddenItems` becomes the `defaultHiddenItems` of the copy.
 * The copy thus starts with the entries that the chart hides, and its own
 * legend can then switch them. A controlled set without its report would make
 * each switch in the copy do nothing.
 *
 * @internal
 */
function shedReports(props: Record<string, unknown>): Record<string, unknown> {
	const shed: Record<string, unknown> = Object.fromEntries(
		FULLSCREEN_SHED_REPORTS.filter((key) => key in props).map((key) => [key, undefined]),
	)

	if (props.hiddenItems !== undefined) {
		shed.hiddenItems = undefined

		shed.defaultHiddenItems = props.hiddenItems
	}

	return shed
}

/** Props for {@link ChartContextMenu}. @internal */
export type ChartContextMenuProps = {
	/**
	 * The caller's configuration: custom items, whether to keep the defaults,
	 * where the custom block sits, and whether image downloads keep the legend.
	 * `false` removes the menu; `true` or `undefined` shows the defaults alone.
	 */
	contextMenu: boolean | ChartContextMenuOptions | undefined
	/** The chart root, read on an image-export action to rasterize the whole chart. */
	rootRef: RefObject<HTMLDivElement | null>
	/**
	 * The values behind the marks as a cached thunk, backing the CSV actions;
	 * `null` drops them. Materialized only when an action is selected.
	 */
	readout: ChartReadoutSource | null
	/** The chart title, naming the fullscreen dialog and seeding export filenames. */
	title?: string
	/** The accessible name of the chart, which names the data dialog when the chart has no title. */
	label?: string
	/**
	 * A fresh, re-mountable copy of the chart, rendered large in the fullscreen
	 * dialog so hover and keyboard keep working. The chart re-measures at the
	 * dialog size rather than scaling a still. Absent, the Fullscreen item drops.
	 */
	fullscreen?: ReactElement
	/**
	 * The mark that the menu opened on, or `null` off any mark. Reaches a
	 * function-form `items` as the {@link ChartContextMenuTarget} it builds. The
	 * host owns the hover state and passes it down, because this wrapper sits
	 * outside `ChartHoverContext` (it wraps the provider) and cannot read it.
	 * @internal
	 */
	target?: ChartMenuMark | null
	/**
	 * The text that names the mark at a target, for a chart whose index does not
	 * index the categories of {@link readout}. Absent, the
	 * {@link ChartContextMenuTarget} label is the readout category at the index.
	 * @internal
	 */
	nameTarget?: (index: number, series: number | null) => string | null
	/** The chart, wrapped as the right-click surface. */
	children: ReactNode
}

/**
 * The {@link ChartContextMenuTarget} at `mark`. Its label comes from
 * `nameTarget`, else from the readout category at the index.
 *
 * @internal
 */
function menuTarget(
	mark: ChartMenuMark | null,
	nameTarget: ChartContextMenuProps['nameTarget'],
	readout: ChartReadoutSource | null,
): ChartContextMenuTarget {
	if (mark === null) return NO_MENU_TARGET

	const { index, series } = mark

	const label = nameTarget ? nameTarget(index, series) : readout?.()?.categories[index]

	return { index, series, label: label ?? null }
}

/** Fills the auto-height dialog's width at the chart's ratio, capped so it never runs taller than the viewport. @internal */
const FULLSCREEN_CHART_CLASS = 'w-full max-h-[calc(100dvh-9rem)]'

/**
 * Materializes the readout thunk on selection; no thunk, or a thunk that resolves
 * to no readout, exports the empty CSV its chart would have rendered as a table.
 *
 * @internal
 */
function exportCsv(source: ChartReadoutSource | null): string {
	const readout = source?.() ?? null

	return readout === null ? '' : readoutToCsv(readout)
}

/**
 * The chart family's right-click menu and fullscreen view. Wraps a chart in a
 * {@link ContextMenu} whose default actions merge with any caller
 * {@link ChartContextMenuOptions}. Those actions are Fullscreen, then (with a
 * readout) View data / Copy data, then Download PNG / JPG and (with a readout)
 * Download CSV. Fullscreen opens a large
 * dialog holding a live, re-mounted copy of the chart, centered at its aspect
 * ratio. Image downloads rasterize the whole chart, legend included, unless
 * `downloadLegend` is off. A touch hold on the chart opens the same menu, as
 * {@link ContextMenu} does on any surface.
 *
 * @remarks Image export draws the chart through an SVG `foreignObject`, so its
 * HTML chrome and SVG marks capture together. It inlines computed styles, so
 * the bitmap carries its colors. `contextMenu={false}` renders the chart
 * untouched, leaving the browser's native menu. Inside the fullscreen dialog it
 * renders the chart untouched for a structural reason instead. There it is its
 * own re-mounted copy, so it refuses to wrap itself and no chart nests a second
 * menu.
 *
 * @internal
 */
export function ChartContextMenu({
	contextMenu,
	rootRef,
	readout,
	title,
	label,
	fullscreen,
	target,
	nameTarget,
	children,
}: ChartContextMenuProps) {
	const [open, setOpen] = useState(false)

	// Whether the "View data" dialog is open.
	const [dataOpen, setDataOpen] = useState(false)

	// The re-mounted chart exposes a `tabIndex=0` plot region as the dialog's
	// first tabbable child, and its keyboard handler `preventDefault`s Escape to
	// drop focus rather than close, which would swallow the dialog's own Escape
	// dismissal. Seat initial focus on Close instead, so the dialog opens with a
	// neutral tab stop focused and Escape shuts it.
	const closeRef = useRef<HTMLButtonElement>(null)

	const shown = useChartMenuShown(contextMenu)

	const intl = useIntl()

	const options = resolveChartContextMenu(contextMenu)

	const items = options?.items

	// Each render of the host renders this component. In the chart frame, that is a
	// mark crossing, a legend or reference emphasis, or a right-click. A pointer move
	// that crosses no mark renders neither the host nor this component, because the
	// hover lives in a store. Without the memo, each host render builds a
	// function-form `items` again, with its icon elements, and discards it. The
	// target object is made here, so the memo keys on the mark that the host holds.
	// Only a right-click on a mark sets it, so the mount reads no readout.
	const customItems = useMemo(
		() =>
			typeof items === 'function' ? items(menuTarget(target ?? null, nameTarget, readout)) : items,
		[items, target, nameTarget, readout],
	)

	const includeLegend = options?.downloadLegend ?? true

	const onFullscreenChange = options?.onFullscreenChange

	// The actions below only test whether a fullscreen copy exists; keying them on the
	// element's identity would bust them on any re-render that mints a fresh one.
	const hasFullscreen = Boolean(fullscreen)

	// The dialog's only writer: the Fullscreen item is reachable only while it is shut,
	// and the dialog's own dismissal (which the Close button routes through) only while
	// it is open, so every call is a real transition and the caller's callback rides along
	// unguarded.
	const handleFullscreenChange = useCallback(
		(next: boolean) => {
			setOpen(next)

			onFullscreenChange?.(next)
		},
		[onFullscreenChange],
	)

	// A stable event, not the caller's callback. `exportImage` feeds the `defaults`
	// memo, and an inline `contextMenu={{ onExport }}` gives a new callback on each
	// render of the caller. The memo would then build its items and five icons again
	// each time.
	const reportExport = useStableEvent((outcome: ChartExportOutcome) => options?.onExport?.(outcome))

	const exportImage = useCallback(
		async (type: ChartImageType, extension: string): Promise<void> => {
			const root = rootRef.current

			if (!root) return

			try {
				const blob = await rasterizeImage(root, { type, includeLegend })

				// A null blob is a failure too: the canvas rasterized and then yielded
				// nothing, so no file is downloaded and the menu looks like it worked.
				if (!blob) {
					reportExport({
						ok: false,
						type,
						error: new Error('The chart produced no image.'),
					})

					return
				}

				const fileName = chartFileName(title, extension)

				downloadBlob(blob, fileName)

				reportExport({ ok: true, type, fileName })
			} catch (error) {
				// A failed rasterize (image decode) has no retry affordance to drive,
				// so the menu shows nothing. The caller hears about it instead.
				reportExport({ ok: false, type, error })
			}
		},
		[rootRef, includeLegend, title, reportExport],
	)

	// Memoized for the same reason `customItems` is. Without the memo, each host
	// render builds these items and their six icon elements again and discards
	// them. A steady array also spares `ContextMenu` the pass that its own
	// `entries` memo keys on this array, though that pass is the cheap half: it
	// reorders the references that exist. The keys and their order come from
	// `chartMenuDefaultKeys`, which `ChartHeaderActions` reads too.
	const defaults = useMemo<ContextMenuItem[]>(() => {
		const byKey: Record<ChartMenuDefaultKey, ContextMenuItem> = {
			fullscreen: {
				key: 'fullscreen',
				label: intl.formatMessage(chartMessages.fullscreen),
				icon: <Glyph icon={Maximize2} />,
				onAction: () => handleFullscreenChange(true),
			},
			'view-data': {
				key: 'view-data',
				label: intl.formatMessage(chartMessages.viewData),
				icon: <Glyph icon={Table2} />,
				onAction: () => setDataOpen(true),
			},
			'copy-data': {
				key: 'copy-data',
				label: intl.formatMessage(chartMessages.copyData),
				icon: <Glyph icon={Clipboard} />,
				onAction: () => copyText(exportCsv(readout)),
			},
			'download-png': {
				key: 'download-png',
				label: intl.formatMessage(chartMessages.downloadPng),
				icon: <Glyph icon={ImageIcon} />,
				onAction: () => void exportImage('image/png', 'png'),
			},
			'download-jpg': {
				key: 'download-jpg',
				label: intl.formatMessage(chartMessages.downloadJpg),
				icon: <Glyph icon={ImageIcon} />,
				onAction: () => void exportImage('image/jpeg', 'jpg'),
			},
			'download-csv': {
				key: 'download-csv',
				label: intl.formatMessage(chartMessages.downloadCsv),
				icon: <Glyph icon={Download} />,
				onAction: () => downloadCsv(chartFileName(title, 'csv'), exportCsv(readout)),
			},
		}

		return chartMenuDefaultKeys(hasFullscreen, readout !== null).map((key) => byKey[key])
	}, [hasFullscreen, readout, title, handleFullscreenChange, exportImage, intl])

	// Held as an element, not gated on `open`. A closed Dialog still runs the heaviest
	// hook chain here on each host render: its own controllable, min-width, and
	// arrival hooks, and the floating, dismiss, and scroll-lock hooks of Overlay.
	// Each input below holds across those renders, so the memo keeps the whole
	// subtree out of them. A gate on `open` would discard the exit animation that
	// Overlay exists to run.
	const dialog = useMemo(
		() =>
			fullscreen ? (
				<Dialog open={open} onOpenChange={handleFullscreenChange}>
					<DialogPanel
						initialFocus={closeRef}
						aria-label={title ?? intl.formatMessage(chartMessages.chart)}
						// Auto-height: the panel hugs the chart, which fills the panel width at
						// its 16/9 ratio. Capping the width by the viewport height keeps that
						// ratio from ever running taller than the screen, so on desktop the
						// panel centers and on mobile the sheet sizes to the chart's own height.
						className="sm:max-w-[calc((100dvh-9rem)*16/9)]"
					>
						<div data-slot="chart-fullscreen">
							{open && isValidElement(fullscreen) && (
								<ChartFullscreenContext value={true}>
									{cloneElement(fullscreen as ReactElement<Record<string, unknown>>, {
										width: undefined,
										height: undefined,
										// The copy owns its own switchboard state: its legend starts
										// from the default hidden set and is destroyed on close, so a report
										// from it describes a set the chart underneath never had. A
										// consumer persisting one would come back to a chart that
										// disagrees with what it stored. Action callbacks stay: a
										// click on a mark in here means what it always meant.
										...shedReports(fullscreen.props as Record<string, unknown>),
										// The dialog is auto-height and sized for the default 16/9
										// ratio, so a consumer's fill mode (`aspectRatio={false}`,
										// which fills its parent's height) has nothing to fill and
										// collapses the plot to nothing. Drop fill back to the
										// default ratio for the fullscreen view; an explicit ratio
										// is left as the consumer set it.
										...((fullscreen.props as { aspectRatio?: unknown }).aspectRatio === false
											? { aspectRatio: undefined }
											: {}),
										className: FULLSCREEN_CHART_CLASS,
									})}
								</ChartFullscreenContext>
							)}
						</div>

						<DialogFooter>
							{/* Dismisses through the panel's own `close()`, the Dialog's `onOpenChange`,
						    so the button shares the route Escape and an outside press take. */}
							<DialogClose>
								<Button type="button" ref={closeRef}>
									{intl.formatMessage(intlMessages.close)}
								</Button>
							</DialogClose>
						</DialogFooter>
					</DialogPanel>
				</Dialog>
			) : null,
		[fullscreen, open, handleFullscreenChange, title, intl],
	)

	// The same entries the right-click menu shows, for the menu button that a
	// touch screen can show beside the hold. A press of the button lands on no
	// mark, so a function-form `items` gets `index: null` there, not the mark of
	// an earlier right-click.
	const insert = options?.insert

	const button = options?.button ?? false

	const capped = options?.capped

	const entries = useMemo(
		() => chartMenuEntries({ items, insert }, defaults),
		[items, insert, defaults],
	)

	// The menu, its button, and the data dialog take this one name.
	const name = title ?? label

	const menu = useMemo(() => ({ entries, button, capped, name }), [entries, button, capped, name])

	// The header row of a box around the chart, such as a dashboard tile, draws
	// the buttons of the menu and acts on this state, or the box shows no
	// buttons. The fullscreen copy shows no menu, so it gives nothing and leaves
	// the state of the chart.
	const hosted = useHeaderActions(shown ? menu : null)

	// A chart in a box that does not take its buttons keeps them, View data too.
	const inBox = use(HeaderActionsContext) !== null

	const chartMenu = useMemo(() => ({ ...menu, hosted, inBox }), [menu, hosted, inBox])

	if (!shown) return <>{children}</>

	return (
		<>
			<ContextMenu
				defaults={defaults}
				items={customItems}
				insert={insert}
				capped={capped}
				aria-label={chartMenuName(intl, name)}
			>
				<PlotMenuContext value={chartMenu}>{children}</PlotMenuContext>
			</ContextMenu>

			{dialog}

			{readout && (
				<ChartDataDialog
					open={dataOpen}
					onOpenChange={setDataOpen}
					readout={readout}
					title={name}
				/>
			)}
		</>
	)
}
