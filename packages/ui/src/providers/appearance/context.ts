'use client'

import { useMemo } from 'react'
import { createContext } from '../../core/create-context'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import type { DensityLevel } from '../density/context'
import { DENSITY, MARK_MOTION, MOTION, SIDEBAR, SURFACES, THEME } from './appearance-storage'
import type { FocusScope } from './focus-look'
import type {
	FocusMode,
	MarkMotionMode,
	MotionMode,
	SidebarMode,
	SurfaceMode,
	ThemeMode,
} from './modes'

/** Appearance state and setters that {@link useAppearance} returns. */
export type AppearanceContextValue = {
	theme: ThemeMode
	density: DensityLevel
	motion: MotionMode
	sidebar: SidebarMode
	surfaces: SurfaceMode
	markMotion: MarkMotionMode
	/** The Focus choice: `'default'`, or the value of a preset of the picker. */
	focus: FocusMode | (string & {})
	setTheme: (theme: ThemeMode) => void
	setDensity: (density: DensityLevel) => void
	setMotion: (motion: MotionMode) => void
	setSidebar: (sidebar: SidebarMode) => void
	setSurfaces: (surfaces: SurfaceMode) => void
	setMarkMotion: (markMotion: MarkMotionMode) => void
	setFocus: (focus: FocusMode | (string & {})) => void
}

/** The scope of an `<AppearanceProvider>`: the limits that the app sets on the choices. */
type AppearanceScope = {
	/** The most Mark motion of the app, from the `mark` prop. */
	markLimit: MarkMotionMode
	/** The focus ring of the app, from the `focus` of the `mark` prop. */
	focus: FocusScope
}

const appearance = createContext<AppearanceScope>('Appearance', {
	error: 'useAppearance must be used within <AppearanceProvider>',
})

/**
 * The scope of the `<AppearanceProvider>` that encloses the reader. The choices
 * are in a store, not in the context, so {@link useAppearance} reads each one
 * itself.
 */
export const AppearanceContext = appearance[0]

const useAppearanceScope = appearance[1]

/**
 * Reads the most Mark motion of the app. A picker uses it to offer only the
 * choices that have an effect. Throws outside an `<AppearanceProvider>`.
 *
 * @internal
 */
export function useMarkMotionLimit(): MarkMotionMode {
	return useAppearanceScope().markLimit
}

/**
 * Reads the focus ring of the app: the look of the choice `'default'` and the
 * options of the Focus picker. Throws outside an `<AppearanceProvider>`.
 *
 * @internal
 */
export function useFocusScope(): FocusScope {
	return useAppearanceScope().focus
}

/**
 * Reads the persisted theme, density, motion, sidebar, surfaces, Mark motion, and Focus, with their
 * setters. Throws outside an `<AppearanceProvider>`. The server render and the
 * hydration render read the defaults, and the stored choices apply in the
 * render after hydration, so a reader can put a choice in the markup.
 */
export function useAppearance(): AppearanceContextValue {
	const scope = useAppearanceScope()

	const [theme, setTheme] = useStoredChoice(THEME)

	const [density, setDensity] = useStoredChoice(DENSITY)

	const [motion, setMotion] = useStoredChoice(MOTION)

	const [sidebar, setSidebar] = useStoredChoice(SIDEBAR)

	const [surfaces, setSurfaces] = useStoredChoice(SURFACES)

	const [markMotion, setMarkMotion] = useStoredChoice(MARK_MOTION)

	const [focus, setFocus] = useStoredChoice(scope.focus.choice)

	return useMemo(
		() => ({
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			markMotion,
			focus,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
			setMarkMotion,
			setFocus,
		}),
		[
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			markMotion,
			focus,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
			setMarkMotion,
			setFocus,
		],
	)
}
