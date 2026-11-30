import { devices } from 'playwright'
import { describe, inject, it } from 'vitest'
import { STYLED } from '../../../scripts/docs/probes'
import { launchChromium } from './helpers/chromium'

// The index rail of the docs sidebar (`docs/app/index-rail/`) in the build:
// the press area of its track, the color of the dot of the current letter, and
// the collapse of the letters and of the dot of a section that closes.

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

	it('collapses the letters of a section that closes', async (context) => {
		const { expect } = context

		const tab = await launch({ viewport: { width: 1280, height: 720 } }, context)

		await tab.goto(`${origin}/button`)

		await tab.waitForFunction(STYLED)

		const letters = tab
			.locator('[data-slot="sidebar"]')
			.first()
			.locator('[data-docs-rail="components"]')

		await expect.poll(() => letters.count()).toBe(1)

		// The exit holds the letters only when the Motion features of the root are
		// in. They load in a chunk after the hydration, and the DOM does not show
		// when they arrive. Before them, Motion removes an exiting child at once.
		// A dot scales up only with the features. A mouse on the letters reveals
		// their dots, and a dot animates only on a change that comes after the
		// features. Thus each try moves the mouse off and on again, and the poll
		// waits until the first dot grows. A busy machine can load the chunk late.
		const box = await letters.boundingBox()

		if (!box) throw new Error('The letters have no box.')

		const dot = letters.locator('[data-mark] > span').first()

		const grows = async () => {
			await tab.mouse.move(0, 0)

			await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2)

			return dot.evaluate(async (element) => {
				for (let frame = 0; frame < 2; frame++) {
					await new Promise((resolve) => requestAnimationFrame(resolve))
				}

				return getComputedStyle(element).transform !== 'matrix(0, 0, 0, 0, 0, 0)'
			})
		}

		await expect.poll(grows, { timeout: 30_000 }).toBe(true)

		await tab.mouse.move(0, 0)

		// A frame after the close, the letters are still there and exit: an
		// exit holds them until its height lands at zero.
		const exiting = await tab.evaluate(async () => {
			const sidebar = document.querySelector('[data-slot="sidebar"]')

			const title = sidebar?.querySelector<HTMLElement>(
				'[data-docs-section="components"] [data-slot="collapse-trigger"]',
			)

			title?.click()

			await new Promise((resolve) => requestAnimationFrame(resolve))

			const group = sidebar?.querySelector<HTMLElement>('[data-docs-rail="components"]')

			const dot = group?.querySelector('[data-slot="active-indicator"]')

			const width = () => dot?.getBoundingClientRect().width ?? 0

			const start = width()

			// The width of the dot in each frame while the letters exit. A frame
			// samples the exit at any speed of the machine.
			const widths: number[] = []

			while (group?.isConnected && widths.length < 120) {
				widths.push(width())

				await new Promise((resolve) => requestAnimationFrame(resolve))
			}

			return { inert: group?.inert ?? false, start, widths }
		})

		expect(exiting.inert).toBe(true)

		// The dot of the current letter scales out with the letters, not after them:
		// a frame of the exit has the dot between its full size and zero.
		expect(exiting.widths.some((value) => value > 0 && value < exiting.start)).toBe(true)

		await expect.poll(() => letters.count()).toBe(0)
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
