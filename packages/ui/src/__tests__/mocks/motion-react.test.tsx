import { render } from '@testing-library/react'
import { motion } from 'motion/react'
import { describe, expect, it, vi } from 'vitest'
import { frame } from '../helpers/frames'

const ENTER = { opacity: 1 }

/** Mounts an element that enters from `opacity: 0`, with a spy on its landing. */
function renderEntrance() {
	const onAnimationComplete = vi.fn()

	const view = render(
		<motion.div
			initial={{ opacity: 0 }}
			animate={ENTER}
			onAnimationComplete={onAnimationComplete}
		/>,
	)

	return { ...view, onAnimationComplete }
}

describe('motion/react mock: entrance', () => {
	it('lands the entrance on the next frame', async () => {
		const { onAnimationComplete } = renderEntrance()

		expect(onAnimationComplete).not.toHaveBeenCalled()

		await frame()

		expect(onAnimationComplete).toHaveBeenCalledExactlyOnceWith(ENTER)
	})

	// Motion clears the listeners of an element that unmounts. A landing after
	// the unmount runs the callback of a component that is gone, as in a later
	// test of the same file.
	it('does not land the entrance of an element that unmounts before the frame', async () => {
		const { onAnimationComplete, unmount } = renderEntrance()

		unmount()

		await frame()

		expect(onAnimationComplete).not.toHaveBeenCalled()
	})
})
