// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createCascadeSelection } from '../../components/column-picker'
import {
	matchesLabel,
	nextRowIndex,
	resolveColumns,
} from '../../components/column-picker/column-picker-utilities'

type Node = { id: string; children?: Node[] }

const ACCOUNT_A: Node = { id: 'a' }

const ACCOUNT_B: Node = { id: 'b' }

const DIVISION: Node = { id: 'd', children: [ACCOUNT_A, ACCOUNT_B] }

const OTHER_DIVISION: Node = { id: 'e', children: [{ id: 'f' }] }

const COMPANY: Node = { id: 'c', children: [DIVISION, OTHER_DIVISION] }

const ROOTS = [COMPANY, { id: 'z' }]

const options = { getKey: (node: Node) => node.id, getChildren: (node: Node) => node.children }

const select = (...keys: string[]) => createCascadeSelection(ROOTS, new Set(keys), options)

describe('createCascadeSelection', () => {
	it('reports a selected node and everything under it as checked', () => {
		const selection = select('d')

		expect(selection.getState(DIVISION)).toBe('checked')

		expect(selection.getState(ACCOUNT_A)).toBe('checked')
	})

	it('reports every ancestor of a selected node as indeterminate', () => {
		const selection = select('a')

		expect(selection.getState(DIVISION)).toBe('indeterminate')

		expect(selection.getState(COMPANY)).toBe('indeterminate')

		expect(selection.getState(OTHER_DIVISION)).toBe('unchecked')
	})

	it('drops the keys a newly checked node covers', () => {
		expect([...select('a', 'f').toggle(COMPANY, true)]).toEqual(['c'])
	})

	it('drops a node and every selected descendant when unchecked', () => {
		expect([...select('a', 'z').toggle(COMPANY, false)]).toEqual(['z'])
	})

	it('unchecks a covered node by selecting each node beside its path in place of the selected ancestor', () => {
		const next = select('c', 'z').toggle(ACCOUNT_A, false)

		expect([...next].sort()).toEqual(['b', 'e', 'z'])

		const selection = createCascadeSelection(ROOTS, next, options)

		expect(selection.getState(COMPANY)).toBe('indeterminate')

		expect(selection.getState(DIVISION)).toBe('indeterminate')

		expect(selection.getState(ACCOUNT_A)).toBe('unchecked')
	})

	it('leaves a covered node checked when it is checked again', () => {
		expect([...select('c').toggle(ACCOUNT_A, true)]).toEqual(['c'])
	})

	it('selects a parent in place of its children when each loaded child is selected', () => {
		expect([...select('b', 'e').toggle(ACCOUNT_A, true)]).toEqual(['c'])
	})

	it('restores the selected ancestor when a covered node is unchecked and checked again', () => {
		const unchecked = select('c').toggle(ACCOUNT_A, false)

		expect([...createCascadeSelection(ROOTS, unchecked, options).toggle(ACCOUNT_A, true)]).toEqual([
			'c',
		])
	})

	it('selects each parent up the tree when a batch fills it', () => {
		expect([...select('e').toggleMany([ACCOUNT_A, ACCOUNT_B], true)]).toEqual(['c'])
	})

	it('unselects the parent when every child of a selected parent is unchecked', () => {
		expect([...select('d').toggleMany([ACCOUNT_A, ACCOUNT_B], false)]).toEqual([])
	})

	it('toggles several nodes at once without mutating the original set', () => {
		const selected = new Set(['z'])

		const next = createCascadeSelection(ROOTS, selected, options).toggleMany(
			[ACCOUNT_A, ACCOUNT_B],
			true,
		)

		expect([...next].sort()).toEqual(['d', 'z'])

		expect([...selected]).toEqual(['z'])
	})

	it('keeps only the parent when a batch holds a parent and its child, in either order', () => {
		const empty = createCascadeSelection(ROOTS, new Set(), options)

		expect([...empty.toggleMany([DIVISION, ACCOUNT_A], true)]).toEqual(['d'])

		expect([...empty.toggleMany([ACCOUNT_A, DIVISION], true)]).toEqual(['d'])
	})

	it('unchecks a parent and its covered child the same in either order', () => {
		const company = select('c')

		expect([...company.toggleMany([DIVISION, ACCOUNT_A], false)]).toEqual(['e'])

		expect([...company.toggleMany([ACCOUNT_A, DIVISION], false)]).toEqual(['e'])
	})
})

describe('matchesLabel', () => {
	it('matches a part of the label without case or accents on either side', () => {
		expect(matchesLabel('Café Noir', 'CAFE')).toBe(true)

		expect(matchesLabel('cafe noir', 'Café')).toBe(true)

		expect(matchesLabel('Café Noir', 'tea')).toBe(false)
	})
})

describe('nextRowIndex', () => {
	it.each([
		['ArrowDown', 2, 3],
		['ArrowUp', 2, 1],
		['Home', 2, 0],
		['End', 2, 9],
		['PageDown', 2, 6],
		['PageUp', 2, 0],
		['ArrowDown', 9, 9],
		['PageDown', 7, 9],
		['a', 2, null],
	])('%s from row %i lands on row %s', (key, from, to) => {
		expect(nextRowIndex(key, from, 9, 4)).toBe(to)
	})
})

describe('resolveColumns', () => {
	const base = {
		levelCount: 3,
		items: ROOTS,
		getKey: options.getKey,
		getChildren: (node: Node) => node.children,
		openable: (node: Node, level: number) => level < 2 && node.children !== undefined,
	}

	it('lists the children of each opened row in the next column', () => {
		const columns = resolveColumns({ ...base, path: ['c', 'd'] })

		expect(columns.map((column) => column.items?.map((node) => node.id))).toEqual([
			['c', 'z'],
			['d', 'e'],
			['a', 'b'],
		])

		expect(columns.map((column) => column.viewedKey)).toEqual(['c', 'd', undefined])
	})

	it('stops at a key that no longer resolves', () => {
		const columns = resolveColumns({ ...base, path: ['gone', 'd'] })

		expect(columns.map((column) => column.awaitingParent)).toEqual([false, true, true])

		expect(columns[0]?.viewedKey).toBeUndefined()
	})
})
