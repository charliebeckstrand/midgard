import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { GridGroupManager } from '../../../modules/grid/grid-group-manager'
import { frames, renderUI, screen, waitFor } from '../../helpers'
import { keyboardSensorAttached, pointerSensorDetached } from '../../helpers/dnd-kit'
import { getCenter } from '../../helpers/geometry/box'
import { drag } from '../helpers/drag'

/**
 * One grip holds the drag of an item and its move menu. The pointer sensor and
 * the keyboard sensor of dnd-kit listen on the grip, and the grip is also the
 * trigger of the menu, so each input must do one thing. The group editor uses
 * both sensors. It runs in a real browser, because the click that ends a drag,
 * and the click that a key makes, come from the browser.
 */

const columns = [
	{ id: 'first', title: 'First' },
	{ id: 'last', title: 'Last' },
	{ id: 'email', title: 'Email' },
]

function Editor() {
	const [order, setOrder] = useState<(string | number)[]>(['first', 'last', 'email'])

	return (
		<GridGroupManager
			groups={[{ id: 'one', title: 'One', columns: [] }]}
			onGroupsChange={() => {}}
			columns={order.flatMap((id) => columns.filter((column) => column.id === id))}
			matches={() => true}
			hidden={new Set()}
			onToggle={() => {}}
			order={order}
			onOrderChange={setOrder}
			reorderable
		/>
	)
}

const grip = (name = 'First') => screen.getByRole('button', { name: `Move ${name}` })

const names = () =>
	screen.getAllByRole('checkbox').map((node) => node.getAttribute('aria-label')?.split(' ').at(-1))

describe('the grip that opens a move menu (real browser)', () => {
	beforeEach(() => {
		renderUI(<Editor />)
	})

	afterEach(pointerSensorDetached)

	it('opens the menu on a press with no drag', async () => {
		await userEvent.click(grip())

		expect(await screen.findByRole('menuitem', { name: 'Move down' })).toBeVisible()

		expect(grip()).toBeExpanded()
	})

	it('opens no menu on the drop of a drag', async () => {
		await userEvent.dragAndDrop(grip(), grip('Email'), { steps: 5 })

		await waitFor(() => expect(names().at(-1)).toBe('First'))

		expect(screen.queryByRole('menu')).toBeNull()
	})

	it('opens the menu on Enter, and lifts nothing', async () => {
		grip().focus()

		await userEvent.keyboard('{Enter}')

		expect(await screen.findByRole('menuitem', { name: 'Move down' })).toBeVisible()

		expect(grip()).not.toHaveAttribute('data-dragging')
	})

	it('lifts, moves, and drops on Space and the arrow keys, and opens no menu', async () => {
		grip().focus()

		await userEvent.keyboard(' ')

		await waitFor(() => expect(grip()).toHaveAttribute('data-dragging'))

		await keyboardSensorAttached()

		await userEvent.keyboard('{ArrowDown}')

		await frames()

		expect(screen.queryByRole('menu')).toBeNull()

		await userEvent.keyboard(' ')

		await waitFor(() => expect(names()[0]).toBe('Last'))

		await waitFor(() => expect(grip()).not.toHaveAttribute('data-dragging'))

		expect(screen.queryByRole('menu')).toBeNull()
	})

	it('drops the lifted item on Tab', async () => {
		grip().focus()

		await userEvent.keyboard(' ')

		await waitFor(() => expect(grip()).toHaveAttribute('data-dragging'))

		await keyboardSensorAttached()

		await userEvent.keyboard('{Tab}')

		await waitFor(() => expect(grip()).not.toHaveAttribute('data-dragging'))
	})

	it('opens no menu on ArrowDown at rest', async () => {
		grip().focus()

		await userEvent.keyboard('{ArrowDown}')

		await frames()

		expect(screen.queryByRole('menu')).toBeNull()
	})

	it('closes an open menu when a drag starts from its grip', async () => {
		await userEvent.click(grip())

		await screen.findByRole('menu')

		const from = getCenter(grip())

		const held = await drag(grip(), from, [{ x: from.x, y: from.y + 20 }])

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		await held.release()
	})

	it.each(['touch', 'pen'])(
		'starts no drag from a %s that slips inside the tap threshold, as a mouse does',
		async (pointerType) => {
			const from = getCenter(grip())

			const slip = [{ x: from.x, y: from.y + 6 }]

			const tap = await drag(grip(), from, slip, { pointerType })

			expect(grip()).not.toHaveAttribute('data-dragging')

			await tap.release()

			const mouse = await drag(grip(), from, slip, { pointerType: 'mouse' })

			await waitFor(() => expect(grip()).toHaveAttribute('data-dragging'))

			await mouse.release()
		},
	)

	it('keeps the open hand on the grip and its icon', () => {
		const icon = grip().querySelector('svg')

		if (!icon) throw new Error('expected an icon')

		expect(getComputedStyle(grip()).cursor).toBe('grab')

		expect(getComputedStyle(icon).cursor).toBe('grab')
	})

	it('names both uses in a tooltip on hover', async () => {
		await userEvent.hover(grip())

		expect(await screen.findByText('Drag to move, press for options')).toBeVisible()
	})
})
