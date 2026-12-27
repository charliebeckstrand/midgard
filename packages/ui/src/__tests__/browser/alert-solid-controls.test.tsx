import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Alert } from '../../components/alert'
import { Button } from '../../components/button'
import { Input } from '../../components/input'
import { Link } from '../../components/link'
import { FOCUS_ROOT_CLASSES } from '../../core/focus/root'
import { colors } from '../../core/recipe'
import type { Srgb } from '../../utilities/contrast'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { present, renderUI, screen } from '../helpers'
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

/** Renders a solid alert with two links, a close button, an action, and a solid action. */
function renderAlert(color: (typeof colors)[number]) {
	renderUI(
		<Alert
			variant="solid"
			color={color}
			title={<Link href="#file">File</Link>}
			description={<Link href="#more">More</Link>}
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

	const { backgroundColor: fill, color: text } = getComputedStyle(
		present(close.closest('[data-slot="alert"]'), 'the alert'),
	)

	return {
		fill,
		text,
		close,
		title: screen.getByRole('link', { name: 'File' }),
		description: screen.getByRole('link', { name: 'More' }),
		undo: screen.getByRole('button', { name: 'Undo' }),
		retry: screen.getByRole('button', { name: 'Retry' }),
	}
}

afterEach(() => {
	document.documentElement.classList.remove('dark', ...FOCUS_ROOT_CLASSES)
})

/**
 * The buttons and the links of a solid alert on each fill. The colors of the Focus setting are
 * too near to the fills, so the alert gives the ring the text color of the fill.
 * A wash of white text on hover brings the fill nearer to the text, so the hover
 * is dark. The body of the alert keeps the color of the Focus setting, because it
 * can hold a part with a white fill.
 */
describe.each(['light', 'dark'])('the controls of a solid alert on %s (real browser)', (mode) => {
	describe.each([undefined, ...FOCUS_ROOT_CLASSES])('with the Focus class %s', (focus) => {
		it.each(colors)('shows the focus ring in the text color, at 3:1, on %s', async (color) => {
			document.documentElement.classList.toggle('dark', mode === 'dark')

			if (focus) document.documentElement.classList.add(focus)

			const { fill, text, title, description, undo, retry, close } = renderAlert(color)

			const ring = {
				title: () => getComputedStyle(title).outlineColor,
				description: () => getComputedStyle(description).outlineColor,
				undo: () => ringColor(undo),
				retry: () => getComputedStyle(retry).outlineColor,
				close: () => ringColor(close),
			}

			for (const [name, control] of Object.entries({ title, description, undo, retry, close })) {
				await userEvent.keyboard('{Tab}')

				await nextPaint()

				expect(control.matches(':focus-visible')).toBe(true)

				const stroke = painted(ring[name as keyof typeof ring]())

				expect(stroke).toEqual(painted(text))

				expect(contrastRatio(stroke, painted(fill))).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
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

	it.each(colors)(
		'gives a field in the body the color of the Focus setting on %s',
		async (color) => {
			document.documentElement.classList.toggle('dark', mode === 'dark')

			renderUI(
				<>
					<Input aria-label="Page" />
					<Alert variant="solid" color={color} title="Saved">
						<Input aria-label="Body" />
					</Alert>
				</>,
			)

			const rings: string[] = []

			for (const name of ['Page', 'Body']) {
				await userEvent.keyboard('{Tab}')

				await nextPaint()

				const field = screen.getByRole('textbox', { name })

				rings.push(ringColor(present(field.parentElement, 'the frame'), '::after'))
			}

			expect(rings[1]).toBe(rings[0])
		},
	)
})
