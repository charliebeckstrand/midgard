'use client'

import { cn } from '../../../core/cn'
import { dataAttr } from '../../../core/data-attr'
import { usePlotMenu } from '../../../plot/context'
import { ChartMenuPopover, ChartViewDataButton } from './chart-header-actions'
import { chartHeaderRow } from './chart-menu-entries'

/** Props for {@link ChartMenuButton}. @internal */
export type ChartMenuButtonProps = {
	/**
	 * Where the button renders. `'header'` puts it at the end of the chart
	 * header. `'corner'` puts it in the top end corner of the nearest positioned
	 * ancestor, for a chart that draws no inline header.
	 */
	place: 'header' | 'corner'
}

/**
 * A button that opens the chart menu, for a touch screen. The menu opens on a
 * right-click, and on a touch screen on a hold. The button is a second way to
 * the menu there, which a reader can see. It shows only where the primary
 * pointer is coarse, and only when the chart turns it on with
 * `contextMenu.button`. It holds the same entries as the right-click menu.
 *
 * Inside a `slotted` `HeaderActions`, such as a dashboard tile, the header row
 * of the box draws the button with `ChartHeaderActions`. A tile in edit mode
 * shows no button. In both cases, this button renders nothing. Otherwise it
 * sits at the end of the chart header, where it covers no mark.
 *
 * Inside a `HeaderActions` that is not `slotted`, such as a dashboard tile at
 * rest with no `widgetActions`, a View data button comes before the menu
 * button. This occurs on each pointer, when the menu has the View data entry.
 * It shows also when the menu button is off. When the menu button shows and
 * the menu has the Fullscreen entry, the row carries `data-own-fullscreen`, as
 * in the header row of a box.
 *
 * A chart that draws no inline header puts the buttons in the top end corner of
 * the chart instead: the heatmap, the choropleth, a chart with `heading` off, a
 * chart with no title or subtitle, and a spark chart, whose header is a veil
 * that shows no button. There they can cover a mark, but they reserve no height.
 *
 * @internal
 */
export function ChartMenuButton({ place }: ChartMenuButtonProps) {
	const chartMenu = usePlotMenu()

	if (!chartMenu || chartMenu.hosted) return null

	const {
		viewData,
		menu: button,
		ownFullscreen,
	} = chartHeaderRow(chartMenu.entries, chartMenu.button)

	const popover = button ? <ChartMenuPopover place={place} menu={chartMenu} /> : null

	// Outside a box, the chart draws only the touch menu button, and its menu gives the data.
	if (!chartMenu.inBox || !viewData) return popover

	return (
		<div
			data-slot="chart-actions"
			data-own-fullscreen={dataAttr(ownFullscreen)}
			className={cn(
				'flex shrink-0 items-center',
				// In the chart header the row keeps the height of one header line, and
				// the buttons overflow it. The tier reserve of the header then stays correct.
				place === 'header' && 'h-6',
				place === 'corner' && 'absolute end-0 top-0 z-10',
			)}
		>
			<ChartViewDataButton
				name={chartMenu.name}
				disabled={viewData.disabled}
				onClick={viewData.onAction}
			/>

			{button && <ChartMenuPopover place="host" menu={chartMenu} />}
		</div>
	)
}
