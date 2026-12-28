import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useResizeObserver } from 'ui/hooks'
import { fittingRows } from '../../utilities/fitting-rows'

/** What {@link useFittingRows} gives. */
type FittingRows = {
	/** The list that holds each row, also those that do not show. It is as wide as the cover, and the cover is a square. */
	list: RefObject<HTMLOListElement | null>
	/** How many rows show. */
	count: number
}

/**
 * The height of one line in `rem`, which is `--spacing(8)`. The list has the height of the
 * cover less one line for the heading, and the button and the gap over it take one line.
 */
const LINE = 2

/**
 * How many of `rows` fit beside the cover, before the first paint and after each
 * change of the size of the list. The room comes from the width of the list,
 * because its height changes with the rows that show.
 */
export function useFittingRows(rows: number): FittingRows {
	const list = useRef<HTMLOListElement>(null)

	const [count, setCount] = useState(rows)

	const measure = () => {
		if (!list.current) return

		const heights = Array.from(list.current.children, (row) => (row as HTMLElement).offsetHeight)

		const line = LINE * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

		setCount(fittingRows(heights, list.current.clientWidth - line, line))
	}

	useLayoutEffect(measure)

	useResizeObserver(list, measure)

	return { list, count }
}
