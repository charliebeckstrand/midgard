import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useResizeObserver } from 'ui/hooks'
import { fittingRows } from '../../utilities/fitting-rows'

/** What {@link useFittingRows} gives. */
type FittingRows = {
	/** The list that holds each row, also those that do not show. Its height is the room, less one line for the button. */
	list: RefObject<HTMLOListElement | null>
	/** How many rows show. */
	count: number
}

/** How many of `rows` fit in the height of a list, before the first paint and after each change of its size. */
export function useFittingRows(rows: number): FittingRows {
	const list = useRef<HTMLOListElement>(null)

	const [count, setCount] = useState(rows)

	const measure = () => {
		if (!list.current) return

		const heights = Array.from(list.current.children, (row) => (row as HTMLElement).offsetHeight)

		// The button has taken its line from the height of the list, so the line goes back first.
		const button = count < rows ? Math.min(...heights) : 0

		setCount(fittingRows(heights, list.current.clientHeight + button))
	}

	useLayoutEffect(measure)

	useResizeObserver(list, measure)

	return { list, count }
}
