import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { LineChart } from '../../../modules/chart/line-chart'
import type { DashboardLayoutItem, DashboardTileProps } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { measureContentBox } from '../../../utilities/measure-box'
import { getSlot, renderUI, screen } from '../../helpers'

/**
 * A chart in a tile keeps its ratio. Its height follows the width of the tile,
 * and the content box of the tile caps it. In the expand dialog, a chart takes
 * the height of its ratio up to the cap of the box, and a widget that fills its
 * box gets the room that the panel leaves. The sizes come from flex, CSS
 * `aspect-ratio`, and the grid of the board, which jsdom can't measure, so this
 * rides the real browser. In the re-pack of a narrow board, the chart claims the
 * height of its ratio, so the tile does not cap it. A held tile keeps the size of
 * its cell.
 */
beforeAll(() => page.viewport(1100, 900))

// A rounded length drifts from the exact length by less than this.
const PIXEL = 1.5

const DATA = [3, 8, 5, 9, 4, 7].map((value, index) => ({ week: `W${index + 1}`, value }))

const CHART = (
	<LineChart
		aria-label="Signups"
		data={DATA}
		series={[{ xKey: 'week', yKey: 'value', yName: 'Value' }]}
		contextMenu={false}
	/>
)

/**
 * A board `width` px wide with one free-form tile. At the default 960 px, a
 * column is 40 px. A tile under its `minWidth` re-packs the board.
 */
function Board({
	layout,
	width = 960,
	minWidth = 0,
	mount,
	children = CHART,
}: {
	layout: DashboardLayoutItem[]
	width?: number
	minWidth?: number
	mount?: DashboardTileProps['mount']
	children?: ReactNode
}) {
	return (
		<div style={{ width }}>
			<Dashboard aria-label="Board" layout={{ value: layout }}>
				<DashboardTile id="trend" title="Trend" expandable minWidth={minWidth} mount={mount}>
					{children}
				</DashboardTile>
			</Dashboard>
		</div>
	)
}

/** The content box of the tile, and the chart in it. */
function parts() {
	const tile = screen.getByRole('group', { name: 'Trend' })

	const content = getSlot(tile, 'dashboard-tile-content')

	return { content, chart: getSlot(content, 'chart') }
}

/** The height of the chart, once its drawing has a size. */
async function chartHeight(): Promise<number> {
	await expect
		.poll(() => parts().chart.querySelector('svg')?.getBoundingClientRect().height ?? 0)
		.toBeGreaterThan(0)

	return parts().chart.getBoundingClientRect().height
}

