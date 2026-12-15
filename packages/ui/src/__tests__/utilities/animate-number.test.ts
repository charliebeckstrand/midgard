// @vitest-environment jsdom
// The frame loop of Motion runs on the `requestAnimationFrame` of a window.

import { MotionGlobalConfig, animateValue } from 'motion'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { animateNumber } from '../../utilities/animate-number'

/** The options that the last call gave to `animateValue`. */
function lastOptions() {
	return vi.mocked(animateValue).mock.calls.at(-1)?.[0]
}

/** Makes the `animateValue` spy give a control and run nothing. */
function stubValue() {
	vi.mocked(animateValue).mockReturnValueOnce({ speed: 1, stop: vi.fn() } as never)
}

// `animateNumber` reads a transition as `animate(from, to, transition)` of
// Motion does, so a caller can move to it with no change to its transition.
describe('animateNumber', () => {
	it('gives the times of the transition to animateValue in milliseconds', () => {
		stubValue()

		animateNumber(0, 10, { duration: 0.2, delay: 0.1, repeatDelay: 0.05 })

		expect(lastOptions()).toMatchObject({
			keyframes: [0, 10],
			duration: 200,
			delay: 100,
			repeatDelay: 50,
		})
	})

	it('eases a tween out by default, as animate does, and keeps an ease that the caller gives', () => {
		stubValue()

		animateNumber(0, 10, { duration: 0.2 })

		expect(lastOptions()?.ease).toBe('easeOut')

		animateNumber(0, 10, { duration: 0.2, ease: 'linear' })

		expect(lastOptions()?.ease).toBe('linear')
	})

	it('keeps a spring as it is', () => {
		stubValue()

		animateNumber(0, 1, { type: 'spring', stiffness: 300, damping: 30, restDelta: 0.01 })

		expect(lastOptions()).toMatchObject({
			keyframes: [0, 1],
			type: 'spring',
			stiffness: 300,
			damping: 30,
			restDelta: 0.01,
		})

		expect(lastOptions()?.duration).toBeUndefined()
	})

	it.each([
		['type: false', { type: false as const }],
		['a duration of 0', { duration: 0 }],
	])('jumps to the end after the delay for %s', (_, transition) => {
		stubValue()

		animateNumber(0, 10, { ...transition, delay: 1 })

		expect(lastOptions()).toMatchObject({ type: 'keyframes', duration: 0, delay: 1000 })
	})

	it('plays a duration of 0 with a repeatDelay, as animate does', () => {
		stubValue()

		animateNumber(0, 10, { duration: 0, repeat: 2, repeatDelay: 0.5 })

		expect(lastOptions()).toMatchObject({ duration: 0, repeatDelay: 500 })

		expect(lastOptions()?.type).toBeUndefined()
	})

	it.each(['skipAnimations', 'instantAnimations'] as const)(
		'jumps to the end when MotionGlobalConfig sets %s',
		(key) => {
			MotionGlobalConfig[key] = true

			onTestFinished(() => {
				MotionGlobalConfig[key] = false
			})

			stubValue()

			animateNumber(0, 1, { type: 'spring', stiffness: 300, delay: 1 })

			expect(lastOptions()).toMatchObject({ type: 'keyframes', duration: 0, delay: 0 })
		},
	)

	it('gives the end to onUpdate and runs onComplete when it jumps', async () => {
		MotionGlobalConfig.skipAnimations = true

		onTestFinished(() => {
			MotionGlobalConfig.skipAnimations = false
		})

		const onUpdate = vi.fn()

		const onComplete = vi.fn()

		await animateNumber(0, 10, { type: 'spring', stiffness: 300, onUpdate, onComplete })

		expect(onUpdate).toHaveBeenLastCalledWith(10)

		expect(onComplete).toHaveBeenCalledOnce()
	})
})
