import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { PieChart } from '../../../modules/chart/pie-chart'
import { allBySlot, present, renderUI, screen } from '../../helpers'
import { tooltipAfterHover } from '../helpers/tooltip'

/**
 * Legend truncation tooltip against the real floating engine and real layout.
 * The jsdom suite can't see overflow and mocks `@floating-ui/react`, so the
 * hover tooltip only surfaces here. The side panel reserves a fixed column, so
 * an over-long slice label clips and must reveal its full text on hover.
 */
describe('chart legend truncation tooltip (real browser)', () => {
	// The suite arrives at the size vitest.browser.config.ts declares, and a
	// size set inside an `it` reaches this file's later cases and nothing else.
	// Declare it once, so the file owns its own width.
	beforeAll(() => page.viewport(960, 640))

	const longLabel = 'A carrier name far too long to fit the reserved legend column'

	it('reveals the full label on hover when a panel entry is clipped', async () => {
		const { container } = renderPie()

		// The clipped entry (a whole switch): hovering it, overlay and all, must
		// surface the tooltip, not the hidden data table's copy of the name.
		const entry = allBySlot(container, 'chart-legend-item')[0] as HTMLElement

		await userEvent.hover(entry)

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longLabel)
	})

	// The tooltip echoes the label, and the label is in the accessible name of
	// the switch. A description that points at the tooltip makes a screen reader
	// say the label two times when the keyboard focuses the switch.
	it('does not describe a clipped entry by the label that names it', async () => {
		const { container } = renderUI(
			<>
				{pie()}

				<button type="button">after</button>
			</>,
		)

		const after = present<HTMLButtonElement>(
			container.querySelector('button:not([data-slot])'),
			'button',
		)

		const entry = allBySlot(container, 'chart-legend-item')[0] as HTMLElement

		// A real Shift+Tab back into the legend, not `entry.focus()`. The tooltip
		// opens on a focus that matches `:focus-visible`. A script focus matches it
		// only when the last input of the page was not a pointer, and an earlier
		// file can leave a pointer input.
		after.focus()

		await userEvent.tab({ shift: true })

		expect(document.activeElement).toBe(entry)

		expect(await screen.findByRole('tooltip')).toHaveTextContent(longLabel)

		expect(entry).toHaveAccessibleName(expect.stringContaining(longLabel))

		expect(entry).not.toHaveAttribute('aria-describedby')
	})

	// Above the entry, the tooltip would cover the entry above. A hover tooltip
	// takes the pointer, so it would stay open as the pointer moves up to it. The
	// tooltip opens to the side, toward the plot or, without room there, away.
	it('opens the tooltip of a panel entry clear of the entry above', async () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Traffic by source"
				data={[
					{ source: 'XPO', visits: 40 },
					{ source: longLabel, visits: 60 },
				]}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				width={640}
				height={320}
				legend="right"
			/>,
		)

		const [above, entry] = allBySlot(container, 'chart-legend-item') as [HTMLElement, HTMLElement]

		await userEvent.hover(entry)

		const tip = (await screen.findByRole('tooltip')).getBoundingClientRect()

		const box = above.getBoundingClientRect()

		const overlaps =
			tip.left < box.right && tip.right > box.left && tip.top < box.bottom && tip.bottom > box.top

		expect(overlaps).toBe(false)
	})

	it('opens no tooltip on an entry whose label fits the column', async () => {
		const { container } = renderPie()

		// "XPO" fits the reserved column, so hovering it must not arm the tooltip.
		const entry = allBySlot(container, 'chart-legend-item')[1] as HTMLElement

		await userEvent.hover(entry)

		// The tooltip would open at the 250ms hover delay if enabled; wait past it
		// (no pointer-leave to cancel) and assert none surfaced.
		expect(await tooltipAfterHover()).toBeNull()
	})

	function renderPie() {
		return renderUI(pie())
	}

	function pie() {
		return (
			<PieChart
				aria-label="Traffic by source"
				data={[
					{ source: longLabel, visits: 60 },
					{ source: 'XPO', visits: 40 },
				]}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				width={640}
				height={320}
				legend="right"
			/>
		)
	}
})
