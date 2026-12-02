import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { PieChart } from '../../../modules/chart/pie-chart'
import { allBySlot, getSlot, present, renderUI, waitFor } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

// Each gap rounds on its own, so the two gaps of a centered block can differ by this much.
const GAP_SLACK = 2

/**
 * The side rail reserves a share of the chart's container (`min(16rem, 40cqw)`)
 * so its content never scales the plot, centers the left-aligned entry block
 * within that rail, and clips an over-long label to one line: arming a reveal
 * tooltip through the shared {@link useTruncation} overflow detector the grid's
 * cells use. Every claim here is a computed-layout one (reserved width, centered
 * block, sub-pixel clip) that jsdom, with no layout engine, can't measure, so it
 * rides the real browser.
 */
describe('chart legend panel (real browser)', () => {
	// The rail and its centering are `@sm`-gated on the chart's own width (384px);
	// the 640px chart below clears it, so the side-by-side layout (not the stack)
	// is what these assertions measure.
	beforeAll(() => page.viewport(960, 640))

	it('reserves a fixed-width column and centers the left-aligned block', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Traffic by source"
				data={[{ month: 'Jan', a: 50, b: 30, c: 20 }]}
				series={[
					{ xKey: 'month', yKey: 'a', yName: 'A' },
					{ xKey: 'month', yKey: 'b', yName: 'B' },
					{ xKey: 'month', yKey: 'c', yName: 'C' },
				]}
				width={640}
				height={320}
				legend="right"
			/>,
		)

		const panel = getSlot(container, 'chart-legend')
		const block = getSlot(container, 'chart-legend-items')

		// The rail is `min(16rem, 40cqw)`: 40cqw of this 640px chart is 256px, which
		// meets the 16rem cap, so it reads ~256 here (not a half-width ~320 panel).
		await waitFor(() => expect(panel.getBoundingClientRect().width).toBeGreaterThan(250))

		const panelRect = panel.getBoundingClientRect()

		expect(panelRect.width).toBeLessThan(264)

		const blockRect = block.getBoundingClientRect()

		// Short labels leave the block narrower than the reserved column, and the
		// column centers it: equal gaps on either side rather than pinned to the plot.
		expect(blockRect.width).toBeLessThan(panelRect.width)

		const leftGap = blockRect.left - panelRect.left
		const rightGap = panelRect.right - blockRect.right

		expect(leftGap).toBeGreaterThan(1)

		expect(leftGap).toBeNear(rightGap, GAP_SLACK)

		// The entries still share one left edge (the block's) so their swatches line
		// up rather than each row centering on its own.
		for (const item of allBySlot(container, 'chart-legend-item') as HTMLElement[]) {
			expect(item.getBoundingClientRect().left).toBeNear(blockRect.left, PIXEL)
		}
	})

	it('clips an over-long label and arms its reveal tooltip while a short one stays bare', async () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Traffic by source"
				data={[
					{ source: 'A carrier name far too long to fit the reserved legend column', visits: 60 },
					{ source: 'XPO', visits: 40 },
				]}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				width={640}
				height={320}
				legend="right"
			/>,
		)

		// The whole entry (button) is the tooltip trigger: the label span it wraps
		// carries the clip, and the trigger gains `cursor-help` once truncated.
		const entries = allBySlot(container, 'chart-legend-item') as HTMLElement[]
		const clip = (entry: HTMLElement) => present(entry.querySelector('.truncate'), '.truncate')

		await waitFor(() => {
			const long = clip(entries[0] as HTMLElement)

			expect(long.scrollWidth).toBeGreaterThan(long.clientWidth)
		})

		const long = entries[0] as HTMLElement
		const short = entries[1] as HTMLElement

		// The detector measures lazily (an entry the pointer never visits pays no
		// layout read) so contact is what arms it. Nothing observes `truncated`
		// before then, which is why hovering is a precondition here rather than
		// part of the claim.
		await userEvent.hover(long)

		// The clipped entry arms the tooltip (cursor-help rides `enabled`, gated by
		// the shared truncation detector)...
		await waitFor(() => expect(long.className).toContain('cursor-help'))

		// ...while the entry that fits neither clips nor arms, on the same contact.
		expect(clip(short).scrollWidth).toBeLessThanOrEqual(clip(short).clientWidth)

		await userEvent.hover(short)

		expect(short.className).not.toContain('cursor-help')
	})
})

/**
 * The wrap row under the plot bounds each entry to the row, as the side rail
 * does. A long series name clips to one line inside the chart and arms its
 * reveal tooltip, rather than an entry wider than the chart.
 */
describe('chart legend wrap row (real browser)', () => {
	beforeAll(() => page.viewport(960, 640))

	const longName = 'A series name far too long to fit the row of a narrow chart'

	it('keeps a long entry inside a narrow chart and clips its label', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Signups"
				data={[
					{ q: 'Q1', value: 10 },
					{ q: 'Q2', value: 30 },
				]}
				series={[{ xKey: 'q', yKey: 'value', yName: longName }]}
				width={300}
				legend="bottom"
			/>,
		)

		const chart = getSlot(container, 'chart')

		const entry = await waitFor(() =>
			present(allBySlot(container, 'chart-legend-item')[0], 'the legend entry'),
		)

		const label = present(entry.querySelector<HTMLElement>('.truncate'), '.truncate')

		const bounds = chart.getBoundingClientRect()

		// The entry, and the ghost that measures it, stay inside the chart.
		for (const box of [entry, ...allBySlot(container, 'chart-legend-ghost')]) {
			expect(box.getBoundingClientRect().left).toBeGreaterThanOrEqual(bounds.left - 0.5)

			expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right + 0.5)
		}

		expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)

		await userEvent.hover(entry)

		await waitFor(() => expect(entry.className).toContain('cursor-help'))
	})

	it('gives a name the width of a side panel stacked under the plot', async () => {
		// Under `@sm` the panel of a bar chart stacks under the plot and takes the
		// width of the chart. The cap of a name beside a pie does not reach it.
		const name = 'Enterprise subscription revenue'

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue"
				data={[
					{ q: 'Q1', value: 10 },
					{ q: 'Q2', value: 30 },
				]}
				series={[{ xKey: 'q', yKey: 'value', yName: name }]}
				width={360}
				legend="right"
			/>,
		)

		const entry = await waitFor(() =>
			present(allBySlot(container, 'chart-legend-item')[0], 'the legend entry'),
		)

		const label = present(entry.querySelector<HTMLElement>('.truncate'), '.truncate')

		expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
	})
})
