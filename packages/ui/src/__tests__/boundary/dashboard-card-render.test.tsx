import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { k } from '../../recipes/kata/dashboard'
import { fireEvent, renderUI, screen, tick } from '../helpers'
import {
	SALES_LAYOUT,
	SalesBoard,
	carryTile,
	settlePointerDrags,
	stubCanvasWidth,
} from '../helpers/dashboard-board'
import { pointerSensorDetached } from '../helpers/dnd-kit'
import '../setup/lazy-modules'

/**
 * A pickup, a cancel, or a drop renders only the card of the tile that moves.
 *
 * Each render of a card calls the unit of the dashboard once with the drag flag
 * of its tile. The count needs a module mock, so this suite sits in `boundary/`.
 */
vi.mock('../../recipes/kata/dashboard', async (importActual) => {
	const actual = await importActual<typeof import('../../recipes/kata/dashboard')>()

	return { ...actual, k: Object.assign(vi.fn(actual.k), actual.k) }
})

stubCanvasWidth()

settlePointerDrags()

describe('dashboard card renders', () => {
	it('renders no card of a tile that a pickup, a cancel, or a drop does not move', async () => {
		const onValueChange = vi.fn()

		renderUI(<SalesBoard editing layout={{ defaultValue: SALES_LAYOUT, onValueChange }} />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		// Each render of a card calls the unit once with the drag flag of its tile,
		// and no other part passes that flag.
		const cards = vi.mocked(k)

		cards.mockClear()

		const flags = () =>
			cards.mock.calls.flatMap(([variants]) =>
				variants && 'dragging' in variants ? [variants.dragging] : [],
			)

		// A pickup changes the dnd-kit context, which each tile reads.
		carryTile(grip)

		expect(flags()).toEqual([true])

		cards.mockClear()

		// Escape cancels the drag.
		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(flags()).toEqual([false])

		await pointerSensorDetached()

		const carry = carryTile(grip)

		// Twelve columns to the right, Revenue covers the cell of Traffic.
		carry.move('ArrowRight', 12)

		cards.mockClear()

		// The drop commits a reorder with Traffic.
		carry.drop()

		await act(tick)

		expect(onValueChange).toHaveBeenCalledTimes(1)

		expect(flags()).toEqual([false])
	})
})
