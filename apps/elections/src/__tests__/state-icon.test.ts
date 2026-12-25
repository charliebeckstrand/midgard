// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { StateIcon } from '../components/state-icon'
import type { UsState } from '../elections/us-states'
import { US_STATES } from '../elections/us-states'

/** The icon of a state: its box, and the points of its path. */
const drawn = (state: UsState) => {
	const { container } = render(h(StateIcon, { state }))

	const [left = 0, top = 0, width = 0, height = 0] = (
		container.querySelector('svg')?.getAttribute('viewBox') ?? ''
	)
		.split(' ')
		.map(Number)

	const points = (container.querySelector('path')?.getAttribute('d') ?? '')
		.split(/[MLZ]+/)
		.filter((point) => point !== '')
		.map((point) => point.split(',').map(Number))

	return { container, left, top, width, height, points }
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

	it('is hidden from a screen reader, because the name of the state is beside it', () => {
		const [state] = US_STATES

		if (state === undefined) throw new Error('The app has no states.')

		expect(drawn(state).container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
	})
})
