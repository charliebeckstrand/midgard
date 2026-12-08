'use client'

import { EllipsisVertical, Table2 } from 'lucide-react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { ContextMenuList } from '../../../components/context-menu'
import { IconButton } from '../../../components/icon-button'
import { Menu, MenuContent, MenuTrigger } from '../../../components/menu'
import { cn } from '../../../core/cn'
import { dataAttr } from '../../../core/data-attr'
import type { PlotMenu } from '../../../plot/context'
import { useHeaderActionsValue } from '../../../primitives/header/use-header-actions'
import { useIntl } from '../../../primitives/intl/context'
import { noop } from '../../../utilities/noop'
import type { ChartContextMenuOptions } from './chart-context-menu'
import { chartHeaderRow, chartMenuDefaultKeys, chartMenuEntries } from './chart-menu-entries'
import { chartMenuName, chartMessages } from './chart-messages'
import { resolveChartContextMenu } from './use-chart-menu-shown'

/** Props for {@link ChartViewDataButton}. @internal */
type ChartViewDataButtonProps = {
	/** The name of the chart, which names the button: its title, else its accessible name. */
	name?: string
	disabled?: boolean
	onClick?: () => void
}

/**
 * The View data button of a chart. {@link ChartHeaderActions} draws it in the
 * header row of a box, and a chart in a box draws it when the box does not.
 *
 * @internal
 */
export function ChartViewDataButton({ name, ...props }: ChartViewDataButtonProps) {
	const intl = useIntl()

	return (
		<IconButton
			{...props}
			data-slot="chart-view-data"
			aria-label={
				name
					? intl.formatMessage(chartMessages.viewDataFor, { title: name })
					: intl.formatMessage(chartMessages.viewData)
			}
			icon={Table2}
		/>
	)
}

/** Props for {@link ChartMenuButtonBox}. @internal */
type ChartMenuButtonBoxProps = {
	/** Where the box sits. See `ChartMenuButton`. */
	place: 'host' | 'header' | 'corner'
	/** The button, or the menu around it. */
	children: ReactNode
}

/**
 * The box of the touch menu button of a chart. It shows only where the primary
 * pointer is coarse.
 *
 * @internal
 */
export function ChartMenuButtonBox({ place, children }: ChartMenuButtonBoxProps) {
	return (
		<div
			data-slot="chart-menu-button"
			// In the chart header the box keeps the height of one header line, and the
			// button overflows it. The tier reserve of the header then stays correct.
			className={cn(
				'hidden shrink-0 items-center pointer-coarse:flex',
				place === 'header' && 'h-6',
				place === 'corner' && 'absolute end-0 top-0 z-10',
			)}
		>
			{children}
		</div>
	)
}

/** Props for {@link ChartMenuTriggerButton}. @internal */
type ChartMenuTriggerButtonProps = Omit<
	ComponentProps<'button'>,
	'type' | 'aria-label' | 'children' | 'color' | 'prefix'
> & {
	/** The name of the chart, which names the button: its title, else its accessible name. */
	name?: string
}

/**
 * The button that opens the chart menu on a touch screen.
 *
 * @internal
 */
export function ChartMenuTriggerButton({ name, ...props }: ChartMenuTriggerButtonProps) {
	const intl = useIntl()

	return <IconButton {...props} aria-label={chartMenuName(intl, name)} icon={EllipsisVertical} />
}

/** Props for {@link ChartMenuPopover}. @internal */
type ChartMenuPopoverProps = {
	/** Where the button sits. See `ChartMenuButton`. */
	place: 'host' | 'header' | 'corner'
	/** The menu that the button opens. */
	menu: PlotMenu
}

/**
 * The touch menu button of a chart and the menu that it opens. The chart and
 * {@link ChartHeaderActions} draw it with this one markup.
 *
 * @internal
 */
export function ChartMenuPopover({ place, menu }: ChartMenuPopoverProps) {
	return (
		<ChartMenuButtonBox place={place}>
			<Menu placement="bottom-end" capped={menu.capped}>
				<MenuTrigger>
					<ChartMenuTriggerButton name={menu.name} />
				</MenuTrigger>

				<MenuContent>
					<ContextMenuList entries={menu.entries} />
				</MenuContent>
			</Menu>
		</ChartMenuButtonBox>
	)
}

/** The props of a chart that decide its buttons in the header row. @internal */
type ChartHeaderProps = {
	title?: string
	'aria-label'?: string
	contextMenu?: boolean | ChartContextMenuOptions
	/** The rows of each chart but the seat chart. */
	data?: readonly unknown[]
	/** The series of each chart but the seat chart. */
	series?: readonly unknown[]
	/** The groups of the seat chart. */
	groups?: readonly unknown[]
}

