import { describe, expect, it } from 'vitest'
import { ugoki } from '../../../recipes/kiso'
import { renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

type Direction = 'ltr' | 'rtl'

const WIDTH = 200

/**
 * The `start` and `end` slides of a panel take their sign from the CSS, so the
 * server markup slides from the correct edge with no read of the direction.
 * A box at the first frame of each slide, with no animation, shows where the
 * slide starts.
 *
 * Rides the real browser because jsdom does not resolve a custom property in
 * a transform.
 */
describe('the inline slide of a panel (real browser)', () => {
	it.each([
		['start', 'ltr', -WIDTH],
		['start', 'rtl', WIDTH],
		['end', 'ltr', WIDTH],
		['end', 'rtl', -WIDTH],
	] as const)('starts the %s slide off its edge (%s)', (side, dir: Direction, shift) => {
		renderUI(
			<div dir={dir}>
				<div
					data-testid="box"
					className={ugoki.inlineSign}
					style={{ width: WIDTH, height: 10, transform: ugoki.panel[side].initial.transform }}
				/>
				<div data-testid="rest" style={{ width: WIDTH, height: 10 }} />
			</div>,
		)

		const moved =
			screen.getByTestId('box').getBoundingClientRect().left -
			screen.getByTestId('rest').getBoundingClientRect().left

		expect(moved).toBeNear(shift, HALF_PIXEL)
	})
})
