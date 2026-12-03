// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createCascadeSelection } from '../../components/column-picker'
import {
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

		expect(selection.isCovered(ACCOUNT_A)).toBe(true)

		expect(selection.isCovered(DIVISION)).toBe(false)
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

	it('leaves a covered node alone', () => {
		expect([...select('c').toggle(ACCOUNT_A, false)]).toEqual(['c'])
	})

	it('toggles several nodes at once without mutating the original set', () => {
		const selected = new Set(['a'])

		const next = createCascadeSelection(ROOTS, selected, options).toggleMany(
			[DIVISION, OTHER_DIVISION],
			true,
		)

		expect([...next].sort()).toEqual(['d', 'e'])

		expect([...selected]).toEqual(['a'])
	})

	it('keeps only the parent when a batch holds a parent and its child, in either order', () => {
		const empty = createCascadeSelection(ROOTS, new Set(), options)

		expect([...empty.toggleMany([DIVISION, ACCOUNT_A], true)]).toEqual(['d'])

		expect([...empty.toggleMany([ACCOUNT_A, DIVISION], true)]).toEqual(['d'])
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
	])('%s from row %i lands on row %i', (key, from, to) => {
		expect(nextRowIndex(key, from, 9, 4)).toBe(to)
	})

	it('clamps at the last row and ignores other keys', () => {
		expect(nextRowIndex('ArrowDown', 9, 9, 4)).toBe(9)

		expect(nextRowIndex('a', 2, 9, 4)).toBeNull()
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
