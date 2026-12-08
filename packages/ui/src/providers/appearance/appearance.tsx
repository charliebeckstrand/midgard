'use client'

import type { ReactNode } from 'react'
import { useEffect, useMemo } from 'react'
import { writeRootDensity } from '../../core/density/steps'
import { FOCUS_ROOT_CLASSES, focusRootClass } from '../../core/focus/root'
import { ROOT_REDUCED_MOTION_CLASS } from '../../core/motion/root'
import { ROOT_OFFCANVAS_SIDEBAR_CLASS } from '../../core/sidebar/root'
import { ROOT_GLASS_SURFACES_CLASS } from '../../core/surfaces/root'
import { markInlineTrim } from '../../core/text-trim/root'
import { useStableValue } from '../../hooks/use-stable-value'
import { GlassSurfacesContext } from '../../primitives/glass/context'
import { MarkMotionContext } from '../../primitives/mark/context'
import { ReducedMotionContext } from '../../primitives/motion/context'
import type { ReadableStore } from '../../utilities/emitter'
import { matchesMediaQuery, subscribeMediaQuery } from '../../utilities/media-query'
import { readChoice, restoreChoiceCookie, subscribeChoices } from '../../utilities/stored-choice'
import { levelToStep } from '../density/context'
import {
	DARK_SCHEME,
	DENSITY,
	MARK_MOTION,
	MOTION,
	SIDEBAR,
	SURFACES,
	THEME,
} from './appearance-storage'
import { AppearanceContext } from './context'
import type { AppearanceFocusColor, AppearanceFocusOptions, FocusLook } from './focus-look'
import { resolveFocus, resolveFocusLook } from './focus-look'
import type { MarkMotionMode } from './modes'
import { holdMarkMotion } from './modes'

/**
 * The settings of the app for each `Mark`, the mark of the active item of a
 * group, such as the current tab.
 */
export type AppearanceMarkOptions = {
	/**
	 * The most motion that a mark of the app takes. The Mark motion choice of
	 * the reader can reduce it, but not raise it: with `'reduced'`, a reader
	 * who chooses `'default'` gets `'reduced'`. Give `'none'` to move each mark
	 * at once for each reader. One mode then remains, so the settings dialog
	 * of `AppearanceSettings` has no "Mark" tab.
	 *
	 * @defaultValue 'default'
	 */
	animate?: MarkMotionMode
}

/** Props for {@link AppearanceProvider}: the `children` that take the appearance, the settings of the marks, and the focus ring. */
export type AppearanceProviderProps = {
	children: ReactNode
	/** The settings of the app for each `Mark`, such as the most motion that it takes. */
	mark?: AppearanceMarkOptions
	/**
	 * The focus ring of the app: the color of the Focus choice "Default", and
	 * the presets of the Focus picker. A string gives the color alone: `'aurora'`,
	 * a preset such as `'rose'`, or a CSS color such as `'#e11d48'`. The server
	 * does not know the colors of the app, so they apply at hydration.
	 *
	 * @defaultValue the blue ring, and the built-in presets
	 */
	focus?: AppearanceFocusColor | AppearanceFocusOptions
}

/** The choices of the provider. */
const CHOICES = [THEME, DENSITY, MOTION, SIDEBAR, SURFACES, MARK_MOTION]

/** Whether two values of the `focus` prop give the same focus ring. */
function sameFocus(
	prev: AppearanceProviderProps['focus'],
	next: AppearanceProviderProps['focus'],
): boolean {
	return JSON.stringify(prev) === JSON.stringify(next)
}

/**
 * Writes `look` on the root element: the class of its tone, or its CSS color
 * in the two focus variables, which win over the colors of each class.
 */
function writeFocusLook(root: HTMLElement, look: FocusLook): void {
	const active = 'tone' in look ? focusRootClass(look.tone) : undefined

	for (const name of FOCUS_ROOT_CLASSES) root.classList.toggle(name, name === active)

	if ('color' in look) {
		root.style.setProperty('--focus-600', look.color)

		root.style.setProperty('--focus-500', look.color)
	} else {
		root.style.removeProperty('--focus-600')

		root.style.removeProperty('--focus-500')
	}
}

