'use client'

import { useCallback, useRef } from 'react'
import type { Vec } from '../../../plot/coords'
import { samePoint } from '../../../plot/coords'
import type { ChartHoverStore } from './context'
import { useChartHoverStore } from './context'

/** What {@link useChartHoverWriter} gives a pointer layer. @internal */
export type ChartHoverWriter = {
	/** Writes the hover, as {@link ChartHoverStore.set} does, and keeps the point as the own point of the layer. */
	write: ChartHoverStore['set']
	/**
	 * Whether another writer took the hover: it holds a point that this layer did
	 * not write last. Call it in a handler or an effect.
	 */
	isTaken: () => boolean
	/** Clears the hover, unless another writer took it. */
	release: () => void
}

/**
 * The writer of a pointer layer to the shared hover of a chart. The keyboard
 * writes the same hover. A pointer can rest on the plot while the keyboard moves
 * the readout. A scroll, new data, or an unmount must then not touch a readout
 * that the pointer does not hold. The last written point tells the two apart. A
 * pointer event takes the hover back with {@link ChartHoverWriter.write}.
 *
 * @internal
 */
export function useChartHoverWriter(): ChartHoverWriter {
	const store = useChartHoverStore()

	const written = useRef<Vec | null>(null)

	const write = useCallback<ChartHoverStore['set']>(
		(index, point, onData, mark) => {
			written.current = point

			store.set(index, point, onData, mark)
		},
		[store],
	)

	const isTaken = useCallback(() => {
		const { point } = store.get()

		return point !== null && !samePoint(point, written.current)
	}, [store])

	const release = useCallback(() => {
		if (!isTaken()) write(null, null)
	}, [isTaken, write])

	return { write, isTaken, release }
}
