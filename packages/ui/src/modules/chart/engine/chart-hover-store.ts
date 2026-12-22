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
		{ index: null, point: null, onData: false, mark: null },
		(a, b) =>
			a.index === b.index &&
			a.onData === b.onData &&
			samePoint(a.point, b.point) &&
			a.mark?.series === b.mark?.series &&
			a.mark?.datum === b.mark?.datum,
	)

	return {
		get,
		set: (index, point, onData = true, mark = null) => set({ index, point, onData, mark }),
		subscribe,
	}
}
