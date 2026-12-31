import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { act, frames, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { waitForOverlayRest } from '../helpers/motion-frame'
import { hasIntermediate, sampleTravel, sampleWindow, settledRect } from '../helpers/sample'
import { budget, pause } from '../helpers/wall-clock'

/**
 * The travel of a dialog back to its full box as the on-screen keyboard goes
 * down. Chromium shows no keyboard, so each case sets the height of the visual
 * viewport and sends its `resize`. The half with reduced motion is
 * `reduced-motion/overlay-keyboard-travel.test.tsx`.
 */

const KEYBOARD = 300

/** The room between the panel and each edge of its box. */
const INSET = 16

/** Sets the height of the visual viewport, and sends its `resize`. */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** The keyboard goes up for the field of the dialog. */
function keyboardUp() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})

	setViewportHeight(window.innerHeight - KEYBOARD)
}

/** The field loses the focus, and the keyboard goes down. */
function keyboardDown() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).blur()
	})

	setViewportHeight(window.innerHeight)
}

/** Makes the content of the panel shorter, and reads the travel of the panel. */
function shrinkContent(panel: HTMLElement) {
	const from = panel.getBoundingClientRect().height

	screen.getByTestId('content').style.height = '100px'

	return sampleTravel(panel, from, naturalHeight(panel))
}

/** The height that the content of `panel` asks for. */
function naturalHeight(panel: HTMLElement): number {
	const pinned = panel.style.height

	panel.style.height = ''

	const { height } = panel.getBoundingClientRect()

	panel.style.height = pinned

	return height
}

/** A dialog that is taller than the room over the keyboard, at rest. */
async function renderDialog(height: 'auto' | 'fit') {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel height={height} footer={false} aria-label="Search">
				<Input aria-label="Name" />
				<div data-testid="content" style={{ height: window.innerHeight - KEYBOARD }} />
			</DialogPanel>
		</Dialog>,
	)

	const panel = getSlot(document.body, 'dialog')

	await waitForOverlayRest(panel)

	return panel
}

