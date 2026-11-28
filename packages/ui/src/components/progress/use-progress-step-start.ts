import { useState } from 'react'

/**
 * The level of the last render. The steps fill from that level to the new
 * level, so the change keeps the level it started from until the next change.
 * This is the pattern of React for a value that follows a prop: the state
 * changes during the render, and no effect runs.
 * @internal
 */
export function useProgressStepStart(level: number): number {
	const [current, setCurrent] = useState(level)

	const [previous, setPrevious] = useState(level)

	if (level !== current) {
		setPrevious(current)
		setCurrent(level)
	}

	return previous
}
