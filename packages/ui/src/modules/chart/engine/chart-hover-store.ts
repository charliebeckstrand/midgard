import { samePoint } from '../../../plot/coords'
import { createValueStore } from '../../../utilities/emitter'
import type { ChartHoverState, ChartHoverStore } from './context'

/**
 * A new {@link ChartHoverStore}, at rest.
 *
 * @remarks A write that changes nothing calls no listener, so the repeated
 * clears of a scroll cost no render.
 * @internal
 */
export function createChartHoverStore(): ChartHoverStore {
	const { get, set, subscribe } = createValueStore<ChartHoverState>(
		{ index: null, point: null, onData: false },
		(a, b) => a.index === b.index && a.onData === b.onData && samePoint(a.point, b.point),
	)

	return { get, set: (index, point, onData = true) => set({ index, point, onData }), subscribe }
}
