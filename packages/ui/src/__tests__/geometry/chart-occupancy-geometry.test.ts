// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	EMPTY_PLOT,
	LABEL_RULES,
	findLines,
	findOccupants,
	occupy,
	plotOccupancy,
} from '../../modules/chart/engine/chart-geometry/occupancy'

/**
 * The list of the things in a cartesian plot, and the rules of the kinds of
 * text. Each placer reads the list in its own test.
 */

const BOX = { x0: 0, x1: 10, y0: 0, y1: 10 }

const LINE = {
	points: [
		{ x: 0, y: 0 },
		{ x: 10, y: 10 },
	],
	smooth: false,
}

describe('plotOccupancy', () => {
	it('holds the marks, each point and each rule as a box with no size, and the line runs apart', () => {
		const space = plotOccupancy({
			occupants: [{ kind: 'bar', ...BOX }],
			points: [{ x: 4, y: 6 }],
			lines: [LINE],
			rules: [{ x0: 0, x1: 100, y0: 20, y1: 20 }],
		})

		expect(space.occupants).toEqual([
			{ kind: 'bar', ...BOX },
			{ kind: 'point', x0: 4, x1: 4, y0: 6, y1: 6 },
			{ kind: 'rule', x0: 0, x1: 100, y0: 20, y1: 20 },
		])

		expect(space.lines).toEqual([LINE])
	})
})

describe('occupy', () => {
	it('adds each box as a thing of the kind, and keeps the list it reads', () => {
		const space = occupy(EMPTY_PLOT, 'callout', [BOX])

		expect(space.occupants).toEqual([{ kind: 'callout', ...BOX }])

		expect(EMPTY_PLOT.occupants).toEqual([])
	})

	it('gives back the same list for no box', () => {
		expect(occupy(EMPTY_PLOT, 'callout', [])).toBe(EMPTY_PLOT)
	})
})

describe('findOccupants and findLines', () => {
	const space = plotOccupancy({
		occupants: [
			{ kind: 'bar', ...BOX },
			{ kind: 'bar-value', datum: 2, ...BOX },
		],
		lines: [LINE],
	})

	it('give the things of the named kinds only', () => {
		expect(findOccupants(space, ['bar-value'])).toEqual([{ kind: 'bar-value', datum: 2, ...BOX }])

		expect(findLines(space, ['bar'])).toEqual([])

		expect(findLines(space, ['line'])).toEqual([LINE])
	})
})

describe('LABEL_RULES', () => {
	it('names what each kind of text keeps off', () => {
		expect(LABEL_RULES).toEqual({
			'bar-value': { keepsOff: [] },
			callout: { keepsOff: ['bar', 'bar-value', 'point', 'line', 'rule'] },
			'reference-label': {
				keepsOff: ['callout', 'bar-value'],
				prefersOff: ['bar', 'point', 'line'],
			},
			'point-label': { keepsOff: ['bar-value', 'reference-label', 'callout'] },
		})
	})

	it('names no kind of text that places later than the kind that keeps off it', () => {
		const order = ['bar-value', 'callout', 'reference-label', 'point-label'] as const

		for (const [index, kind] of order.entries()) {
			const rule = LABEL_RULES[kind]

			const named = [...rule.keepsOff, ...('prefersOff' in rule ? rule.prefersOff : [])]

			const later = order.slice(index)

			expect(named.filter((other) => (later as readonly string[]).includes(other))).toEqual([])
		}
	})
})
