import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { GUTTER_MAX } from '../../../modules/chart/engine/chart-constants'
import { getSlot, renderUI, waitFor } from '../../helpers'
import { measureBox } from '../../helpers/geometry/box'
import { installDocsFont } from '../helpers/docs-font'

/**
 * A horizontal bar chart's category label stays inside the frame. The left
 * gutter holds the rendered width of each label, and a label wider than the
 * room is cut with an ellipsis. The docs font is Google Sans Flex. In it,
 * "Organic search" and "Email newsletters" are wider than the 96 px gutter cap,
 * and the old per-glyph estimate clipped them at the frame edge.
 *
 * Rides the real browser because the claim is a computed one: jsdom has no
 * text layout.
 */
const DATA = [
	{ source: 'Organic search', visits: 4200 },
	{ source: 'Direct', visits: 2600 },
	{ source: 'Referral', visits: 1400 },
	{ source: 'Email newsletters', visits: 500 },
]

/** The box of the drawing, and each category label as it draws with its left edge and its anchor. */
const bandLabels = vi.defineHelper(async (width: number) => {
	const { container } = renderUI(
		<div style={{ width, fontFamily: '"Google Sans Flex"' }}>
			<BarChart
				aria-label="Visits by source"
				data={DATA}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				orientation="horizontal"
				animate={false}
			/>
		</div>,
	)

	const texts = await waitFor(() => {
		const found = [...getSlot(container, 'chart-axis-y').querySelectorAll('text')]

		expect(found).toHaveLength(DATA.length)

		return found
	})

	const svg = getSlot(container, 'chart-plot').querySelector('svg')

	if (!svg) throw new Error('expected the plot drawing')

	return {
		frame: measureBox(svg),
		labels: texts.map((text) => ({
			text: text.textContent,
			left: measureBox(text).left,
			// The label ends GUTTER_GAP before the plot, so its anchor bounds the gutter.
			anchor: Number(text.getAttribute('x')),
		})),
	}
})

describe('horizontal band labels (real browser)', () => {
	beforeAll(() => page.viewport(960, 700))

	installDocsFont()

	for (const width of [480, 640, 960]) {
		it(`keeps every category label inside a ${width}px frame`, async () => {
			const { frame, labels } = await bandLabels(width)

			// The check reads the left edge only.
			for (const label of labels) expect(frame).toContainBox({ ...frame, left: label.left })

			// Only the labels past the room are cut.
			expect(labels.map((label) => label.text)).toEqual([
				expect.stringMatching(/^Organic.*…$/),
				'Direct',
				'Referral',
				expect.stringMatching(/^Email.*…$/),
			])

			for (const label of labels) expect(label.anchor).toBeLessThan(GUTTER_MAX)
		})
	}

	// A short frame labels one axis. The value axis keeps its labels by default,
	// as its ticks thin and names only cut, and a caller that wants the names
	// gives them the priority.
	it.for([
		{ priority: undefined, names: false },
		{ priority: 'x' as const, names: true },
	])('labels one axis in a short frame at a priority of $priority', async ({ priority, names }) => {
		const { container } = renderUI(
			<div style={{ width: 640, fontFamily: '"Google Sans Flex"' }}>
				<BarChart
					aria-label="Visits by source"
					data={DATA}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					orientation="horizontal"
					height={112}
					axes={{ priority }}
					animate={false}
				/>
			</div>,
		)

		await waitFor(() => {
			const svg = getSlot(container, 'chart-plot').querySelector('svg')

			expect(svg?.getBoundingClientRect().height).toBeGreaterThan(0)
		})

		const shown = (slot: string) =>
			(container.querySelector(`[data-slot="${slot}"]`)?.querySelectorAll('text').length ?? 0) > 0

		expect(shown('chart-axis-y')).toBe(names)

		expect(shown('chart-axis-x')).toBe(!names)
	})
})
