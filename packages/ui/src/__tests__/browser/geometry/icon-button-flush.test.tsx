import { RotateCcw } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { IconButton } from '../../../components/icon-button'
import { getSlot, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A flush icon button in a line of text, on a fine pointer. Its negative margin
 * cancels the padding of a bare button, so in layout it takes only the room of
 * its glyph. The hit area centers on the box of the button, so it keeps the
 * 24px floor. `coarse/icon-button-flush.test.tsx` holds the 44px floor of a
 * coarse pointer.
 */
describe('a flush IconButton in a line of text (real browser)', () => {
	/** The gap of the line, in px. */
	const GAP = 8

	it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)(
		'takes the room of its glyph at size %s, and keeps the 24px hit area',
		(size) => {
			renderUI(
				<div style={{ padding: 64 }}>
					<div data-testid="line" style={{ display: 'flex', alignItems: 'center', gap: GAP }}>
						<IconButton variant="flush" size={size} icon={RotateCcw} aria-label="Retry" />
						<span data-testid="text" style={{ lineHeight: '12px', fontSize: 10 }}>
							Failed
						</span>
					</div>
				</div>,
			)

			const button = screen.getByRole('button', { name: 'Retry' })

			const glyph = getSlot(button, 'icon').getBoundingClientRect()

			const line = screen.getByTestId('line').getBoundingClientRect()

			const text = screen.getByTestId('text').getBoundingClientRect()

			// The line starts at the glyph and is as tall as the glyph, not as the box.
			expect(glyph.left).toBeNear(line.left, HALF_PIXEL)

			expect(line.height).toBeNear(glyph.height, HALF_PIXEL)

			// The text follows the glyph after the gap of the line.
			expect(text.left - glyph.right).toBeNear(GAP, HALF_PIXEL)

			const box = button.getBoundingClientRect()

			const area = getSlot(button, 'touch-target').getBoundingClientRect()

			expect(area.width).toBeNear(Math.max(24, box.width), HALF_PIXEL)

			expect(area.height).toBeNear(Math.max(24, box.height), HALF_PIXEL)

			expect(getCenter(area)).toEqual(getCenter(box))
		},
	)
})
