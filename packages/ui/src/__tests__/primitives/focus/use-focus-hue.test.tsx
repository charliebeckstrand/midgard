import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFocusHue } from '../../../primitives/focus/use-focus-hue'
import { renderUI } from '../../helpers'

/** A root that calls the hook, as the root `UIProvider` does. */
function Root({ enabled }: { enabled: boolean }) {
	useFocusHue(enabled)

	return null
}

/** The count of `calls` for `focusin`. */
function focusinCalls(calls: readonly (readonly unknown[])[]): number {
	return calls.filter(([type]) => type === 'focusin').length
}

describe('useFocusHue', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('keeps one set of listeners for each document while any root is mounted', () => {
		const add = vi.spyOn(document, 'addEventListener')

		const remove = vi.spyOn(document, 'removeEventListener')

		const first = renderUI(<Root enabled />)

		const second = renderUI(<Root enabled />)

		expect(focusinCalls(add.mock.calls)).toBe(1)

		first.unmount()

		expect(focusinCalls(remove.mock.calls)).toBe(0)

		second.unmount()

		expect(focusinCalls(remove.mock.calls)).toBe(1)
	})

	it('adds no listener for a caller that is not enabled', () => {
		const add = vi.spyOn(document, 'addEventListener')

		renderUI(<Root enabled={false} />)

		expect(focusinCalls(add.mock.calls)).toBe(0)
	})
})
