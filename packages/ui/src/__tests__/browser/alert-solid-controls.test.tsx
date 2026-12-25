import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Alert } from '../../components/alert'
import { Button } from '../../components/button'
import { Card } from '../../components/card'
import { Input } from '../../components/input'
import { FOCUS_ROOT_CLASSES } from '../../core/focus/root'
import { colors } from '../../core/recipe'
import type { Srgb } from '../../utilities/contrast'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { getSlot, present, renderUI, screen } from '../helpers'
import { nextPaint } from '../helpers/frames'

/** The color that `layers` paint, the first at the bottom, as the browser blends them. */
function painted(...layers: string[]): Srgb {
	const canvas = document.createElement('canvas')

	canvas.width = 1

	canvas.height = 1

	const context = canvas.getContext('2d')

	if (!context) throw new Error('No 2d context')

	for (const layer of layers) {
		context.fillStyle = layer

		context.fillRect(0, 0, 1, 1)
	}

	const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data

	return [red / 255, green / 255, blue / 255]
}

/**
 * The color of the ring of `element`: the shadow with a spread of 2 px. A field
 * draws it on the `::after` of its frame.
 */
function ringColor(element: Element, pseudo?: '::after'): string {
	const { boxShadow } = getComputedStyle(element, pseudo)

	const color = /([a-z]+\([^)]*\)) 0px 0px 0px 2px/.exec(boxShadow)?.[1]

	if (color === undefined) throw new Error(`No 2 px ring in "${boxShadow}"`)

	return color
}

/** Renders a solid alert with a close button, an action, and a solid action. */
function renderAlert(color: (typeof colors)[number]) {
	renderUI(
		<Alert
			variant="solid"
			color={color}
			title="Saved"
			closable
			actions={
				<>
					<Button>Undo</Button>
					<Button variant="solid">Retry</Button>
				</>
			}
		/>,
	)

	const close = screen.getByRole('button', { name: 'Close' })

	const fill = getComputedStyle(
		present(close.closest('[data-slot="alert"]'), 'the alert'),
	).backgroundColor

	return {
		fill,
		close,
		undo: screen.getByRole('button', { name: 'Undo' }),
		retry: screen.getByRole('button', { name: 'Retry' }),
	}
}

afterEach(() => {
	document.documentElement.classList.remove('dark', ...FOCUS_ROOT_CLASSES)
})

/**
 * The buttons of a solid alert on each fill. The colors of the Focus setting are
 * too near to the fills, and a wash of the text on hover brings the fill nearer
 * to the text, so the alert gives its buttons colors of its own.
 */
describe.each(['light', 'dark'])('the buttons of a solid alert on %s (real browser)', (mode) => {
	describe.each([undefined, ...FOCUS_ROOT_CLASSES])('with the Focus class %s', (focus) => {
		it.each(colors)('shows the focus ring at 3:1 on %s', async (color) => {
			document.documentElement.classList.toggle('dark', mode === 'dark')

			if (focus) document.documentElement.classList.add(focus)

			const { fill, close, undo, retry } = renderAlert(color)

			const ring = {
				undo: () => ringColor(undo),
				retry: () => getComputedStyle(retry).outlineColor,
				close: () => ringColor(close),
			}

			for (const [name, button] of Object.entries({ undo, retry, close })) {
				await userEvent.keyboard('{Tab}')

				await nextPaint()

				expect(button.matches(':focus-visible')).toBe(true)

				expect(
					contrastRatio(painted(ring[name as keyof typeof ring]()), painted(fill)),
				).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
			}
		})
	})

	it.each(colors)('keeps the text at 4.5:1 on hover on %s', async (color) => {
		document.documentElement.classList.toggle('dark', mode === 'dark')

		const { fill, close, undo } = renderAlert(color)

		for (const button of [undo, close]) {
			await userEvent.hover(button)

			const { color: text, backgroundColor } = getComputedStyle(button)

			expect(painted(fill, backgroundColor)).not.toEqual(painted(fill))

			expect(contrastRatio(painted(text), painted(fill, backgroundColor))).toBeGreaterThanOrEqual(
				WCAG_AA_TEXT,
			)
		}
	})

	it.each(colors)('shows the ring of a field and of a card in the alert on %s', async (color) => {
		document.documentElement.classList.toggle('dark', mode === 'dark')

		renderUI(
			<Alert variant="solid" color={color} title="Saved">
				<Input aria-label="Name" />
				<Card>
					<Button variant="plain">Edit</Button>
				</Card>
			</Alert>,
		)

		const fill = (element: Element, pseudo?: '::before') =>
			getComputedStyle(element, pseudo).backgroundColor

		const alert = fill(getSlot(document.body, 'alert'))

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const frame = present(screen.getByRole('textbox', { name: 'Name' }).parentElement, 'the frame')

		const field = painted(alert, fill(frame), fill(frame, '::before'))

		expect(contrastRatio(painted(ringColor(frame, '::after')), field)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const card = painted(alert, fill(getSlot(document.body, 'card')))

		expect(
			contrastRatio(painted(ringColor(screen.getByRole('button', { name: 'Edit' }))), card),
		).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})
