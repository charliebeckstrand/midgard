// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { withFakeTimeouts } from '../testing/fake-timeouts'

// The config clears each mock between the cases, so a list holds what ran.
const ran: string[] = []

/** Tells when it unmounts. */
function Watcher() {
	useEffect(() => () => void ran.push('unmount'), [])

	return null
}

// The setup file of the apps (`testing/setup.ts`) ends the clock of a case.
describe('a fake clock that a case leaves', { shuffle: false }, () => {
	it('has a timer at the end of the case', () => {
		vi.useFakeTimers({ shouldAdvanceTime: true })

		render(<Watcher />)

		setTimeout(() => ran.push('timer'), 60_000)

		expect(ran).toEqual([])
	})

	it('runs its timers after the unmount, and is gone in the next case', () => {
		expect(ran).toEqual(['unmount', 'timer'])

		expect(vi.isFakeTimers()).toBe(false)
	})
})

/** Throws when it unmounts. */
function Thrower() {
	useEffect(
		() => () => {
			throw new Error('unmount')
		},
		[],
	)

	return null
}

describe('a fake clock with a throw in the setup', { shuffle: false }, () => {
	describe.each([
		['an unmount that throws', () => void render(<Thrower />)],
		['a timer that never ends', () => void setInterval(() => {}, 1000)],
	])('from %s', (_name, leave) => {
		it.fails('fails its case in the setup', () => {
			vi.useFakeTimers()

			leave()

			// The config fails a case with no assertion, and the setup must fail this one.
			expect(vi.isFakeTimers()).toBe(true)
		})

		it('leaves no fake clock to the next case', () => {
			expect(vi.isFakeTimers()).toBe(false)
		})
	})
})

describe('withFakeTimeouts', () => {
	const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

	it('leaves the frames of jsdom on the real clock', async () => {
		// After a frame, jsdom has no timer, so the next frame schedules one.
		await nextFrame()

		const draw = vi.fn()

		withFakeTimeouts(() => {
			requestAnimationFrame(draw)
		})

		await vi.waitFor(() => expect(draw).toHaveBeenCalledOnce())
	})

	it('puts the real clock back after a throw', () => {
		expect(() =>
			withFakeTimeouts(() => {
				expect(vi.isFakeTimers()).toBe(true)

				throw new Error('run')
			}),
		).toThrow('run')

		expect(vi.isFakeTimers()).toBe(false)
	})
})
