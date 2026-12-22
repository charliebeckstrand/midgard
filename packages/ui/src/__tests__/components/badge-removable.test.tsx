import { describe, expect, it, vi } from 'vitest'
import { BadgeRemovable } from '../../components/badge'
import { ControlScope } from '../../primitives/control/context'
import { act, fireEvent, renderUI, screen } from '../helpers'

describe('BadgeRemovable', () => {
	it.each(['Delete', 'Backspace'])('removes the chip on %s', (key) => {
		const onRemove = vi.fn()

		renderUI(<BadgeRemovable label="react" onRemove={onRemove} />)

		fireEvent.keyDown(screen.getByRole('button', { name: 'Remove react' }), { key })

		expect(onRemove).toHaveBeenCalledOnce()
	})

	// The disabled button can hold the focus, so a key can reach it.
	it.each(['Delete', 'Backspace'])('ignores %s while disabled', (key) => {
		const onRemove = vi.fn()

		renderUI(<BadgeRemovable label="react" onRemove={onRemove} disabled />)

		const button = screen.getByRole('button', { name: 'Remove react' })

		act(() => button.focus())

		fireEvent.keyDown(button, { key })

		expect(button).toHaveFocus()

		expect(onRemove).not.toHaveBeenCalled()
	})

	it.each(['Delete', 'Backspace'])('ignores %s in a locked scope', (key) => {
		const onRemove = vi.fn()

		renderUI(
			<ControlScope locked>
				<BadgeRemovable label="react" onRemove={onRemove} />
			</ControlScope>,
		)

		fireEvent.keyDown(screen.getByRole('button', { name: 'Remove react' }), { key })

		expect(onRemove).not.toHaveBeenCalled()
	})

	it.each(['ctrlKey', 'metaKey', 'altKey'])(
		'leaves a removal key with %s to the browser',
		(mod) => {
			const onRemove = vi.fn()

			renderUI(<BadgeRemovable label="react" onRemove={onRemove} />)

			const button = screen.getByRole('button', { name: 'Remove react' })

			// `fireEvent` gives false when a handler cancels the default action.
			expect(fireEvent.keyDown(button, { key: 'Delete', [mod]: true })).toBe(true)

			expect(onRemove).not.toHaveBeenCalled()
		},
	)
})
