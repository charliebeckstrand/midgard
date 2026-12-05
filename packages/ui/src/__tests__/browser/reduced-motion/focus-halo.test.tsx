import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { ROOT_FOCUS_HALO_CLASS } from '../../../core/focus/root'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

/**
 * Real-browser check of the `halo` Focus setting, for a reader who asks for
 * reduced motion. The ring keeps the halo color, but its hue does not turn.
 * `motion/focus-halo.test.tsx` holds the turn.
 */

afterEach(() => {
	document.documentElement.classList.remove(ROOT_FOCUS_HALO_CLASS)
})

describe('the halo focus ring under reduced motion (real browser)', () => {
	it('holds the hue of the ring still', async () => {
		document.documentElement.classList.add(ROOT_FOCUS_HALO_CLASS)

		renderUI(<Button>Save</Button>)

		await userEvent.keyboard('{Tab}')

		const button = screen.getByRole('button', { name: 'Save' })

		await nextPaint()

		const turns = button
			.getAnimations({ subtree: true })
			.filter(
				(animation) => 'animationName' in animation && animation.animationName === 'focus-hue',
			)

		expect(turns).toEqual([])

		expect(getComputedStyle(button).getPropertyValue('--focus-halo-600')).not.toBe('')
	})
})
