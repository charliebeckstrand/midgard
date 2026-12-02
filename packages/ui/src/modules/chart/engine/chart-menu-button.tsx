'use client'

import { ChartMenuPopover } from './chart-header-actions'
import { chartHeaderRow } from './chart-menu-entries'
import { useChartMenu } from './context'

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
 * of the box draws the button with `ChartHeaderActions`, and this button
 * renders nothing. Otherwise it sits at the end of the chart header, where it
 * covers no mark.
 *
 * A chart that draws no inline header puts the button in the top end corner of
 * the chart instead: the heatmap, the choropleth, a chart with `heading` off, a
 * chart with no title or subtitle, and a spark chart, whose header is a veil
 * that shows no button. There it can cover a mark, but it reserves no height.
 *
 * @internal
 */
export function ChartMenuButton({ place }: ChartMenuButtonProps) {
	const chartMenu = useChartMenu()

	if (!chartMenu || chartMenu.hosted) return null

	if (!chartHeaderRow(chartMenu.entries, chartMenu.button).menu) return null

	return <ChartMenuPopover place={place} menu={chartMenu} />
}