/** The store of whether the Motion choice asks for reduced motion. */
const REDUCED_MOTION: ReadableStore<boolean> = {
	get: () => readChoice(MOTION) === 'reduced',
	subscribe: subscribeChoices,
}

/** The store of the Mark motion choice of the reader, held to `limit`, the most motion of the app. */
function createMarkMotionStore(limit: MarkMotionMode): ReadableStore<MarkMotionMode> {
	return {
		get: () => holdMarkMotion(readChoice(MARK_MOTION), limit),
		subscribe: subscribeChoices,
	}
}

/** The store of whether the Surfaces choice is glass. */
const GLASS_SURFACES: ReadableStore<boolean> = {
	get: () => readChoice(SURFACES) === 'glass',
	subscribe: subscribeChoices,
}

/**
 * A provider at the root of the app that holds the theme, density, motion,
 * sidebar, surface, Mark motion, and Focus preferences. It keeps them in `localStorage`. It toggles
 * the `.dark` class on the root element, and while the theme is `'system'` it
 * follows the OS preference live. It writes the step of the density as a class
 * on the root element (`writeRootDensity`), which makes the root the density
 * scope of the app. At `md` the root has no class. {@link useAppearance} reads
 * the state, and {@link AppearanceSettings} edits it.
 *
 * While the motion is `'reduced'`, the root element has the `reduced-motion`
 * class, which the `motion-reduce` and `motion-safe` variants of
 * `ui/tailwind.css` read. The provider also gives the choice to the JS readers
 * of reduced motion: `usePrefersReducedMotion` and the `MotionRoot` elements.
 * While the motion is `'system'`, the platform `prefers-reduced-motion` setting
 * decides.
 *
 * While the sidebar is `'offcanvas'`, the root element has the
 * `sidebar-offcanvas` class, which the `sidebar-offcanvas` variant of
 * `ui/tailwind.css` reads. `SidebarLayout` then shows its sidebar as a floating
 * sheet while its layout is inline.
 *
 * After hydration, the provider adds the `no-inline-trim` class to the root
 * element in a browser that reads the trim of a text box but does not trim an
 * inline box (`markInlineTrim`). The `inline-trim` variant of `ui/tailwind.css`
 * reads it.
 *
 * While the surfaces are `'glass'`, the root element has the `surfaces-glass`
 * class, which the `surfaces-glass` variant of `ui/tailwind.css` reads. A modal
 * panel that the server paints flat then paints as glass before hydration. The
 * provider also gives the choice to each Dialog, Drawer, and Sheet panel, so the
 * panel renders the glass surface. The choice does not change a Popover, a
 * Menu, a Tooltip, or a field: their `glass` prop and `<GlassProvider>` decide.
 *
 * Render one instance for each app. All instances share the storage keys and
 * the root element, so a region cannot hold an appearance of its own.
 *
 * The app's stylesheet must key its `dark` variant on the class, for example
 * `@custom-variant dark (&:where(.dark, .dark *))`. Each choice has a copy in
 * a cookie, so the server writes the classes of the stored theme, density,
 * motion, sidebar, surfaces, and Focus on the root before the first paint (`rootMarks` in
 * `ui/server`). The root layout does not render these classes, so give `<html>`
 * the `suppressHydrationWarning` attribute. With no cookie, the choices apply
 * at hydration. A light theme adds the `light` class, so a `dark` variant can
 * follow the OS while the root has no theme class.
 *
 * The Mark motion choice sets how the mark of the active item of a group,
 * such as the current tab, moves to the next item ({@link MarkMotionMode}).
 * The `animate` of `mark` holds it to the most motion of the app. Each mark
 * reads the choice when it moves, so the choice needs no root mark.
 *
 * The Focus choice sets the look of each focus ring: `'aurora'` gives the root
 * the `focus-aurora` class, and a preset gives its class, such as `focus-rose`
 * (`core/focus`). A CSS color of the app goes in the focus variables of the
 * root. The `focus` prop gives the look of the choice `'default'`, and
 * can replace the presets of the picker ({@link AppearanceFocusOptions}).
 *
 * @remarks The contexts of the provider carry stores, not values
 * ({@link useAppearance}). The server render and the hydration render read
 * the defaults (`'system'`, `'snug'`, `'system'`, `'locked'`, and `'solid'`),
 * and the stored choices apply in the render after hydration. Thus a reader
 * can put a choice in the markup, and a change of a choice renders only its
 * readers, not each component under the provider. The root element carries
 * the stored choices from the first paint, so a style that follows a choice
 * comes from the variant of its root mark, such as `sidebar-offcanvas:`, and
 * each stepped `density-*` class is correct at once. The reduced-motion
 * setting is the one exception: Motion reads it one time, when an element
 * mounts, so its hydration render reads the root mark
 * (`useReducedMotionSetting`).
 */
