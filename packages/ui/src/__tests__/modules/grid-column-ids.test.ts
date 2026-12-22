// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { declaredCell, declaredColumnIds } from '../../modules/grid/engine/grid-column/ids'

const columns = [{ id: 1 }, { id: 2 }, { id: 'name' }]

describe('declaredColumnIds', () => {
	it('gives each id as its column declares it, and keeps an id that names no column', () => {
		expect(declaredColumnIds(['2', 'name', 'gone', 1], columns)).toEqual([2, 'name', 'gone', 1])
	})

	it('drops a second id of one column', () => {
		expect(declaredColumnIds(['1', 1, 2], columns)).toEqual([1, 2])
	})

	it('gives the same list back when it holds each id in that form', () => {
		const ids = [2, 'name', 1]

		expect(declaredColumnIds(ids, columns)).toBe(ids)
	})
})

describe('declaredCell', () => {
	it('gives the id of the column as the column declares it', () => {
		expect(declaredCell({ rowKey: 5, columnId: '1' }, columns)).toEqual({ rowKey: 5, columnId: 1 })
	})

	it('gives the same cell back when it holds that id, or names no column', () => {
		const held = { rowKey: 5, columnId: 1 }

		const gone = { rowKey: 5, columnId: 'gone' }

		expect(declaredCell(held, columns)).toBe(held)

		expect(declaredCell(gone, columns)).toBe(gone)

		expect(declaredCell(null, columns)).toBeNull()
	})
})
