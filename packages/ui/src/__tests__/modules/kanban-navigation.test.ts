// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	isNavigationKey,
	liftedStep,
	neighborCard,
} from '../../modules/kanban/engine/kanban-navigation'
import { indexBoard } from '../../primitives/sortable/sortable-board'

type Card = { id: string }

const board = indexBoard(
	[
		{ id: 'a', items: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] },
		{ id: 'b', items: [] },
		{ id: 'c', items: [{ id: 'c1' }] },
	],
	(card: Card) => card.id,
)

describe('neighborCard', () => {
	it.each([
		['the card after it on ArrowDown', 'a1', 'ArrowDown', 'a2'],
		['the card before it on ArrowUp', 'a2', 'ArrowUp', 'a1'],
		['the first card of the column on Home', 'a3', 'Home', 'a1'],
		['the last card of the column on End', 'a1', 'End', 'a3'],
		['the next column with cards on ArrowRight', 'a1', 'ArrowRight', 'c1'],
		['the last row of a shorter column', 'a3', 'ArrowRight', 'c1'],
		['the same row of a longer column on ArrowLeft', 'c1', 'ArrowLeft', 'a1'],
	] as const)('goes to %s', (_name, from, key, expected) => {
		expect(neighborCard(board, from, key)).toBe(expected)
	})

	it.each([
		['before the first card', 'a1', 'ArrowUp'],
		['after the last card', 'a3', 'ArrowDown'],
		['before the first column', 'a1', 'ArrowLeft'],
		['after the last column', 'c1', 'ArrowRight'],
	] as const)('gives null %s', (_name, from, key) => {
		expect(neighborCard(board, from, key)).toBeNull()
	})

	it('gives null for a card that is not on the board', () => {
		expect(neighborCard(board, 'missing', 'ArrowDown')).toBeNull()
	})
})

describe('the keys of the board', () => {
	it('reads the arrows, Home, and End as navigation keys', () => {
		expect(['ArrowUp', 'Home', 'End', 'Tab'].map(isNavigationKey)).toEqual([
			true,
			true,
			true,
			false,
		])
	})

	it('steps a lifted card in the column on Up and Down', () => {
		expect(liftedStep('ArrowUp')).toEqual({ to: 'slot', direction: -1 })

		expect(liftedStep('ArrowDown')).toEqual({ to: 'slot', direction: 1 })
	})

	it('steps a lifted card across the board on Left and Right', () => {
		expect(liftedStep('ArrowLeft')).toEqual({ to: 'column', direction: -1 })

		expect(liftedStep('ArrowRight')).toEqual({ to: 'column', direction: 1 })
	})

	it('steps a lifted card to an end of the column on Home and End', () => {
		expect(liftedStep('Home')).toEqual({ to: 'end', direction: -1 })

		expect(liftedStep('End')).toEqual({ to: 'end', direction: 1 })
	})

	it('gives no step for another key', () => {
		expect(liftedStep('a')).toBeNull()
	})
})
