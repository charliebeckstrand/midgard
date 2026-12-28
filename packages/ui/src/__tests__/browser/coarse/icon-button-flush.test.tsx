import { RotateCcw } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { IconButton } from '../../../components/icon-button'
import { cn } from '../../../core/cn'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { dan } from '../../../recipes/kiso'
import { Flex } from '../../../structure/flex'
import { getSlot, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { overlappingHitAreas } from '../geometry/helpers/geometry-invariants'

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

describe('flush IconButtons side by side at the `lg` gap (real browser, coarse pointer)', () => {
	it.each(densityLevels.map(({ value }) => value))('makes the hit areas meet at %s', (density) => {
		renderUI(
			<DensityProvider density={density}>
				<Flex data-testid="row" gap="lg" className={cn('p-16', dan.gap.touch.flush)}>
					<IconButton variant="flush" icon={RotateCcw} aria-label="First" />
					<IconButton variant="flush" icon={RotateCcw} aria-label="Second" />
					<IconButton variant="flush" icon={RotateCcw} aria-label="Third" />
				</Flex>
			</DensityProvider>,
		)

		expect(overlappingHitAreas(screen.getByTestId('row'))).toEqual([])

		const [first, second] = ['First', 'Second'].map((name) =>
			getSlot(screen.getByRole('button', { name }), 'touch-target').getBoundingClientRect(),
		) as [DOMRect, DOMRect]

		// No dead space is between two areas that are smaller than the floor.
		if (first.width < 44 - HALF_PIXEL) expect(second.left).toBeNear(first.right, HALF_PIXEL)
	})
})
