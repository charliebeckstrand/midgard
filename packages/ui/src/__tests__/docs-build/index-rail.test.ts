import { devices } from 'playwright'
import { describe, inject, it } from 'vitest'
import { CONTENT_HYDRATED, STYLED } from '../../../scripts/docs/probes'
import { launchChromium } from './helpers/chromium'

// The index rail of the docs sidebar (`docs/app/index-rail/`) in the build:
// the press area of its track, the parts that the height of the rail holds,
// and the collapse of the letters of a section that closes.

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

	// The rules of the height hide the parts in the server markup, so the first
	// paint has them with no script, and the hydration keeps them. A rail that
	// hides has no box, so it takes no room from the body. Each section
	// is open. The six icons need 10.5rem (168 px), and the letters of the docs
	// need more than 300 px. The rail is 350 px high in a 500 px viewport, and
	// 150 px high in a 300 px viewport.
	it.for([
		[1400, 'rail', { rail: true, letters: true }],
		[300, 'rail', { rail: false, letters: false }],
		[1400, 'rail-icons', { rail: true, letters: true }],
		[500, 'rail-icons', { rail: true, letters: false }],
		[300, 'rail-icons', { rail: false, letters: false }],
	] as const)(
		'shows the parts that a %i px viewport holds with the %s choice',
		async ([height, choice, expected], context) => {
			const { expect } = context

			const parts = async (javaScriptEnabled: boolean) => {
				const tab = await launch({ viewport: { width: 1280, height }, javaScriptEnabled }, context)

				await tab.context().addCookies([{ name: 'docs-rail', value: choice, url: origin }])

				await tab.goto(`${origin}/button`)

				if (javaScriptEnabled) await tab.waitForFunction(STYLED)

				return tab
					.locator('[data-slot="sidebar"]')
					.first()
					.locator('[data-slot="index-rail"]')
					.evaluate((rail) => {
						const shown = (selector: string) =>
							[...rail.querySelectorAll(selector)].some(
								(element) => element.getBoundingClientRect().height > 0,
							)

						return {
							rail: rail.getBoundingClientRect().width > 0,
							letters: shown('[data-docs-rail]'),
						}
					})
			}

			expect(await parts(false)).toEqual(expected)

			expect(await parts(true)).toEqual(expected)
		},
	)

	// The floating sheet of the offcanvas sidebar has a definite height, as the
	// panel has. A rail too short for its sections hides there with its room.
	it('hides a short rail with its room in the floating sheet', async (context) => {
		const { expect } = context

		const tab = await launch({ viewport: { width: 1280, height: 300 } }, context)

		await tab.context().addCookies([
			{ name: 'sidebar', value: 'offcanvas', url: origin },
			{ name: 'docs-rail', value: 'rail', url: origin },
		])

		await tab.goto(`${origin}/button`)

		await tab.waitForFunction(STYLED)

		// React does not send `pointerenter` to an element when the mouse comes to
		// it from an example that has not hydrated.
		await tab.waitForFunction(CONTENT_HYDRATED)

		// A mouse that comes onto the start edge opens the sheet.
		await tab.mouse.move(600, 150)

		await tab.mouse.move(1, 150)

		const rail = tab
			.locator('[data-slot="sidebar"]:not([data-slot="sidebar-panel"] *)')
			.locator('[data-slot="index-rail"]')

		await expect.poll(() => rail.count()).toBe(1)

		expect(await rail.evaluate((element) => element.getBoundingClientRect().width)).toBe(0)
	})

	it('gives each letter its height, and scales the dots up under a mouse only', async (context) => {
		const { expect } = context

		// A tall viewport has the room for each letter at its full height. With
		// reduced motion, a dot lands at once.
		const tab = await launch(
			{ viewport: { width: 1280, height: 1400 }, reducedMotion: 'reduce' },
			context,
		)

		await tab.goto(`${origin}/button`)

		await tab.waitForFunction(STYLED)

		const letters = tab
			.locator('[data-slot="sidebar"]')
			.first()
			.locator('[data-docs-rail="components"]')

		const dots = letters.locator('[data-mark] > span')

		/** The scale of each dot, with no value two times. */
		const scales = () =>
			dots.evaluateAll((elements) => [
				...new Set(elements.map((element) => new DOMMatrix(getComputedStyle(element).transform).a)),
			])

		await expect.poll(scales).toEqual([0])

		const box = await letters.boundingBox()

		if (!box) throw new Error('The letters have no box.')

		// 0.75rem for each letter (`DOT` of the model).
		expect(box.height).toBeCloseTo((await dots.count()) * 12)

		// Each try moves the mouse off and on again, because the Motion features
		// can arrive after the first hover.
		const hover = async () => {
			await tab.mouse.move(0, 0)

			await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2)

			await tab.evaluate(async () => {
				for (let frame = 0; frame < 2; frame++) {
					await new Promise((resolve) => requestAnimationFrame(resolve))
				}
			})

			return scales()
		}

		await expect.poll(hover).toEqual([1])

		await tab.mouse.move(0, 0)

		await expect.poll(scales).toEqual([0])
	})

	// Motion skips `height` for a reader who asks for reduced motion, but it
	// plays `minHeight`. A `minHeight` that plays moves the marks of the sections
	// after the letters (WCAG 2.3.3).
	it.for([
		{ reducedMotion: 'no-preference', slides: true },
		{ reducedMotion: 'reduce', slides: false },
	] as const)(
		'collapses the letters of a section that closes with $reducedMotion',
		async ({ reducedMotion, slides }, context) => {
			const { expect } = context

			const tab = await launch({ viewport: { width: 1280, height: 720 }, reducedMotion }, context)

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

			await expect.poll(grows).toBe(true)

			await tab.mouse.move(0, 0)

			// The height of the letters in each frame from the close until the exit
			// ends and the letters leave the DOM.
			const exiting = await tab.evaluate(async () => {
				const sidebar = document.querySelector('[data-slot="sidebar"]')

				const group = sidebar?.querySelector<HTMLElement>('[data-docs-rail="components"]')

				const title = sidebar?.querySelector<HTMLElement>(
					'[data-docs-section="components"] [data-slot="collapse-trigger"]',
				)

				title?.click()

				const heights: number[] = []

				while (group?.isConnected && heights.length < 120) {
					await new Promise((resolve) => requestAnimationFrame(resolve))

					heights.push(group.getBoundingClientRect().height)
				}

				return { inert: group?.inert ?? false, heights }
			})

			expect(exiting.inert).toBe(true)

			const moving = exiting.heights.filter((height) => height > 0 && height < box.height)

			expect(moving.length > 0).toBe(slides)

			await expect.poll(() => letters.count()).toBe(0)
		},
	)
})
