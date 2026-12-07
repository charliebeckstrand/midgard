import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../components/button'
import { FOCUS_ROOT_CLASSES } from '../../core/focus/root'
import { renderUI, screen } from '../helpers'
import { nextPaint } from '../helpers/frames'

/**
 * Real-browser check of the colors of the focus ring: blue by default, and the
 * hue of the class of the Focus setting on the root (`core/focus`).
 * `motion/focus-aurora.test.tsx` holds the hue that turns.
 */

/** The `outline-color` of the focused button, as the browser gives it. */
async function ringColor(): Promise<string> {
	renderUI(<Button>Save</Button>)

	await userEvent.keyboard('{Tab}')

	await nextPaint()

	const button = screen.getByRole('button', { name: 'Save' })

	expect(button.matches(':focus-visible')).toBe(true)

	return getComputedStyle(button).outlineColor
}

/** The computed form of a color of the theme of Tailwind. */
function themeColor(name: string): string {
	const probe = document.createElement('span')

	probe.style.color = `var(--color-${name})`

	document.body.append(probe)

	const color = getComputedStyle(probe).color

	probe.remove()

	return color
}

afterEach(() => {
	document.documentElement.classList.remove(...FOCUS_ROOT_CLASSES)
})

describe('the color of the focus ring (real browser)', () => {
	it('is blue-600 with no Focus class on the root', async () => {
		expect(await ringColor()).toBe(themeColor('blue-600'))
	})

	it('is the light step of the preset of the Focus class on the root', async () => {
		document.documentElement.classList.add('focus-rose')

		expect(await ringColor()).toBe(themeColor('rose-600'))
	})

	it('is a CSS color of the app in the focus variables of the root', async () => {
		const root = document.documentElement

		root.style.setProperty('--focus-600', 'rgb(225, 29, 72)')

		try {
			expect(await ringColor()).toBe('rgb(225, 29, 72)')
		} finally {
			root.style.removeProperty('--focus-600')
		}
	})
})
