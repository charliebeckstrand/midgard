// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'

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
