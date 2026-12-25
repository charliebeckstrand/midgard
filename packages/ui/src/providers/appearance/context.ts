'use client'

import { useMemo } from 'react'
import { createContext } from '../../core/create-context'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import type { DensityLevel } from '../density/context'
import { DENSITY, MOTION, SIDEBAR, SURFACES, THEME } from './appearance-storage'
import type { FocusScope } from './focus-look'
import type { FocusMode, MotionMode, SidebarMode, SurfaceMode, ThemeMode } from './modes'

/** Appearance state and setters that {@link useAppearance} returns. */
export type AppearanceContextValue = {
	theme: ThemeMode
	density: DensityLevel
	motion: MotionMode
	sidebar: SidebarMode
	surfaces: SurfaceMode
	/** The Focus choice: `'default'`, or the value of a preset of the picker. */
	focus: FocusMode | (string & {})
	setTheme: (theme: ThemeMode) => void
	setDensity: (density: DensityLevel) => void
	setMotion: (motion: MotionMode) => void
	setSidebar: (sidebar: SidebarMode) => void
	setSurfaces: (surfaces: SurfaceMode) => void
	setFocus: (focus: FocusMode | (string & {})) => void
}

/**
 * The focus ring of the app, from the `<AppearanceProvider>` that encloses the
 * reader: the look of the choice `'default'` and the options of the Focus
 * picker. The choices are in a store, not in the context, so
 * {@link useAppearance} reads each one itself. `useFocusScope` throws outside an
 * `<AppearanceProvider>`.
 *
 * @internal
 */
export const [AppearanceContext, useFocusScope] = createContext<FocusScope>('Appearance', {
	error: 'useAppearance must be used within <AppearanceProvider>',
})

/**
 * Reads the persisted theme, density, motion, sidebar, surfaces, and Focus, with their
 * setters. Throws outside an `<AppearanceProvider>`. The server render and the
 * hydration render read the defaults, and the stored choices apply in the
 * render after hydration, so a reader can put a choice in the markup.
 */
export function useAppearance(): AppearanceContextValue {
	const { choice } = useFocusScope()

	const [theme, setTheme] = useStoredChoice(THEME)

	const [density, setDensity] = useStoredChoice(DENSITY)

	const [motion, setMotion] = useStoredChoice(MOTION)

	const [sidebar, setSidebar] = useStoredChoice(SIDEBAR)

	const [surfaces, setSurfaces] = useStoredChoice(SURFACES)

	const [focus, setFocus] = useStoredChoice(choice)

	return useMemo(
		() => ({
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			focus,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
			setFocus,
		}),
		[
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			focus,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
			setFocus,
		],
	)
}
