import { expect, it } from 'vitest'
import { createScanGate } from '../../utilities/scan-gate'

const FIRST = '880882162313'

const SECOND = '5099902987613'

it('lets a barcode through once while the camera sees it', () => {
	const pass = createScanGate()

	expect([FIRST, FIRST, null, FIRST].map(pass)).toEqual([FIRST, null, null, null])
})

it('lets the next barcode through at once', () => {
	const pass = createScanGate()

	expect([FIRST, SECOND, FIRST].map(pass)).toEqual([FIRST, SECOND, FIRST])
})

it('lets the same barcode through again after it left the view', () => {
	const pass = createScanGate()

	pass(FIRST)

	for (let read = 0; read < 10; read += 1) pass(null)

	expect(pass(FIRST)).toBe(FIRST)
})

it('counts only the reads in a row that have no barcode', () => {
	const pass = createScanGate()

	pass(FIRST)

	for (const _ of [1, 2]) {
		for (let read = 0; read < 6; read += 1) pass(null)

		expect(pass(FIRST)).toBeNull()
	}
})
