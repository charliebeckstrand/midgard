import { describe, expect, it } from 'vitest'
import { isUnderStickyBar, markStickyBar } from '../../../utilities/sticky-cover'
import { present, renderUI, screen } from '../../helpers'

/** A box of the page, as `getBoundingClientRect` gives it. */
const box = (left: number, top: number, width: number, height: number) =>
	new DOMRect(left, top, width, height)

/** A bar 200px wide and 60px tall at the top of the viewport, from x 100, and an anchor below it. */
function setup() {
	renderUI(
		<div>
			<div
				data-testid="bar"
				style={{ position: 'fixed', top: 0, left: 100, width: 200, height: 60, zIndex: 10 }}
			/>

			<div data-testid="anchor" style={{ marginTop: 200, height: 20 }} />
		</div>,
	)

	const bar = present(screen.getByTestId('bar'), 'the bar')

	markStickyBar(bar, true)

	return { bar, anchor: present(screen.getByTestId('anchor'), 'the anchor') }
}

describe('isUnderStickyBar against a real bar', () => {
	it('reads the box at the center of its last row of pixels', () => {
		const { anchor } = setup()

		// The left edge is beside the bar, and the center is under it.
		expect(isUnderStickyBar(anchor, box(50, 20, 200, 20))).toBe(true)

		// The box ends at the bottom edge of the bar.
		expect(isUnderStickyBar(anchor, box(150, 40, 40, 20))).toBe(true)

		// The box ends one pixel below the bar.
		expect(isUnderStickyBar(anchor, box(150, 41, 40, 20))).toBe(false)
	})

	it('reads a box past the right edge of the viewport at the last column of pixels', () => {
		const { bar, anchor } = setup()

		bar.style.left = '0'

		bar.style.width = '100%'

		expect(
			isUnderStickyBar(anchor, box(document.documentElement.clientWidth + 10, 10, 40, 20)),
		).toBe(true)
	})

	it('finds no bar after the mark comes off', () => {
		const { bar, anchor } = setup()

		markStickyBar(bar, false)

		expect(isUnderStickyBar(anchor, box(150, 20, 40, 20))).toBe(false)
	})
})
