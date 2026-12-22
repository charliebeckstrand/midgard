import type { SyntheticEvent } from 'react'
import { describe, expect, it } from 'vitest'
import { SortableGrip } from '../../primitives/sortable/sortable-grip'
import { fireEvent, renderUI, screen } from '../helpers'

/**
 * Firefox can press a button on the release of a Space whose keydown was
 * canceled. The grip cancels the release of each Space that the drag takes, so
 * that Space does not also open the move menu of the grip.
 */
describe('the Space of a SortableGrip', () => {
	const lift = { onKeyDown: (event: SyntheticEvent) => event.preventDefault() }

	/** Presses Space on the grip. Returns whether the release still presses the button. */
	const pressSpace = (dragging: boolean, listeners?: typeof lift) => {
		renderUI(<SortableGrip label="Move Alpha" sortable={{ listeners, dragging }} />)

		const grip = screen.getByRole('button', { name: 'Move Alpha' })

		fireEvent.keyDown(grip, { key: ' ' })

		return fireEvent.keyUp(grip, { key: ' ' })
	}

	it('presses nothing on the release of the Space that lifts', () => {
		expect(pressSpace(false, lift)).toBe(false)
	})

	// dnd-kit cancels the Space of a drop on the document, so the grip sees a
	// keydown that nothing canceled yet.
	it('presses nothing on the release of the Space that drops', () => {
		expect(pressSpace(true)).toBe(false)
	})

	it('keeps the release of a Space that lifts nothing', () => {
		expect(pressSpace(false)).toBe(true)
	})
})
