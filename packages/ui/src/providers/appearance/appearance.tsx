'use client'

import { type ReactNode, useEffect, useMemo } from 'react'
import { writeRootDensity } from '../../core/density/steps'
import { ROOT_REDUCED_MOTION_CLASS } from '../../core/motion/root'
import { ROOT_OFFCANVAS_SIDEBAR_CLASS } from '../../core/sidebar/root'
import { ROOT_GLASS_SURFACES_CLASS } from '../../core/surfaces/root'
import { markInlineTrim } from '../../core/text-trim/root'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import { GlassSurfacesContext } from '../../primitives/glass/context'
import { ReducedMotionContext } from '../../primitives/motion/context'
import { matchesMediaQuery, subscribeMediaQuery } from '../../utilities/media-query'
import { readChoice, subscribeChoices } from '../../utilities/stored-choice'
import { levelToStep } from '../density/context'
import { DARK_SCHEME, DENSITY, MOTION, SIDEBAR, SURFACES, THEME } from './appearance-storage'
import { AppearanceContext } from './context'
import { preloadFont } from './font-preload'

/** Props for {@link AppearanceProvider}: the `children` that take the appearance, and the font switch. */
export type AppearanceProviderProps = {
	children: ReactNode
	/**
	 * Whether the provider preloads the latin face of the ui font
	 * ({@link preloadFont}). Give `false` when the app paints its text in a
	 * font of its own: the provider then renders no `preload` link.
	 *
	 * @defaultValue true
	 */
	font?: boolean
}

/**
 * The contexts of the provider carry the choices, so the hydration render reads
 * the cookies, and the values do not change after hydration.
 */
const COOKIE_HYDRATION = { hydrateFromCookie: true }

/**
 * A provider at the root of the app that holds the theme, density, motion,
 * sidebar, and surface preferences. It keeps them in `localStorage`. It toggles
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
 * motion, sidebar, and surfaces on the root before the first paint (`rootMarks` in
 * `ui/server`). The root layout does not render these classes, so give `<html>`
 * the `suppressHydrationWarning` attribute. With no cookie, the choices apply
 * at hydration. A light theme adds the `light` class, so a `dark` variant can
 * follow the OS while the root has no theme class.
 *
 * In the server render, it puts a `preload` link for the latin face of the
 * font at the start of the head ({@link preloadFont}), so latin text paints
 * in the font as soon as the file loads. With `font={false}`, it renders no
 * link. Render it above all text of the page, as the root layout of an app
 * does.
 *
 * @remarks The server render uses the defaults (`'system'`, `'snug'`,
 * `'system'`, `'locked'`, and `'solid'`) for the values of the context. The
 * hydration render uses the choices in the cookies, which the server also
 * reads for the marks of the root element. Thus the values of the context do
 * not change after hydration, and no boundary under the provider must hydrate
 * at once. The root element carries the stored choices from the first paint,
 * so each stepped `density-*` class is correct at once. A component that reads
 * the step as a JS value takes it one render after hydration.
 *
 * A value of {@link useAppearance} in the hydration render can thus differ
 * from the value in the server render. A component that renders markup from
 * such a value gates that markup on `useHydrated`, so that its hydration render
 * also uses the defaults. A style that follows a choice comes from the variant
 * of its root mark, such as `sidebar-offcanvas:`.
 */
export function AppearanceProvider({ children, font = true }: AppearanceProviderProps) {
	const [theme, setTheme] = useStoredChoice(THEME, COOKIE_HYDRATION)

	const [density, setDensity] = useStoredChoice(DENSITY, COOKIE_HYDRATION)

	const [motion, setMotion] = useStoredChoice(MOTION, COOKIE_HYDRATION)

	const [sidebar, setSidebar] = useStoredChoice(SIDEBAR, COOKIE_HYDRATION)

	const [surfaces, setSurfaces] = useStoredChoice(SURFACES, COOKIE_HYDRATION)

	useEffect(() => {
		// The classes on the root are side effects, not rendered state, so the
		// store drives them directly. The effect does not read `theme`,
		// `density`, `motion`, `sidebar`, or `surfaces`: during hydration they
		// can hold the defaults (a choice in `localStorage` with no cookie), and a
		// value from a default would undo what the server set.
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

	// A browser can read the trim of a text box and trim only a block
	// container. The probe runs once, and it turns off the `inline-trim`
	// variant in such a browser.
	useEffect(() => markInlineTrim(document.documentElement), [])

	const value = useMemo(
		() => ({
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
		}),
		[
			theme,
			density,
			motion,
			sidebar,
			surfaces,
			setTheme,
			setDensity,
			setMotion,
			setSidebar,
			setSurfaces,
		],
	)

	if (font) preloadFont()

	return (
		<AppearanceContext value={value}>
			<ReducedMotionContext value={motion === 'reduced'}>
				<GlassSurfacesContext value={surfaces === 'glass'}>{children}</GlassSurfacesContext>
			</ReducedMotionContext>
		</AppearanceContext>
	)
}
