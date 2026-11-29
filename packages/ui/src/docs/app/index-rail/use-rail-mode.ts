import { useState } from 'react'
import { useHydrated } from 'ui/hooks'
import { useStoredChoice } from '../../../hooks/use-stored-choice.ts'
import { RAIL_CHOICE, type RailMode } from './mode.ts'

/**
 * The stored choice of the rail, and whether the root class no longer
 * decides it (`RAIL_RULES`). The server render and the hydration render have
 * the whole rail, and the render after hydration applies the stored choice.
 *
 * The root class stays in control while the choice is the one that the page
 * loaded with. Thus with "Icons", the letters that leave in the render after
 * hydration stay hidden while their exit runs, and the icons do not move.
 * When the reader changes the choice, in this tab or in another, the root
 * class is stale, so the rail is live from then on, and the change animates.
 */
export function useRailMode(): { mode: RailMode; live: boolean } {
	const [mode] = useStoredChoice(RAIL_CHOICE)

	const hydrated = useHydrated()

	// The choice that the first render after hydration applies.
	const [loaded, setLoaded] = useState<RailMode | undefined>(undefined)

	if (hydrated && loaded === undefined) setLoaded(mode)

	const [live, setLive] = useState(false)

	if (!live && loaded !== undefined && mode !== loaded) setLive(true)

	return { mode, live }
}