export function AppearanceProvider({ children, mark, focus: appFocus }: AppearanceProviderProps) {
	const markLimit = mark?.animate ?? 'default'

	const markMotion = useMemo(() => createMarkMotionStore(markLimit), [markLimit])

	// An app writes `focus` inline, so the focus of the app is held by its
	// content, and the stored choice keeps one identity while it stays.
	const focusProp = useStableValue(appFocus, sameFocus)

	const focus = useMemo(() => resolveFocus(focusProp), [focusProp])

	const scope = useMemo(() => ({ markLimit, focus }), [markLimit, focus])

	// A choice that is only in `localStorage` gets its cookie back, so the
	// server can write its root mark on the next load.
	useEffect(() => {
		for (const choice of CHOICES) restoreChoiceCookie(choice)
	}, [])

	useEffect(() => {
		// The classes on the root are side effects, not rendered state, so the
		// store drives them directly.
		let unsubscribeScheme: (() => void) | undefined

		const root = document.documentElement

		const apply = (dark: boolean) => root.classList.toggle('dark', dark)

		// A `dark` variant that follows the OS with no class (as in the docs)
		// reads `.light` as a light theme that the reader chose.
		const applyLight = (light: boolean) => root.classList.toggle('light', light)

		const sync = () => {
			const stored = readChoice(THEME)

			applyLight(stored === 'light')

			unsubscribeScheme?.()

			unsubscribeScheme = undefined

			if (stored === 'system') {
				apply(matchesMediaQuery(DARK_SCHEME))

				unsubscribeScheme = subscribeMediaQuery(DARK_SCHEME, () =>
					apply(matchesMediaQuery(DARK_SCHEME)),
				)
			} else {
				apply(stored === 'dark')
			}

			const level = readChoice(DENSITY)

			writeRootDensity(root, levelToStep[level])

			const motionChoice = readChoice(MOTION)

			root.classList.toggle(ROOT_REDUCED_MOTION_CLASS, motionChoice === 'reduced')

			root.classList.toggle(ROOT_OFFCANVAS_SIDEBAR_CLASS, readChoice(SIDEBAR) === 'offcanvas')

			root.classList.toggle(ROOT_GLASS_SURFACES_CLASS, readChoice(SURFACES) === 'glass')
		}

		sync()

		const unsubscribe = subscribeChoices(sync)

		return () => {
			unsubscribe()

			unsubscribeScheme?.()
		}
	}, [])

	// The look of the focus ring on the root: the look of the Focus choice of
	// the reader, which is the look of the app for the choice `'default'`.
	useEffect(() => {
		const root = document.documentElement

		const sync = () => writeFocusLook(root, resolveFocusLook(focus, readChoice(focus.choice)))

		// A choice that is only in `localStorage` gets its cookie back, as each
		// other choice does.
		restoreChoiceCookie(focus.choice)

		sync()

		const unsubscribe = subscribeChoices(sync)

		return () => {
			unsubscribe()

			writeFocusLook(root, { tone: 'default' })
		}
	}, [focus])

	// A browser can read the trim of a text box and trim only a block
	// container. The probe runs once, and it turns off the `inline-trim`
	// variant in such a browser.
	useEffect(() => markInlineTrim(document.documentElement), [])

	return (
		<AppearanceContext value={scope}>
			<ReducedMotionContext value={REDUCED_MOTION}>
				<GlassSurfacesContext value={GLASS_SURFACES}>
					<MarkMotionContext value={markMotion}>{children}</MarkMotionContext>
				</GlassSurfacesContext>
			</ReducedMotionContext>
		</AppearanceContext>
	)
}
