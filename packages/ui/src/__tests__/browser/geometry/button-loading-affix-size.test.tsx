import { describe, expect, it } from 'vitest'
import { Button } from '../../../components/button'
import { Loading } from '../../../components/loading'
import { densitySteps } from '../../../core/density'
import { iconSize } from '../../../core/density/geometry'
import { getSlot, renderUI } from '../../helpers'

/**
 * A loading indicator in a Button affix takes the size of the Button.
 *
 * Each variant of `Loading` is static and reads no context. When a consumer passes one
 * as `prefix` or `suffix`, the indicator keeps its own `md` default unless the button recipe
 * projects a size onto it. The spinner must match the `shaku.icon` row of the Button size, and
 * the dots must match the dots `size` step of the same key. The grid and the
 * ripple take the icon ramp, so they must match the spinner.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
const DOT_PX = { xs: 4, sm: 6, md: 8, lg: 10, xl: 12 } as const

describe('a loading indicator in a Button affix (real browser)', () => {
	for (const size of densitySteps) {
		it(`sizes a prefix spinner to the ${size} icon row`, () => {
			const { container } = renderUI(
				<Button size={size} prefix={<Loading />}>
					Loading
				</Button>,
			)

			const spinner = getSlot(container, 'loading-spinner')

			expect(spinner.getBoundingClientRect().width).toBe(iconSize(size))
		})

		it.each(['grid', 'ripple'] as const)(`sizes a prefix %s to the ${size} icon row`, (variant) => {
			const { container } = renderUI(
				<Button size={size} prefix={<Loading variant={variant} />}>
					Loading
				</Button>,
			)

			const box = getSlot(container, `loading-${variant}`)

			expect(box.getBoundingClientRect().width).toBe(iconSize(size))
		})

		it(`sizes prefix dots to the ${size} dots step`, () => {
			const { container } = renderUI(
				<Button size={size} prefix={<Loading variant="dots" />}>
					Loading
				</Button>,
			)

			const dot = getSlot(container, 'loading-dot')

			expect(dot.getBoundingClientRect().width).toBe(DOT_PX[size])
		})
	}
})
