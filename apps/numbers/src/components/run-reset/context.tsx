'use client'

import type { ReactNode, RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { createContext } from 'ui/core'

/** The Reset of the board of the page, with the mode of its run. */
type RunReset = {
	/** The mode of the run: against the CPU, or solo. */
	vsCpu: boolean
	/** Starts the next run, as the Reset button of the board does. */
	reset: () => void
}

const [RunResetContext, useRunResetRef] = createContext<RefObject<RunReset | null> | null>(
	'RunReset',
	{ default: null },
)

/** Props for {@link RunResetProvider}. */
export type RunResetProviderProps = {
	children: ReactNode
}

/**
 * Gives the Reset of the board to the header of the page. A link of the header
 * to the mode of the page starts the next run in that mode, so it goes through
 * the Reset of the board ({@link useRunReset}). The Reset asks the reader to
 * confirm while the run goes on with a placed number, and it counts that run.
 */
export function RunResetProvider({ children }: RunResetProviderProps) {
	const ref = useRef<RunReset | null>(null)

	return <RunResetContext value={ref}>{children}</RunResetContext>
}

/**
 * Gives the Reset of the board to the {@link RunResetProvider}. The board
 * gives it at each commit, so the provider holds the Reset of the shown run.
 * Cache Components holds a route that the reader leaves, and the held board
 * takes its Reset back.
 */
export function useProvideRunReset(vsCpu: boolean, reset: () => void) {
	const ref = useRunResetRef()

	useEffect(() => {
		if (!ref) return

		ref.current = { vsCpu, reset }

		return () => {
			ref.current = null
		}
	})
}

/**
 * Gives a function that starts the next run through the Reset of the board,
 * when the board plays in the mode `vsCpu`. The function returns `false` when
 * no board of that mode is on the page, and the caller then goes to a new seed.
 */
export function useRunReset() {
	const ref = useRunResetRef()

	return (vsCpu: boolean) => {
		const board = ref?.current

		if (!board || board.vsCpu !== vsCpu) return false

		board.reset()

		return true
	}
}
