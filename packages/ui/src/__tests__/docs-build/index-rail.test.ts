import { devices } from 'playwright'
import { describe, inject, it } from 'vitest'
import { STYLED } from '../../../scripts/docs/probes'
import { launchChromium } from './helpers/chromium'

// The index rail of the docs sidebar (`docs/app/index-rail.tsx`) in the build:
// the press area of its track, and the color of the dot of the current letter.

const origin = inject('docsOrigin')

const launch = launchChromium()

describe('the index rail of the docs build', () => {
	it('takes a press in the gap to the body and at the edge of the sidebar', async (context) => {
		const { expect } = context

		const tab = await launch(devices['iPhone 15 Pro Max'], context)

		await tab.goto(`${origin}/button`)

		await tab.waitForFunction(STYLED)

		await tab.getByRole('button', { name: 'Open navigation' }).click()

		const track = tab.getByRole('dialog').locator('[data-slot="index-rail-track"]')

		// 0.5 rem past each side of the track: the gap to the body, and the rest of
		// the sidebar. The poll waits for the drawer to come to rest.
		const hits = () =>
			track.evaluate((element) => {
				const box = element.getBoundingClientRect()

				const y = box.top + box.height / 2

				return [box.left - 7, box.right + 7].map((x) =>
					element.contains(document.elementFromPoint(x, y)),
				)
			})

		await expect.poll(hits).toEqual([true, true])
	})

	it('paints the dot of the current letter in the ink of its section in the dark theme', async (context) => {
		const { expect } = context

		const tab = await launch(
			{ viewport: { width: 1280, height: 720 }, colorScheme: 'dark' },
			context,
		)

		await tab.goto(`${origin}/button`)

		await tab.waitForFunction(STYLED)

		const dot = tab.locator('[data-slot="index-rail"] [data-slot="active-indicator"]')

		// The fill is the current color: the ink of the section, not the fill of the indicator.
		const fill = await dot.evaluate((element) => {
			const style = getComputedStyle(element)

			return { background: style.backgroundColor, ink: style.color }
		})

		expect(fill.background).toBe(fill.ink)
	})
})
