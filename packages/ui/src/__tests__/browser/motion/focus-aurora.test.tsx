import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Slider } from '../../../components/slider'
import { ROOT_FOCUS_AURORA_CLASS } from '../../../core/focus/root'
import { ROOT_REDUCED_MOTION_CLASS } from '../../../core/motion/root'
import { UIProvider } from '../../../providers/ui'
import { focus } from '../../../recipes/kiso/sen/focus'
import { present, renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

/**
 * Real-browser check of the `aurora` Focus setting: the hue of the focus ring
 * turns on the element that paints it, and each ring turns in the phase of the
 * document, so the hue does not jump when the focus moves.
 */

/** The turn of the hue on `element`, if one runs. */
function hueTurn(element: Element): Animation | undefined {
	return element
		.getAnimations()
		.find((animation) => 'animationName' in animation && animation.animationName === 'focus-hue')
}

afterEach(() => {
	document.documentElement.classList.remove(ROOT_FOCUS_AURORA_CLASS, ROOT_REDUCED_MOTION_CLASS)
})

describe('the aurora focus ring (real Motion)', () => {
	it('turns the hue of the ring on the focused element', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		const button = screen.getByRole('button', { name: 'Save' })

		await nextPaint()

		expect(hueTurn(button)?.playState).toBe('running')

		const first = getComputedStyle(button).outlineColor

		await expect.poll(() => getComputedStyle(button).outlineColor).not.toBe(first)
	})

	it('holds the hue still with the "Reduced" Motion setting', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS, ROOT_REDUCED_MOTION_CLASS)

		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		const button = screen.getByRole('button', { name: 'Save' })

		await nextPaint()

		expect(hueTurn(button)).toBeUndefined()

		expect(getComputedStyle(button).getPropertyValue('--focus-aurora-600')).not.toBe('')
	})

	it('turns the hue of the ring of a range thumb', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		renderUI(<Slider aria-label="Volume" defaultValue={50} />)

		await userEvent.keyboard('{Tab}')

		expect(screen.getByRole('slider', { name: 'Volume' })).toHaveFocus()

		await nextPaint()

		// The thumb takes the ring of the focused input before it, and the turn of its hue.
		const element = present(document.querySelector('[data-slot=slider-thumb]'), 'thumb')

		expect(hueTurn(element)?.playState).toBe('running')

		const thumb = () => getComputedStyle(element).boxShadow

		const first = thumb()

		expect(first).toMatch(/oklch\(0?\.55 0?\.2 \S+\) 0px 0px 0px 4px/)

		await expect.poll(thumb).not.toBe(first)
	})

	it('has no turn without the aurora setting', async () => {
		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		expect(hueTurn(screen.getByRole('button', { name: 'Save' }))).toBeUndefined()
	})

	it('turns the ring of each new focus in the phase of the document at once', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		renderUI(
			<UIProvider>
				<Button>First</Button>
				<Button>Second</Button>
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const second = screen.getByRole('button', { name: 'Second' })

		// A focus after a key press shows the ring of the new element. Its
		// `animationstart` comes a frame later, so the focus itself puts the turn
		// in phase, before the next frame.
		second.focus()

		expect(hueTurn(second)?.startTime).toBe(0)
	})

	it('follows a change to the aurora setting after the listeners start', async () => {
		renderUI(
			<UIProvider>
				<Button>Save</Button>
			</UIProvider>,
		)

		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		await nextPaint()

		await userEvent.keyboard('{Tab}')

		await expect
			.poll(() => hueTurn(screen.getByRole('button', { name: 'Save' }))?.startTime)
			.toBe(0)
	})

	it('turns a ring that no focus moves in the phase of the document', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		renderUI(
			<UIProvider>
				<div data-testid="cursor" className={focus.virtual.join(' ')} />
			</UIProvider>,
		)

		const cursor = screen.getByTestId('cursor')

		await expect.poll(() => hueTurn(cursor)?.startTime).toBe(0)
	})
	it('turns the ring of each new roved row in the phase of the document at once', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		renderUI(
			<UIProvider>
				<div data-testid="row" className={focus.cursor.join(' ')} />
			</UIProvider>,
		)

		await nextPaint()

		const row = screen.getByTestId('row')

		// A list that roves with `aria-activedescendant` moves no focus. The
		// `animationstart` of the new ring comes a frame later, so the move of
		// `data-active` itself puts the turn in phase, before the next frame.
		row.setAttribute('data-active', '')

		await Promise.resolve()

		expect(hueTurn(row)?.startTime).toBe(0)
	})
})
