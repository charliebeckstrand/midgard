import { useCallback } from 'react'
import { sameElements } from '../../../utilities/same-elements'
import { boundRange, moveThumb, snapValue } from './range-utilities'
import type { OverlapMode, ThumbIndex } from './types'

/**
 * Returns the shared range setter used by the keyboard and pointer hooks. It
 * snaps a raw thumb value to `step`, clamps it into `[min, max]`, writes it to
 * thumb `index`, and resolves a crossing. `swap` re-sorts the pair, and `clamp`
 * (default) pins the moved thumb to its neighbor. A step that moves no thumb,
 * such as an arrow key at a bound, keeps the last value.
 *
 * @remarks `snapValue` gives the value, so the pointer hook predicts the same
 * value that this setter writes.
 * @internal
 */
export function useRangeUpdate(options: {
	min: number
	max: number
	step: number
	setRange: (fn: (prev: [number, number] | undefined) => [number, number] | undefined) => void
	overlap?: OverlapMode
}) {
	const { min, max, step, setRange, overlap = 'clamp' } = options

	return useCallback(
		(index: ThumbIndex, raw: number) => {
			const snapped = snapValue(raw, min, max, step)

			setRange((prev) => {
				// The thumbs show the bounded range, so the key or the drag moves a
				// value of that range.
				const range = boundRange(prev ?? [min, max], min, max)

				const next = moveThumb(range, index, snapped, overlap)

				// The last value keeps its identity, so the setter reports no change.
				return sameElements(range, next) ? prev : next
			})
		},
		[min, max, step, setRange, overlap],
	)
}
