import { Info } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { IconButton } from '../../../components/icon-button'
import type { LightboxDetails } from '../../../components/lightbox'
import { Lightbox } from '../../../components/lightbox'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { fieldPhoto } from '../helpers/lightbox'

/**
 * The row of the actions and the close button of a `Lightbox`, on a coarse
 * pointer. It has the gap of each other row of flush icon buttons
 * (CONVENTIONS §5.18), and the hit areas meet in that gap. The fine half is in
 * `geometry/lightbox-details.test.tsx`.
 */

/** Renders the open viewer with the actions in its corner. */
function renderViewer(actions?: LightboxDetails['actions']) {
	renderUI(
		<ReducedMotionContext value={createFixedStore(true)}>
			<Lightbox
				photos={[fieldPhoto('white')]}
				defaultIndex={0}
				details={{ fallback: 'No photo', actions, content: <p>Title</p> }}
			/>
		</ReducedMotionContext>,
	)
}

/** The box of the icon and the box of the hit area of a button. */
function measure(name: string) {
	const button = screen.getByRole('button', { name })

	return {
		icon: present(button.querySelector('svg'), 'icon').getBoundingClientRect(),
		area: getSlot(button, 'touch-target').getBoundingClientRect(),
	}
}

describe('Lightbox actions (real browser, coarse pointer)', () => {
	it('puts the lg gap between the icons, and makes the hit areas meet', () => {
		renderViewer(
			<>
				<IconButton variant="flush" aria-label="Facts" icon={Info} />
				<IconButton variant="flush" aria-label="Menu" icon={Info} />
			</>,
		)

		const [facts, menu, close] = [measure('Facts'), measure('Menu'), measure('Close')]

		for (const [button, next] of [
			[facts, menu],
			[menu, close],
		] as const) {
			expect(next.icon.left - button.icon.right).toBeNear(16, HALF_PIXEL)

			expect(next.area.left).toBeNear(button.area.right, HALF_PIXEL)
		}

		for (const { icon, area } of [facts, menu, close]) {
			expect(area.height).toBeNear(44, HALF_PIXEL)

			expect(getCenter(area).x).toBeNear(getCenter(icon).x, HALF_PIXEL)
		}
	})

	it('keeps the 44px hit area of the close button with no actions', () => {
		renderViewer()

		const { area } = measure('Close')

		expect(area.width).toBeNear(44, HALF_PIXEL)

		expect(area.height).toBeNear(44, HALF_PIXEL)
	})
})