/**
 * Whether the chart has a readout in its first render, from its props alone.
 * The legend hides no series before the mount, so the readout of each chart
 * depends only on its data:
 *
 * - The seat chart has a readout when it has a group.
 * - Each other chart has a readout when it has a row and a series.
 *
 * The scatter chart and the bubble chart are the one exception. They also need
 * a row where the x and the y are numbers. A chart that has rows but no such
 * row thus draws the View data button until the mount. An element with none of
 * these props, such as a wrapper of a chart, gets the button until the mount.
 */
function chartHasReadout({ data, series, groups }: ChartHeaderProps): boolean {
	if (groups !== undefined) return groups.length > 0

	if (data === undefined || series === undefined) return true

	return data.length > 0 && series.length > 0
}

/** Props for {@link ChartHeaderActions}. The `<span>` that holds the buttons takes the rest. */
export type ChartHeaderActionsProps = Omit<ComponentProps<'span'>, 'children'> & {
	/**
	 * The chart element that the box renders. Give the same element, so the
	 * buttons come from the props of the chart before it mounts: its `title`,
	 * its `contextMenu`, and whether it has data.
	 */
	chart: ReactElement<ChartHeaderProps>
}

/**
 * The buttons that a chart puts in the header row of a box: View data, and the
 * touch menu button when the chart turns it on. Put it in the header row of a
 * `slotted` {@link HeaderActions}, and render the same chart in the box.
 *
 * @remarks
 * The header row renders before the chart, so it cannot learn the buttons from
 * the chart. This component draws them from the props of the chart element,
 * with the rules of the chart menu, so the server render has them. After the
 * mount, the chart gives the header row the state of its menu, and the same
 * buttons act on it. Until then they are `inert`. Nothing swaps, so the row
 * does not change at hydration.
 * The chart in a `slotted` box draws no copy of the buttons.
 *
 * The buttons come from the same rules as the menu of the chart: its default
 * items, its custom `items`, `defaultItems`, and `button`. A chart with no data
 * has no View data button. A scatter chart or a bubble chart with rows but no
 * row where the x and the y are numbers is the one exception: the button shows
 * until the mount, and then goes, because the chart has no readout.
 *
 * @example
 * ```tsx
 * const chart = <SeatChart contextMenu={{ button: true }} … />
 *
 * <HeaderActions slotted>
 *   <header>
 *     {title}
 *     <ChartHeaderActions chart={chart} />
 *   </header>
 *
 *   {chart}
 * </HeaderActions>
 * ```
 */
export function ChartHeaderActions({ chart, className, ...props }: ChartHeaderActionsProps) {
	const given = useHeaderActionsValue<PlotMenu>()

	const menu = given ?? chartMenuFromProps(chart.props)

	if (!menu) return null

	const { viewData, menu: button, ownFullscreen } = chartHeaderRow(menu.entries, menu.button)

	if (!viewData && !button) return null

	return (
		<span
			{...props}
			// Until the chart gives its menu, the buttons have nothing to act on. A
			// tile can hold its content back past the mount, so they stay inert.
			inert={given === null}
			data-slot="chart-header-actions"
			data-own-fullscreen={dataAttr(ownFullscreen)}
			className={cn('contents', className)}
		>
			{viewData && (
				<ChartViewDataButton
					name={menu.name}
					disabled={viewData.disabled}
					onClick={viewData.onAction}
				/>
			)}

			{button && <ChartMenuPopover place="host" menu={menu} />}
		</span>
	)
}

/**
 * The menu of a chart from the props of its element, before the chart mounts.
 * The default items are stand-ins: the chart gives the menu a fullscreen copy,
 * and it has the View data item only with a readout. The custom items and
 * `button` then decide the row as they do for the chart.
 */
function chartMenuFromProps(props: ChartHeaderProps): PlotMenu | null {
	const contextMenu = resolveChartContextMenu(props.contextMenu)

	if (!contextMenu) return null

	const defaults = chartMenuDefaultKeys(true, chartHasReadout(props)).map((key) => ({
		key,
		label: key,
		onAction: noop,
	}))

	return {
		entries: chartMenuEntries(contextMenu, defaults),
		button: contextMenu.button ?? false,
		capped: contextMenu.capped,
		// The one name of the menu, its button, and the data dialog (`ChartContextMenu`).
		name: props.title ?? props['aria-label'],
	}
}
