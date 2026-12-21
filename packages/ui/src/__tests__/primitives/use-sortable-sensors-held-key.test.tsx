import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderUI } from '../helpers'
import { SortableHarness, lift } from '../helpers/sortable-harness'

/** Sends one keydown, and gives `false` when the grip cancels its default. */
async function press(target: HTMLElement, code: string, key: string, repeat = false) {
	let proceeded = true

	await act(async () => {
		proceeded = fireEvent.keyDown(target, { code, key, repeat })
	})

	return proceeded
}

// A held key repeats, and each repeat would end the drag or start it again.
describe('useSortableSensors with a held key', () => {
	it.each([
		['Space', ' '],
		['Enter', 'Enter'],
	])('lifts once and drops once while %s stays down', async (code, key) => {
		const onDragStart = vi.fn()

		const onDragEnd = vi.fn()

		renderUI(<SortableHarness ids={['a', 'b']} onDragStart={onDragStart} onDragEnd={onDragEnd} />)

		const grip = screen.getByRole('button', { name: 'a' })

		await lift(grip)

		// A repeat that keeps its default scrolls the page or clicks the grip.
		expect(await press(grip, code, key, true)).toBe(false)

		expect(onDragEnd).not.toHaveBeenCalled()

		await press(grip, code, key)

		expect(onDragEnd).toHaveBeenCalledOnce()

		expect(await press(grip, code, key, true)).toBe(false)

		expect(onDragStart).toHaveBeenCalledOnce()
	})
})
