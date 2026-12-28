import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { CommandPalette, CommandPaletteItem } from '../../../components/command-palette'
import { DialogBody, DialogTitle } from '../../../components/dialog'
import { frames, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { sampleTravel } from '../helpers/sample'

/**
 * Real-browser probe of the `page` of a palette. jsdom lays nothing out, so
 * these cases read the height of the panel and the scroll place of the results.
 */

/** A palette whose results are higher than its cap, with a short page. */
function PagedPalette() {
	const [paged, setPaged] = useState(false)

	return (
		<CommandPalette
			open
			height="fit"
			page={
				paged && (
					<DialogBody>
						<DialogTitle>Page</DialogTitle>

						<button type="button" onClick={() => setPaged(false)}>
							Back
						</button>
					</DialogBody>
				)
			}
		>
			{Array.from({ length: 60 }, (_, index) => `Item ${index}`).map((label) => (
				<CommandPaletteItem key={label} closeOnAction={false} onAction={() => setPaged(true)}>
					{label}
				</CommandPaletteItem>
			))}
		</CommandPalette>
	)
}

describe('command palette page (real browser)', () => {
	it('travels between the results and the page, and keeps the scroll place of the results', async () => {
		renderUI(<PagedPalette />)

		const panel = getSlot(document.body, 'dialog')

		const results = getSlot(document.body, 'dialog-body')

		const height = () => panel.getBoundingClientRect().height

		const tall = height()

		// The panel takes its baseline from the first delivery of the observer.
		await frames()

		results.scrollTop = 300

		screen.getByRole('option', { name: 'Item 10' }).click()

		// The travel starts at the next delivery of the observer.
		await frames()

		// On arrival, the height goes back to the layout.
		await waitFor(() => {
			expect(height()).toBeLessThan(tall / 2)

			expect(panel.style.height).toBe('')
		})

		const short = height()

		screen.getByRole('button', { name: 'Back' }).click()

		// The sampler throws when the panel does not go through the heights between.
		await sampleTravel(panel, short, tall)

		expect(results.scrollTop).toBe(300)
	})
})
