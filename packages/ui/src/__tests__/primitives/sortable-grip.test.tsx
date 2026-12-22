import type { SyntheticEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ControlScope } from '../../primitives/control/context'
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

	// The trigger of a menu cancels each auto-repeat of a held Space.
	it('keeps the release of a held Space whose repeats are canceled', () => {
		renderUI(
			<SortableGrip
				label="Move Alpha"
				sortable={{ listeners: undefined, dragging: false }}
				onKeyDown={(event) => event.repeat && event.preventDefault()}
			/>,
		)

		const grip = screen.getByRole('button', { name: 'Move Alpha' })

		fireEvent.keyDown(grip, { key: ' ' })

		fireEvent.keyDown(grip, { key: ' ', repeat: true })

		expect(fireEvent.keyUp(grip, { key: ' ' })).toBe(true)
	})
})

describe('the handlers of a SortableGrip', () => {
	it('runs the listener of the drag after the handler of the props, unless that cancels it', () => {
		const onPointerDown = vi.fn()

		const sortable = { listeners: { onPointerDown }, dragging: false }

		const { rerender } = renderUI(<SortableGrip label="Move Alpha" sortable={sortable} />)

		const grip = screen.getByRole('button', { name: 'Move Alpha' })

		fireEvent.pointerDown(grip)

		expect(onPointerDown).toHaveBeenCalledTimes(1)

		rerender(
			<SortableGrip
				label="Move Alpha"
				sortable={sortable}
				onPointerDown={(event) => event.preventDefault()}
			/>,
		)

		fireEvent.pointerDown(grip)

		expect(onPointerDown).toHaveBeenCalledTimes(1)
	})

	it('drops the press and the listener in a locked scope', () => {
		const onClick = vi.fn()

		const onPointerDown = vi.fn()

		renderUI(
			<ControlScope locked>
				<SortableGrip
					label="Move Alpha"
					sortable={{ listeners: { onPointerDown }, dragging: false }}
					onClick={onClick}
				/>
			</ControlScope>,
		)

		const grip = screen.getByRole('button', { name: 'Move Alpha' })

		fireEvent.pointerDown(grip)

		fireEvent.click(grip)

		expect(onPointerDown).not.toHaveBeenCalled()

		expect(onClick).not.toHaveBeenCalled()
	})
})