describe('the travel of a dialog as the on-screen keyboard goes down', () => {
	it.for(['auto', 'fit'] as const)(
		'moves a dialog with height %s to its rest place in one motion',
		async (height, { signal }) => {
			const panel = await renderDialog(height)

			signal.throwIfAborted()

			const box = getSlot(document.body, 'overlay')

			const rest = panel.getBoundingClientRect()

			keyboardUp()

			// The keyboard goes down soon after it went up. A panel that still travels
			// to the fit would hold its height here, and then travel two more times.
			await frames(5)

			signal.throwIfAborted()

			const fitted = panel.getBoundingClientRect()

			expect(fitted.height).toBeLessThan(rest.height)

			const samples = await sampleWindow(
				() => ({ panel: panel.getBoundingClientRect(), box: box.getBoundingClientRect() }),
				keyboardDown,
				{ duration: 1200 },
			)

			const heights = samples.map((sample) => sample.panel.height)

			expect(hasIntermediate(heights, fitted.height, rest.height)).toBe(true)

			// The panel fills the box between its insets until its content fits, so the
			// panel and the box are one motion.
			for (const sample of samples) {
				expect(sample.panel.height).toBeCloseTo(
					Math.min(sample.box.height - 2 * INSET, rest.height),
					0,
				)
			}

			expect(heights).toEqual(heights.toSorted((a, b) => a - b))

			expect(heights.at(-1)).toBeCloseTo(rest.height, 0)

			expect(samples.at(-1)?.panel.top).toBeCloseTo(rest.top, 0)

			expect(box.style.height).toBe('')
		},
	)

	// The box of a drawer goes back to the screen edge at once, and it takes the panel
	// along. A travel of the panel would drop its top edge and raise it again.
	it('keeps the top edge of a full fit drawer in place as the keyboard goes down', async ({
		signal,
	}) => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" footer={false} aria-label="Edit">
					<Input aria-label="Name" />
					<div style={{ height: window.innerHeight }} />
				</DrawerPanel>
			</Drawer>,
		)

		const panel = getSlot(document.body, 'drawer')

		// The panel stands still off the edge until its slide starts, so a still box
		// does not show that the panel is at rest.
		await waitForOverlayRest(panel)

		signal.throwIfAborted()

		keyboardUp()

		await frames(2)

		signal.throwIfAborted()

		const tops = await sampleWindow(() => panel.getBoundingClientRect().top, keyboardDown, {
			duration: 600,
		})

		for (const top of tops) expect(top).toBeCloseTo(0, 0)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
	})

	it('travels on to a lower height that comes in the travel', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		setViewportHeight(window.innerHeight)

		await frames(3)

		signal.throwIfAborted()

		const end = window.innerHeight - 40

		const heights = await sampleWindow(
			() => box.getBoundingClientRect().height,
			() => setViewportHeight(end),
			{ duration: 1000 },
		)

		expect(hasIntermediate(heights.slice(1), window.innerHeight - KEYBOARD, end)).toBe(true)

		expect(heights.at(-1)).toBeCloseTo(end, 0)
	})

	// The field keeps the focus, so the box stays fitted to the visual viewport
	// and writes its height again when the travel lands.
	it('lands on the visual viewport when the field keeps the focus', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		setViewportHeight(window.innerHeight - KEYBOARD / 2)

		await sampleTravel(box, fitted, window.innerHeight - KEYBOARD / 2)

		await pause(600)

		expect(box.offsetHeight).toBe(window.innerHeight - KEYBOARD / 2)
	})

	// The button of Android that hides the keyboard leaves the focus on the field.
	it('gives the full box back when the field loses the focus after the travel', async ({
		signal,
	}) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		const { height } = box.getBoundingClientRect()

		keyboardUp()

		const fitted = box.offsetHeight

		setViewportHeight(window.innerHeight)

		await sampleTravel(box, fitted, height)

		await pause(600)

		signal.throwIfAborted()

		act(() => {
			screen.getByRole('textbox', { name: 'Name' }).blur()
		})

		expect(box.style.height).toBe('')
	})

	it('travels to a new height of the content after the box lands', async ({ signal }) => {
		const panel = await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		keyboardDown()

		await waitFor(() => expect(box.style.height).toBe(''), { timeout: budget(3000) })

		await settledRect(panel, { frames: 5 })

		signal.throwIfAborted()

		await shrinkContent(panel)
	})

	it('fits the box at once when the keyboard comes back in the travel', async ({ signal }) => {
		const panel = await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		keyboardDown()

		await waitFor(() => expect(box.offsetHeight).toBeGreaterThan(fitted), {
			timeout: budget(2000),
			interval: 10,
		})

		signal.throwIfAborted()

		keyboardUp()

		expect(box.offsetHeight).toBe(fitted)

		// A travel that goes on would move the box in the next frames.
		await pause(300)

		expect(box.offsetHeight).toBe(fitted)

		// The panel follows the box no more, so a change of its content travels.
		await waitFor(() => expect(panel.style.height).toBe(''), { timeout: budget(2000) })

		signal.throwIfAborted()

		await shrinkContent(panel)
	})

	// iOS can report the visual viewport on each frame while the keyboard goes
	// down. A travel that starts again at each report would stand still.
	it('goes on in one motion when the keyboard goes down over many frames', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const heights = [box.offsetHeight]

		for (let covered = KEYBOARD - 20; covered >= 0; covered -= 20) {
			signal.throwIfAborted()

			setViewportHeight(window.innerHeight - covered)

			await frames(1)

			signal.throwIfAborted()

			heights.push(box.getBoundingClientRect().height)
		}

		expect(heights).toEqual(heights.toSorted((a, b) => a - b))

		// The box is on its way before the last report.
		expect(heights.at(-1)).toBeGreaterThan(window.innerHeight - KEYBOARD + 20)

		await waitFor(() => expect(box.offsetHeight).toBe(window.innerHeight), {
			timeout: budget(2000),
		})
	})

	// The keyboard of the address bar replaces the keyboard of the field, and it
	// can be shorter.
	it('keeps the box above a shorter keyboard that is not for its field', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		setViewportHeight(window.innerHeight - KEYBOARD / 2)

		await pause(1200)

		expect(box.offsetHeight).toBe(window.innerHeight - KEYBOARD / 2)

		signal.throwIfAborted()

		setViewportHeight(window.innerHeight)

		await waitFor(() => expect(box.style.height).toBe(''), { timeout: budget(3000) })
	})
})
