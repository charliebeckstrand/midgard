import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Slider } from '../../../components/slider'
import { Toolbar } from '../../../components/toolbar'
import { ROOT_FOCUS_HALO_CLASS } from '../../../core/focus/root'
import { ROOT_REDUCED_MOTION_CLASS } from '../../../core/motion/root'
import { UIProvider } from '../../../providers/ui'
import { focus } from '../../../recipes/kiso/sen/focus'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

/**
 * Real-browser check of the `halo` Focus setting: the hue of the focus ring
 * turns on the element that paints it, and the ring that travels turns in the
 * same phase, so the hue does not jump at the handover.
 */

/** The turn of the hue on `element`, if one runs. */
function hueTurn(element: Element): Animation | undefined {
	return element
		.getAnimations()
		.find((animation) => 'animationName' in animation && animation.animationName === 'focus-hue')
}

afterEach(() => {
	document.documentElement.classList.remove(ROOT_FOCUS_HALO_CLASS, ROOT_REDUCED_MOTION_CLASS)
})

describe('the halo focus ring (real Motion)', () => {
	it('turns the hue of the ring on the focused element', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS)

		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		const button = screen.getByRole('button', { name: 'Save' })

		await nextPaint()

		expect(hueTurn(button)?.playState).toBe('running')

		const first = getComputedStyle(button).outlineColor

		await expect.poll(() => getComputedStyle(button).outlineColor).not.toBe(first)
	})

	it('holds the hue still with the "Reduced" Motion setting', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS, ROOT_REDUCED_MOTION_CLASS)

		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		const button = screen.getByRole('button', { name: 'Save' })

		await nextPaint()

		expect(hueTurn(button)).toBeUndefined()

		expect(getComputedStyle(button).getPropertyValue('--focus-halo-600')).not.toBe('')
	})

	it('turns the hue of the ring of a range thumb', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS)

		renderUI(<Slider aria-label="Volume" defaultValue={50} />)

		await userEvent.keyboard('{Tab}')

		const input = screen.getByRole('slider', { name: 'Volume' })

		await nextPaint()

		// The thumb is a part of the browser, so the color that it reads from the
		// input stands for its ring.
		const thumb = () => getComputedStyle(input).getPropertyValue('--thumb-focus')

		const first = thumb()

		expect(first).toMatch(/^oklch\(0?\.55 0?\.2 /)

		await expect.poll(thumb).not.toBe(first)
	})

	it('has no turn without the halo setting', async () => {
		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		expect(hueTurn(screen.getByRole('button', { name: 'Save' }))).toBeUndefined()
	})

	it('turns the ring that travels in the phase of the ring that it goes to', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS)

		renderUI(
			<UIProvider>
				<Toolbar aria-label="Tools" style={{ gap: 240 }}>
					<Button>First</Button>
					<Button>Second</Button>
				</Toolbar>
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{ArrowRight}')

		const ring = document.querySelector('[data-slot="focus-mark"]')

		expect(ring).not.toBeNull()

		const travel = hueTurn(ring as Element)

		const rest = hueTurn(screen.getByRole('button', { name: 'Second' }))

		expect(travel?.startTime).toBe(0)

		expect(rest?.startTime).toBe(0)
	})

	it('turns a ring that no focus moves in the phase of the document', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS)

		renderUI(
			<UIProvider>
				<div data-testid="cursor" className={focus.virtual.join(' ')} />
			</UIProvider>,
		)

		const cursor = screen.getByTestId('cursor')

		await expect.poll(() => hueTurn(cursor)?.startTime).toBe(0)
	})
})
