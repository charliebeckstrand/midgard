import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as announcer from '../../core/announcer'
import type { A11yAnnouncementsOptions } from '../../hooks/a11y/use-a11y-announcements'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'

/**
 * Renders the hook with a first message. The returned function renders again
 * with the next message, and with the next options when the call gives them.
 * Otherwise the options stay as they were.
 */
function renderAnnouncer(message: string | null, options?: A11yAnnouncementsOptions) {
	const { rerender } = renderHook(
		({ message, options }: { message: string | null; options?: A11yAnnouncementsOptions }) =>
			useA11yAnnouncements(message, options),
		{ initialProps: { message, options } },
	)

	let current = options

	return (next: string | null, nextOptions?: A11yAnnouncementsOptions) => {
		current = nextOptions ?? current

		rerender({ message: next, options: current })
	}
}

// The unit project runs `isolate: false`, so one module registry serves every
// file in the worker; spying the live namespace binding the hook reads through
// patches the shared singleton module object in place, independent of suite
// import order.
describe('useA11yAnnouncements', () => {
	let announce: ReturnType<typeof vi.spyOn>

	beforeEach(() => {
		announce = vi.spyOn(announcer, 'announce')
	})

	it('stays silent on the initial message', () => {
		renderAnnouncer('5 results')

		expect(announce).not.toHaveBeenCalled()
	})

	it('announces when the message changes', () => {
		const rerender = renderAnnouncer('5 results')

		rerender('3 results')

		expect(announce).toHaveBeenCalledWith('3 results', { assertive: false })
	})

	it('skips consecutive duplicate messages', () => {
		const rerender = renderAnnouncer('a')

		rerender('b')

		rerender('b')

		expect(announce).toHaveBeenCalledTimes(1)
	})

	it('ignores empty messages', () => {
		const rerender = renderAnnouncer('a')

		rerender(null)

		expect(announce).not.toHaveBeenCalled()
	})

	// A string, then a clear, then the same string is not a consecutive duplicate.
	it('announces a message again after a clear', () => {
		const rerender = renderAnnouncer('a')

		rerender('b')

		rerender(null)

		rerender('b')

		expect(announce).toHaveBeenCalledTimes(2)

		expect(announce).toHaveBeenLastCalledWith('b', { assertive: false })
	})

	it('forwards the assertive option', () => {
		const rerender = renderAnnouncer('a', { assertive: true })

		rerender('b')

		expect(announce).toHaveBeenCalledWith('b', { assertive: true })
	})

	it('does not announce while disabled', () => {
		const rerender = renderAnnouncer('a', { enabled: false })

		rerender('b')

		expect(announce).not.toHaveBeenCalled()
	})

	it('does not announce a change from while it was disabled when it turns on', () => {
		const rerender = renderAnnouncer('a', { enabled: false })

		rerender('b', { enabled: false })

		rerender('b', { enabled: true })

		expect(announce).not.toHaveBeenCalled()

		rerender('c', { enabled: true })

		expect(announce).toHaveBeenLastCalledWith('c', { assertive: false })
	})
})
