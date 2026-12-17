import { describe, expect, it } from 'vitest'
import { ColorPanel, ColorPanelSkeleton } from '../../../components/color'
import { DensityProvider } from '../../../providers/density'
import { getAllSlots, getSlot, present, renderUI } from '../../helpers'

/**
 * A ColorPanel keeps inside a parent that is narrower than its own width. At
 * the loose step the panel is 352px, so a phone column of about 340px is too
 * narrow for it.
 */

const PARENT = 300

describe('ColorPanel in a narrow parent', () => {
	it.each([
		['ColorPanel', () => <ColorPanel />],
		['ColorPanelSkeleton', () => <ColorPanelSkeleton />],
	] as const)('keeps %s inside the parent at the loose step', (_, render) => {
		const { container } = renderUI(
			<DensityProvider density="loose">
				<div data-testid="parent" style={{ width: PARENT }}>
					{render()}
				</div>
			</DensityProvider>,
		)

		const parent = present(container.querySelector('[data-testid="parent"]'), 'the parent')

		const panel = present(parent.firstElementChild, 'the panel') as HTMLElement

		expect(panel.getBoundingClientRect().width).toBeLessThanOrEqual(PARENT)
	})
})

describe('ColorPanel in a parent narrower than its xs step', () => {
	// The area takes the width of the panel, and its height follows the width.
	it('keeps the ratio of the color area', () => {
		const { container } = renderUI(
			<div style={{ width: 200 }}>
				<ColorPanel />
			</div>,
		)

		const area = getSlot(container, 'color-area').getBoundingClientRect()

		expect(area.width).toBe(200)

		expect(area.height).toBe(100)
	})

	// The handle is centered on its point, so at an edge of the area half of it
	// is outside the area. The area shows its overflow, so the handle is whole.
	it('does not clip the handle at an edge of the area', () => {
		const { container } = renderUI(<ColorPanel defaultValue="#ffffff" />)

		expect(getComputedStyle(getSlot(container, 'color-area')).overflow).toBe('visible')
	})

	// Under 16rem, the channel inputs stack in one column. At 16rem, they share a row.
	it.each([
		[200, 'stacks'],
		[256, 'rows'],
	] as const)('lays out the channel inputs at %ipx: %s', (width, layout) => {
		const { container } = renderUI(
			<div style={{ width }}>
				<ColorPanel alpha />
			</div>,
		)

		const lefts = getAllSlots(container, 'color-channel-input').map(
			(input) => input.getBoundingClientRect().left,
		)

		expect(lefts).toHaveLength(4)

		if (layout === 'stacks') expect(new Set(lefts).size).toBe(1)
		else expect(new Set(lefts).size).toBe(4)
	})
})

describe('ColorPanel swatches', () => {
	// A preset chip is a square cell of the swatch grid, as is a cell of the skeleton.
	it('keeps each preset chip square', () => {
		const { container } = renderUI(<ColorPanel />)

		for (const chip of getAllSlots(container, 'color-swatch')) {
			const { width, height } = chip.getBoundingClientRect()

			expect(height).toBe(width)
		}
	})
})
