import { RotateCcw } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { IconButton } from '../../../components/icon-button'
import { getSlot, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A flush icon button in a line of text, on a coarse pointer. Its negative
 * margin cancels its padding in layout, but the hit area centers on the box of
 * the button, so it keeps the 44px floor and goes into the gap and the text
 * around it. `geometry/icon-button-flush.test.tsx` holds the layout of the line
 * and the 24px floor of a fine pointer.
 */
describe('a flush IconButton in a line of text (real browser, coarse pointer)', () => {
	it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)('keeps the 44px hit area at size %s', (size) => {
		renderUI(
			<div style={{ padding: 64 }}>
				<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
					<IconButton variant="flush" size={size} icon={RotateCcw} aria-label="Retry" />
					<span>Failed</span>
				</div>
			</div>,
		)

		const button = screen.getByRole('button', { name: 'Retry' })

		const area = getSlot(button, 'touch-target').getBoundingClientRect()

		expect(area.width).toBeNear(44, HALF_PIXEL)

		expect(area.height).toBeNear(44, HALF_PIXEL)

		expect(getCenter(area)).toEqual(getCenter(button.getBoundingClientRect()))
	})
})
