import { ArrowLeft } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Button } from '../../../components/button'
import { Icon } from '../../../components/icon'
import { getSlot, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A flush button with a label. Its negative margin cancels the padding of a
 * labeled button, so in layout it takes only the room of its content.
 * `icon-button-flush.test.tsx` holds the margin of an icon-only button.
 */
describe('a flush Button with a label (real browser)', () => {
	it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)(
		'takes only the room of its content at size %s',
		(size) => {
			renderUI(
				<div style={{ padding: 64 }}>
					<div data-testid="line" style={{ display: 'flex', width: 'fit-content' }}>
						<Button
							variant="flush"
							size={size}
							prefix={<Icon icon={<ArrowLeft />} />}
							suffix={<span data-testid="end">now</span>}
						>
							Back
						</Button>
					</div>
				</div>,
			)

			const button = screen.getByRole('button')

			const line = screen.getByTestId('line').getBoundingClientRect()

			// The line starts at the glyph and ends at the last word.
			expect(getSlot(button, 'icon').getBoundingClientRect().left).toBeNear(line.left, HALF_PIXEL)

			expect(screen.getByTestId('end').getBoundingClientRect().right).toBeNear(
				line.right,
				HALF_PIXEL,
			)

			// The line is as tall as a line of the label, not as the box of the button.
			expect(line.height).toBeNear(
				Number.parseFloat(getComputedStyle(button).lineHeight),
				HALF_PIXEL,
			)

			// The button keeps its box, and the hit area stays centered on it.
			const box = button.getBoundingClientRect()

			expect(box.height).toBeGreaterThan(line.height)

			const area = getCenter(getSlot(button, 'touch-target').getBoundingClientRect())

			expect(area.x).toBeNear(getCenter(box).x, HALF_PIXEL)

			expect(area.y).toBeNear(getCenter(box).y, HALF_PIXEL)
		},
	)
})
