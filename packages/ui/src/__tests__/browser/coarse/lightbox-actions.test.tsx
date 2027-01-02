import { Info } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { IconButton } from '../../../components/icon-button'
import type { LightboxDetails } from '../../../components/lightbox'
import { Lightbox } from '../../../components/lightbox'
import { densitySteps } from '../../../core/density'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { fieldPhoto } from '../helpers/lightbox'
import { holdRoot } from '../helpers/root-state'

/**
 * The row of the actions and the close button of a `Lightbox`, on a coarse
 * pointer. It has the gap of the header row of an app (CONVENTIONS §5.18), and
 * the hit areas do not overlap in that gap. The fine half is in
 * `geometry/lightbox-details.test.tsx`.
 */

/** The `lg` gap at each density step, in px. */
const GAPS = { xs: 8, sm: 12, md: 16, lg: 20, xl: 24 }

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
	it.each(densitySteps.map((step) => [step, GAPS[step]] as const))(
		'at %s, puts %s px between the icons, and no overlap between the hit areas',
		(step, gap) => {
			holdRoot(step)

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
				expect(next.icon.left - button.icon.right).toBeNear(gap, HALF_PIXEL)

				// At `xl`, the icons are more than 44 px apart, so the floor leaves a space.
				const space = Math.max(0, gap + button.icon.width - 44)

				expect(next.area.left - button.area.right).toBeNear(space, HALF_PIXEL)
			}

			for (const { icon, area } of [facts, menu, close]) {
				expect(area.height).toBeNear(44, HALF_PIXEL)

				expect(getCenter(area).x).toBeNear(getCenter(icon).x, HALF_PIXEL)

				expect(getCenter(icon).y).toBeNear(getCenter(close.icon).y, HALF_PIXEL)
			}
		},
	)

	it('gives the close button its 44px hit area while a zoom hides the actions', async () => {
		renderViewer(<IconButton variant="flush" aria-label="Facts" icon={Info} />)

		expect(measure('Close').area.width).toBeNear(36, HALF_PIXEL)

		await userEvent.keyboard('{=>4/}')

		await expect.poll(() => measure('Close').area.width).toBeNear(44, HALF_PIXEL)

		await userEvent.keyboard('0')

		await expect.poll(() => measure('Close').area.width).toBeNear(36, HALF_PIXEL)
	})

	it('keeps the 44px hit area of the close button with no actions', () => {
		renderViewer()

		const { area } = measure('Close')

		expect(area.width).toBeNear(44, HALF_PIXEL)

		expect(area.height).toBeNear(44, HALF_PIXEL)
	})
})
