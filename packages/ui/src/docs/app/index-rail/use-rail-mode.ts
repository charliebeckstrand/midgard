import { useEffect } from 'react'
import { useHydrated } from 'ui/hooks'
import { useStoredChoice } from '../../../hooks/use-stored-choice.ts'
import { readChoice, subscribeChoices } from '../../../utilities/stored-choice.ts'
import { RAIL_CHOICE, type RailMode, retireRailRootClass } from './mode.ts'

/**
 * The stored choice of the rail. The server render and the hydration render
 * have the default rail, without the icons, and the render after hydration
 * applies the stored choice. The root class shows the icons that the choice
 * adds, and hides the parts that the choice removes, until the choice
 * changes, in this tab or in another (`RAIL_RULES`). Then the class goes
 * away, and the render alone shows the choice.
 */
export function useRailMode(): RailMode {
	const [stored] = useStoredChoice(RAIL_CHOICE)

	// The mode decides the markup of the rail, so the hydration render takes the
	// default rail, as the server render does.
	const mode = useHydrated() ? stored : RAIL_CHOICE.fallback

	useEffect(() => {
		// The effect reads the store, not `mode`: in the hydration render, `mode`
		// holds the fallback, which would remove a class that is current.
		const retire = () => retireRailRootClass(document.documentElement, readChoice(RAIL_CHOICE))

		retire()

		return subscribeChoices(retire)
	}, [])

	return mode
}