describe('chart ratio in a dashboard tile (real browser)', () => {
	it('gets shorter as the tile narrows, at the same row span', async () => {
		// A tall free-form tile: its content box is taller than the 16:9 of the chart.
		const { rerender } = renderUI(<Board layout={[{ id: 'trend', x: 0, y: 0, w: 12, h: 48 }]} />)

		const wide = await chartHeight()

		expect(wide).toBeNear(parts().content.clientWidth * (9 / 16), PIXEL)

		rerender(<Board layout={[{ id: 'trend', x: 0, y: 0, w: 8, h: 48 }]} />)

		await expect.poll(() => parts().chart.getBoundingClientRect().height).toBeLessThan(wide - 40)

		expect(parts().chart.getBoundingClientRect().height).toBeNear(
			parts().content.clientWidth * (9 / 16),
			PIXEL,
		)
	})

	it('caps at a content box shorter than its ratio, with no scroll', async () => {
		renderUI(<Board layout={[{ id: 'trend', x: 0, y: 0, w: 12, h: 16 }]} />)

		await chartHeight()

		const { content, chart } = parts()

		expect(chart.getBoundingClientRect().height).toBeLessThanOrEqual(content.clientHeight + PIXEL)

		expect(content.scrollHeight).toBeLessThanOrEqual(content.clientHeight + PIXEL)
	})

	it('takes the height of its ratio in the re-pack of a narrow board', async () => {
		// The row span of the tile is shorter than its ratio. At 360 px the tile is
		// 120 px wide, under its minimum width, so the board re-packs.
		renderUI(
			<Board layout={[{ id: 'trend', x: 0, y: 0, w: 8, h: 16 }]} width={360} minWidth={240} />,
		)

		await expect
			.poll(async () => (await chartHeight()) - parts().content.clientWidth * (9 / 16))
			.toBeNear(0, PIXEL)

		expect(parts().chart).toHaveAttribute('data-content-height')
	})

	it('keeps the cap of a held tile in the re-pack of a narrow board', async () => {
		renderUI(
			<Board
				layout={[{ id: 'trend', x: 0, y: 0, w: 8, h: 16 }]}
				width={360}
				minWidth={240}
				mount="lazy"
			/>,
		)

		await chartHeight()

		const { content, chart } = parts()

		expect(chart.getBoundingClientRect().height).toBeLessThan(content.clientWidth * (9 / 16) - 10)

		expect(chart.getBoundingClientRect().height).toBeLessThanOrEqual(content.clientHeight + PIXEL)

		// The chart stamps the claim in each box. The tile decides if it applies.
		expect(chart).toHaveAttribute('data-content-height')
	})

	it('gives a widget that fills its box the room that the expand dialog leaves', async () => {
		renderUI(
			<Board layout={[{ id: 'trend', x: 0, y: 0, w: 12, h: 24 }]}>
				<div className="size-full" />
			</Board>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Expand Trend' }))

		const dialog = await screen.findByRole('dialog', { name: 'Trend' })

		const box = getSlot(dialog, 'dashboard-tile-expanded')

		// The panel floats 1rem in from each edge of the 900 px viewport.
		await expect
			.poll(() => getSlot(dialog, 'dialog').getBoundingClientRect().height)
			.toBeNear(900 - 32, PIXEL)

		const body = box.parentElement as HTMLElement

		// The body pads its content by the room of a focus ring.
		expect(box.clientHeight).toBeNear(measureContentBox(body).height, PIXEL)

		expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight + PIXEL)
	})

	it('gives a chart in the expand dialog the height of its ratio', async () => {
		// A tall tile: the shape of its content box is far from the 16:9 of the chart.
		renderUI(<Board layout={[{ id: 'trend', x: 0, y: 0, w: 12, h: 48 }]} />)

		await chartHeight()

		await userEvent.click(screen.getByRole('button', { name: 'Expand Trend' }))

		const dialog = await screen.findByRole('dialog', { name: 'Trend' })

		const box = getSlot(dialog, 'dashboard-tile-expanded')

		await expect.poll(() => box.clientHeight).toBeGreaterThan(0)

		expect(box.clientHeight).toBeNear(box.clientWidth * (9 / 16), PIXEL)

		expect(getSlot(box, 'chart').getBoundingClientRect().height).toBeNear(box.clientHeight, PIXEL)
	})

	it('caps a chart in the expand dialog at the cap of the box, with no scroll', async () => {
		// A square chart in the dialog is taller than the cap: 70% of the 900 px viewport.
		renderUI(
			<Board layout={[{ id: 'trend', x: 0, y: 0, w: 12, h: 48 }]}>
				<LineChart
					aria-label="Signups"
					aspectRatio="1/1"
					data={DATA}
					series={[{ xKey: 'week', yKey: 'value', yName: 'Value' }]}
					contextMenu={false}
				/>
			</Board>,
		)

		await chartHeight()

		await userEvent.click(screen.getByRole('button', { name: 'Expand Trend' }))

		const dialog = await screen.findByRole('dialog', { name: 'Trend' })

		const box = getSlot(dialog, 'dashboard-tile-expanded')

		await expect.poll(() => box.clientHeight).toBeNear(900 * 0.7, PIXEL)

		const content = getSlot(box, 'dashboard-tile-content')

		expect(content.scrollHeight).toBeLessThanOrEqual(content.clientHeight + PIXEL)
	})
})
