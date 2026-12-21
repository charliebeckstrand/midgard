import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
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

describe('useSortableSensors with a chord', () => {
	it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
		'lifts nothing and keeps the default for Space with %o',
		async (modifier) => {
			const onDragStart = vi.fn()

			renderUI(<SortableHarness ids={['a', 'b']} onDragStart={onDragStart} />)

			let proceeded = false

			await act(async () => {
				proceeded = fireEvent.keyDown(screen.getByRole('button', { name: 'a' }), {
					code: 'Space',
					key: ' ',
					...modifier,
				})
			})

			expect(proceeded).toBe(true)

			expect(onDragStart).not.toHaveBeenCalled()
		},
	)

	it.each([
		// Option+Space types a no-break space on macOS.
		{ code: 'Space', key: '\u00a0' },
		{ code: 'Enter', key: 'Enter' },
		{ code: 'ArrowDown', key: 'ArrowDown' },
	])('keeps the default of Alt+$code on a lifted grip, and does not drop', async (key) => {
		const onDragEnd = vi.fn()

		renderUI(<SortableHarness ids={['a', 'b']} onDragEnd={onDragEnd} />)

		const grip = screen.getByRole('button', { name: 'a' })

		await lift(grip)

		let proceeded = false

		await act(async () => {
			proceeded = fireEvent.keyDown(grip, { ...key, altKey: true })
		})

		expect(proceeded).toBe(true)

		expect(onDragEnd).not.toHaveBeenCalled()

		await press(grip, 'Space', ' ')

		expect(onDragEnd).toHaveBeenCalledOnce()
	})
	it('gives the chords of the grip back to the document after a drop', async () => {
		renderUI(<SortableHarness ids={['a', 'b']} />)

		const grip = screen.getByRole('button', { name: 'a' })

		const onKeyDown = vi.fn()

		document.addEventListener('keydown', onKeyDown)

		onTestFinished(() => document.removeEventListener('keydown', onKeyDown))

		await lift(grip)

		onKeyDown.mockClear()

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter', ctrlKey: true })

		expect(onKeyDown).not.toHaveBeenCalled()

		await press(grip, 'Space', ' ')

		onKeyDown.mockClear()

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter', ctrlKey: true })

		expect(onKeyDown).toHaveBeenCalledOnce()
	})
})
