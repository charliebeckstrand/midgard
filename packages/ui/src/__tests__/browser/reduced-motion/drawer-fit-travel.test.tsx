import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Drawer, DrawerBody, DrawerPanel } from '../../../components/drawer'
import { frames, getSlot, renderUI, screen } from '../../helpers'
import { sampleWindow } from '../helpers/sample'

/** A `fit` drawer whose one content block grows from 120px to 320px. */
function FitProbe() {
	const [grown, setGrown] = useState(false)

	return (
		<>
			<button type="button" data-testid="grow" onClick={() => setGrown(true)}>
				Grow
			</button>

			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" aria-label="Probe">
					<DrawerBody>
						<div style={{ height: grown ? 320 : 120 }} />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
		</>
	)
}

/**
 * Real-browser check of the height of a `fit` Drawer for a reader who asks for
 * reduced motion. The panel arrives at the height of its new content in one
 * step, with no travel. `geometry/drawer-fit-travel.test.tsx` holds the travel
 * for full motion.
 */
describe('fit drawer height under reduced motion (real browser)', () => {
	it('arrives at the height of its new content with no travel', async () => {
		renderUI(<FitProbe />)

		const panel = getSlot(document.body, 'drawer')

		// The first delivery of the observer gives the rest height.
		await frames()

		const short = Math.round(panel.getBoundingClientRect().height)

		const heights = await sampleWindow(
			() => Math.round(panel.getBoundingClientRect().height),
			// The modal Drawer makes the page inert, so the case clicks the button by code.
			async () => screen.getByTestId('grow').click(),
		)

		expect(heights.filter((height) => height > short && height < short + 200)).toEqual([])

		expect(heights.at(-1)).toBe(short + 200)
	})
})
