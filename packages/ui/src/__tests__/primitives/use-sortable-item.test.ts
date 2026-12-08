import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { act, fireEvent, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { renderUI } from '../helpers'
import { keyboardSensorAttached } from '../helpers/dnd-kit'
import { SortableHarness, lift } from '../helpers/sortable-harness'

function wrapper({ children }: { children: ReactNode }) {
	return createElement(DndContext, null, createElement(SortableContext, { items: ['a'], children }))
}

describe('useSortableItem', () => {
	it('returns the refs and an opacity-1 style while not dragging', () => {
		const { result } = renderHook(() => useSortableItem({ id: 'a' }), { wrapper })

		expect(result.current).toMatchObject({
			setNodeRef: expect.any(Function),
			setActivatorNodeRef: expect.any(Function),
			style: expect.objectContaining({ opacity: 1 }),
			dragging: false,
		})
	})

	it('keeps the style identity while its values hold', () => {
		const { result, rerender } = renderHook(() => useSortableItem({ id: 'a' }), { wrapper })

		// dnd-kit sets the transition on the render after the mount.
		rerender()

		const settled = result.current.style

		rerender()

		expect(result.current.style).toBe(settled)
	})

	it('keeps the reflow transition of dnd-kit for the displaced items', async () => {
		renderUI(createElement(SortableHarness, { ids: ['a', 'b', 'c'] }))

		const grip = screen.getByRole('button', { name: 'a' })

		await lift(grip)

		await act(async () => {
			fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })
		})

		await keyboardSensorAttached()

		const transition = screen.getByTestId('b').style.transition

		await act(async () => {
			fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })
		})

		expect(transition).toContain('transform 200ms')
	})
})
