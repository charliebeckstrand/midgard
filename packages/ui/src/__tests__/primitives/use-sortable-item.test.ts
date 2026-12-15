import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { act, fireEvent, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { IntlProvider } from '../../primitives/intl/intl-provider'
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

	it('speaks the role of the item in the language of the reader', () => {
		const { result } = renderHook(() => useSortableItem({ id: 'a' }), {
			wrapper: ({ children }) =>
				wrapper({
					children: createElement(IntlProvider, {
						locale: 'es',
						catalogs: { es: { 'ui.reorder.sortableRole': 'ordenable' } },
						children,
					}),
				}),
		})

		expect(result.current.attributes['aria-roledescription']).toBe('ordenable')
	})

	it('keeps the style identity while its values hold, and gives the raw transition', () => {
		const { result, rerender } = renderHook(() => useSortableItem({ id: 'a' }), { wrapper })

		// dnd-kit sets the transition on the render after the mount.
		rerender()

		const settled = result.current.style

		rerender()

		expect(result.current.style).toBe(settled)

		expect(result.current.transition).toBe(settled.transition)
	})

	it('hides only the lifted item, and moves a displaced item with no scale on the reflow transition of dnd-kit', async () => {
		const ids = ['a', 'b', 'c']

		// Stacks the rows 40px apart, so dnd-kit gives the displaced row a transform.
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
			this: HTMLElement,
		) {
			const row = ids.indexOf(this.closest('[data-testid]')?.getAttribute('data-testid') ?? '')

			return DOMRect.fromRect({ y: row * 40, width: 200, height: 40 })
		})

		renderUI(createElement(SortableHarness, { ids }))

		const grip = screen.getByRole('button', { name: 'a' })

		await lift(grip)

		await act(async () => {
			fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })
		})

		await keyboardSensorAttached()

		const lifted = screen.getByTestId('a').style.opacity

		const { opacity, transform, transition } = screen.getByTestId('b').style

		await act(async () => {
			fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })
		})

		expect([lifted, opacity]).toEqual(['0', '1'])

		expect(transform).toBe('translate3d(0px, -40px, 0px)')

		expect(transition).toContain('transform 200ms')
	})
})
