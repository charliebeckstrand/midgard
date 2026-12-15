import { describe, expect, it, vi } from 'vitest'
import { rewatchResize } from '../../utilities/rewatch-resize'

function observer() {
	return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
}

// Each element takes its own id, because `toEqual` finds two empty elements equal.
function element(id: string) {
	const div = document.createElement('div')

	div.id = id

	return div
}

describe('rewatchResize', () => {
	it('moves the observation from the old elements to the new ones', () => {
		const spy = observer()

		const watched = [element('old-1'), element('old-2')]

		const next = [element('new-1'), element('new-2')]

		expect(rewatchResize(spy as unknown as ResizeObserver, watched, next)).toBe(next)

		expect(spy.unobserve.mock.calls.map(([target]) => target)).toEqual(watched)

		expect(spy.observe.mock.calls.map(([target]) => target)).toEqual(next)
	})

	it('keeps the same elements, and an empty scan, with no new observation', () => {
		const spy = observer()

		const watched = [element('only')]

		expect(rewatchResize(spy as unknown as ResizeObserver, watched, [...watched])).toBe(watched)

		expect(rewatchResize(spy as unknown as ResizeObserver, watched, [])).toBe(watched)

		expect(spy.observe).not.toHaveBeenCalled()

		expect(spy.unobserve).not.toHaveBeenCalled()
	})
})
