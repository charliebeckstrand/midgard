import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useResizeObserver } from 'ui/hooks'
import { fittingRows } from '../../utilities/fitting-rows'

/** What {@link useFittingRows} gives. */
type FittingRows = {
	/** The list that holds each row, also those that do not show. Its height is the room, and does not change with the count. */
	list: RefObject<HTMLOListElement | null>
	/** How many rows show. */
	count: number
}

/** The height of the button and the gap over it, in `rem`. It is `--spacing(8)`, as a row with one line. */
const BUTTON = 2

/**
 * How many of `rows` fit in the height of a list, before the first paint and
 * after each change of its size.
 */
export function useFittingRows(rows: number): FittingRows {
	const list = useRef<HTMLOListElement>(null)

	const [count, setCount] = useState(rows)

	const measure = () => {
		if (!list.current) return

		const heights = Array.from(list.current.children, (row) => (row as HTMLElement).offsetHeight)

		const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

		setCount(fittingRows(heights, list.current.clientHeight, BUTTON * rem))
	}

	useLayoutEffect(measure)

	useResizeObserver(list, measure)

	return { list, count }
}
