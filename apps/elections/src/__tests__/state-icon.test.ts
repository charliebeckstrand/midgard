// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { StateIcon } from '../components/state-icon'
import type { UsState } from '../elections/us-states'
import { US_STATES, stateOfKey } from '../elections/us-states'

/** The icon of a state: its box, the points of its path, and the count of its parts. */
const drawn = (state: UsState) => {
	const { container } = render(h(StateIcon, { state }))

	const [left = 0, top = 0, width = 0, height = 0] = (
		container.querySelector('svg')?.getAttribute('viewBox') ?? ''
	)
		.split(' ')
		.map(Number)

	const path = container.querySelector('path')?.getAttribute('d') ?? ''

	const points = path
		.split(/[MLZ]+/)
		.filter((point) => point !== '')
		.map((point) => point.split(',').map(Number))

	return { container, left, top, width, height, points, parts: path.split('M').length - 1 }
}

describe('StateIcon', () => {
	it.each(US_STATES)('draws $name to the edges of its box', (state) => {
		const { left, top, width, height, points } = drawn(state)

		const xs = points.map(([x = Number.NaN]) => x)

		const ys = points.map(([, y = Number.NaN]) => y)

		expect(width).toBeGreaterThan(0)

		expect(height).toBeGreaterThan(0)

		expect(Math.min(...xs)).toBe(left)

		expect(Math.min(...ys)).toBe(top)

		expect(Math.max(...xs)).toBeCloseTo(left + width)

		expect(Math.max(...ys)).toBeCloseTo(top + height)
	})

	// Each part under the smallest share of the largest part is out, so a chain of
	// small islands does not make the state small in its box.
	it.each([
		['ak', 'the mainland of Alaska with no Aleutian Islands', 1],
		['hi', 'the larger islands of Hawaii', 7],
		['va', 'Virginia with its Eastern Shore', 2],
		['mi', 'the two peninsulas of Michigan', 2],
	])('draws for %s %s', (key, _what, parts) => {
		const state = stateOfKey(key)

		if (state === undefined) throw new Error(`The app has no state ${key}.`)

		expect(drawn(state).parts).toBe(parts)
	})

	it('is hidden from a screen reader, because the name of the state is beside it', () => {
		const [state] = US_STATES

		if (state === undefined) throw new Error('The app has no states.')

		expect(drawn(state).container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
	})
})
