import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useEmptyResults } from '../../hooks/use-empty-results'
import { attach } from '../helpers'

/** A listbox with `count` options. */
function makeList(count: number): HTMLElement {
	const list = attach(document.createElement('div'))

	for (let index = 0; index < count; index++) {
		const option = document.createElement('div')

		option.setAttribute('role', 'option')

		list.append(option)
	}

	return list
}

/** Renders the hook. `rerender` takes the next list. */
function renderEmpty(list: HTMLElement | null) {
	return renderHook(({ list }: { list: HTMLElement | null }) => useEmptyResults(list), {
		initialProps: { list },
	})
}

/** Lets the mutation observer report, inside `act`. */
async function settle() {
	await act(async () => {
		await Promise.resolve()
	})
}

describe('useEmptyResults', () => {
	it('reads a list with no option as empty when it attaches', () => {
		const { result } = renderEmpty(makeList(0))

		expect(result.current).toBe(true)
	})

	it('gives false when the list detaches', () => {
		const { result, rerender } = renderEmpty(makeList(0))

		rerender({ list: null })

		expect(result.current).toBe(false)
	})

	it('reads a virtual options wrapper that turns empty with no change to its rows', async () => {
		const list = attach(document.createElement('div'))

		const wrapper = document.createElement('div')

		wrapper.dataset.slot = 'virtual-options'

		list.append(wrapper)

		const { result } = renderEmpty(list)

		expect(result.current).toBe(false)

		wrapper.toggleAttribute('data-empty', true)

		await settle()

		expect(result.current).toBe(true)
	})
})
