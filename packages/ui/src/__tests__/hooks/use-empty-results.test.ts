import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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

/** Renders the hook. `rerender` takes the next list and onChange. */
function renderEmpty(list: HTMLElement | null, onChange?: () => void) {
	return renderHook(
		({ list, onChange }: { list: HTMLElement | null; onChange?: () => void }) =>
			useEmptyResults(list, onChange),
		{ initialProps: { list, onChange } },
	)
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

		rerender({ list: null, onChange: undefined })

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

	it('calls onChange after each change of the list, also one that leaves results', async () => {
		const list = makeList(1)

		const onChange = vi.fn()

		renderEmpty(list, onChange)

		list.append(makeList(1).firstElementChild as Element)

		await settle()

		expect(onChange).toHaveBeenCalledOnce()
	})

	it('calls the newest onChange', async () => {
		const list = makeList(1)

		const first = vi.fn()

		const next = vi.fn()

		const { rerender } = renderEmpty(list, first)

		rerender({ list, onChange: next })

		list.replaceChildren()

		await settle()

		expect(first).not.toHaveBeenCalled()

		expect(next).toHaveBeenCalledOnce()
	})
})
