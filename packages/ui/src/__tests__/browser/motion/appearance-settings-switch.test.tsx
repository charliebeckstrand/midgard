import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { AppearanceProvider, AppearanceSettings } from '../../../providers/appearance'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'
import { sampleUntil } from '../helpers/sample'
import { budget } from '../helpers/wall-clock'

/**
 * Real-Motion check of a tab switch in the settings dialog. The other suites
 * mock `motion/react`, and the mock moves nothing.
 */
describe('AppearanceSettings tab switch (real Motion)', () => {
	it('slides the panels side by side by default', async () => {
		renderUI(
			<AppearanceProvider>
				<AppearanceSettings />
			</AppearanceProvider>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Settings' }))

		const tab = await screen.findByRole('tab', { name: 'Mark' })

		const box = getSlot(document, 'tab-contents')

		const panels = () => [...box.querySelectorAll<HTMLElement>('[data-slot="tab-content"]')]

		await waitFor(() => expect(panels()).toHaveLength(1))

		const outgoing = panels()[0]

		// The offset of the outgoing panel from the leading edge of the box.
		const offsets: number[] = []

		tab.click()

		await sampleUntil(
			() => {
				if (outgoing?.isConnected)
					offsets.push(outgoing.getBoundingClientRect().left - box.getBoundingClientRect().left)

				return outgoing?.isConnected
			},
			(connected) => !connected,
			{ deadline: budget(5000) },
		)

		expect(Math.min(...offsets)).toBeLessThan(-1)
	})
})
