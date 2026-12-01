import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLandedHidden } from '../../modules/chart/engine/use-chart-landed-hidden'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { stubMatchMedia } from '../helpers'

/** The props of the hook under test. */
type Props = { hidden: ReadonlySet<number>; animate?: boolean; generation?: string }

const NONE: ReadonlySet<number> = new Set()

function mount(props: Partial<Props> = {}) {
	return renderHook(
		({ hidden, animate, generation }: Props) => useLandedHidden(hidden, animate, generation),
		{ initialProps: { hidden: NONE, animate: true, generation: 'a', ...props } },
	)
}

/** The members of a set, sorted, for an order-free compare. */
const members = (set: ReadonlySet<number>) => [...set].sort()

/**
 * The layout hold of a legend toggle, apart from any marks. A layer of marks
 * lands the exits of its series through `land`. No clock ends a hold.
 */
describe('useLandedHidden', () => {
	it('holds a hidden series until its layer lands it', () => {
		const { result, rerender } = mount()

		rerender({ hidden: new Set([1]), animate: true, generation: 'a' })

		expect(members(result.current.landed)).toEqual([])

		act(() => result.current.land([0, 1, 2]))

		expect(members(result.current.landed)).toEqual([1])
	})

	it('lands only the series of the layer that calls it', () => {
		const { result, rerender } = mount()

		// A bar series (0) and then a line series (2) of a combo chart.
		rerender({ hidden: new Set([0]), animate: true, generation: 'a' })

		rerender({ hidden: new Set([0, 2]), animate: true, generation: 'a' })

		// The bar layer draws 0 and 1.
		act(() => result.current.land([0, 1]))

		expect(members(result.current.landed)).toEqual([0])

		// The line layer draws 2.
		act(() => result.current.land([2]))

		expect(members(result.current.landed)).toEqual([0, 2])
	})

	it('lays out a show at once, and keeps the hold of each other series', () => {
		const { result, rerender } = mount()

		rerender({ hidden: new Set([0, 1]), animate: true, generation: 'a' })

		rerender({ hidden: new Set([1]), animate: true, generation: 'a' })

		// 0 is back in the layout, and 1 still plays its exit.
		expect(members(result.current.landed)).toEqual([])

		act(() => result.current.land([0, 1]))

		expect(members(result.current.landed)).toEqual([1])
	})

	it('ends each hold on a new generation', () => {
		const { result, rerender } = mount()

		rerender({ hidden: new Set([1]), animate: true, generation: 'a' })

		rerender({ hidden: new Set([1]), animate: true, generation: 'b' })

		expect(members(result.current.landed)).toEqual([1])
	})

	it('lays out at once on a static chart', () => {
		const hidden = new Set([1])

		const { result, rerender } = mount({ animate: false })

		rerender({ hidden, animate: false, generation: 'a' })

		// The hidden set itself, so a static toggle copies nothing.
		expect(result.current.landed).toBe(hidden)
	})

	it('lays out at once under a reduced-motion preference', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const { result, rerender } = mount()

		rerender({ hidden: new Set([1]), animate: true, generation: 'a' })

		expect(members(result.current.landed)).toEqual([1])
	})

	it('keeps one identity for land', () => {
		const { result, rerender } = mount()

		const { land } = result.current

		rerender({ hidden: new Set([1]), animate: true, generation: 'a' })

		expect(result.current.land).toBe(land)
	})
})
