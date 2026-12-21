'use client'

import type { KeyboardEvent } from 'react'
import { useCallback } from 'react'
import { logicalArrowKey } from '../../../hooks/a11y/logical-arrow'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { hasBrowserModifier } from '../../../utilities/modifier-keys'
import { crossesOtherThumb, snapValue } from './range-utilities'
import type { OverlapMode, ThumbButtonRefs, ThumbIndex } from './types'
import { useRangeUpdate } from './use-range-update'

/**
 * Raw value for an arrow / page / home / end key, or null when the key is not a
 * range key. `key` is the logical key, so `ArrowRight` always steps up.
 *
 * @internal
 */
function rangeKeyValue(
	key: string,
	index: ThumbIndex,
	current: [number, number],
	step: number,
	min: number,
	max: number,
): number | null {
	switch (key) {
		case 'ArrowRight':
		case 'ArrowUp':
			return current[index] + step
		case 'ArrowLeft':
		case 'ArrowDown':
			return current[index] - step
		// APG slider pattern: Page keys take a large step.
		case 'PageUp':
			return current[index] + step * 10
		case 'PageDown':
			return current[index] - step * 10
		case 'Home':
			return min
		case 'End':
			return max
		default:
			return null
	}
}

/**
 * Keyboard control for a range slider's two thumbs. Arrows, Page, Home, and End
 * move the thumb by `step`, snapped and clamped. In `swap` overlap, focus
 * follows a thumb that crosses past its partner.
 *
 * The track mirrors in a right-to-left layout, so the horizontal arrows mirror
 * too, as on a native range input. There, `ArrowLeft` steps up and `ArrowRight`
 * steps down. `ArrowUp` and `ArrowDown` do not change.
 *
 * A key with Ctrl, Meta, or Alt is for the browser, such as its history, so it
 * moves no thumb and keeps its default.
 *
 * @returns A factory `(index) => onKeyDown` for the thumb at `index`.
 */
export function useRangeKeyboard(options: {
	min: number
	max: number
	step: number
	current: [number, number]
	setRange: (fn: (prev: [number, number] | undefined) => [number, number] | undefined) => void
	overlap: OverlapMode
	thumbRefs: ThumbButtonRefs
}) {
	const { min, max, step, current, setRange, overlap, thumbRefs } = options

	const update = useRangeUpdate({ min, max, step, setRange, overlap })

	return useCallback(
		(index: ThumbIndex) => (event: KeyboardEvent) => {
			if (hasBrowserModifier(event)) return

			const key = logicalArrowKey(event.key, event.currentTarget)

			const raw = rangeKeyValue(key, index, current, step, min, max)

			if (raw === null) return

			event.preventDefault()

			// In swap mode, a cross-thumb key flips the value's index; focus
			// follows to the button that now holds the moving value.
			if (overlap === 'swap' && crossesOtherThumb(index, snapValue(raw, min, max, step), current)) {
				focusFromInput(thumbRefs[index === 0 ? 1 : 0].current)
			}

			update(index, raw)
		},
		[current, step, min, max, update, overlap, thumbRefs],
	)
}
