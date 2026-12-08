import { readCookie } from '../../core/cookie.ts'
import { rootDensityClasses } from '../../core/density/steps.ts'
import { focusRootClass } from '../../core/focus/root.ts'
import { ROOT_REDUCED_MOTION_CLASS } from '../../core/motion/root.ts'
import { ROOT_OFFCANVAS_SIDEBAR_CLASS } from '../../core/sidebar/root.ts'
import { ROOT_GLASS_SURFACES_CLASS } from '../../core/surfaces/root.ts'
import type { StoredChoice } from '../../utilities/stored-choice.ts'
import { parseChoice } from '../../utilities/stored-choice.ts'
import { levelToStep } from '../density/context.ts'
import { DENSITY, FOCUS, MOTION, SIDEBAR, SURFACES, THEME } from './appearance-storage.ts'

/**
 * The classes of the root element for the stored choices in `cookies`, the
 * `Cookie` header of a request. A server that renders per request writes them
 * on `<html>`, so the first paint has the choices of the reader with no script.
 * `AppearanceProvider` keeps the same classes after hydration.
 *
 * Theme: `'dark'` gives `dark`, and `'light'` gives `light`. The theme
 * `'system'` gives no class, so the `dark` variant of the stylesheet must
 * follow `prefers-color-scheme` while the root has neither class. Density: a
 * step other than `md` gives its class. Motion: `'reduced'` gives
 * `reduced-motion`. Sidebar: `'offcanvas'` gives `sidebar-offcanvas`.
 * Surfaces: `'glass'` gives `surfaces-glass`. Focus: `'aurora'` gives
 * `focus-aurora`, and a built-in preset gives its class, such as `focus-rose`.
 * A stored `'halo'`, the old name of `'aurora'`, gives `focus-aurora`. A
 * preset of an app with a name of its own gives no class, so its color
 * applies at hydration. The server does not know the presets of the app, so a
 * preset of an app with a built-in name, or with the name `'halo'`, paints the
 * built-in color until hydration.
 * `'default'` gives no class, so the look that the app gives (`focus`)
 * applies at hydration.
 *
 * @internal
 */
export function appearanceRootClasses(cookies: string): string[] {
	const read = <T extends string>(choice: StoredChoice<T>) =>
		parseChoice(choice, readCookie(choice.key, cookies))

	const classes: string[] = []

	const theme = read(THEME)

	if (theme !== 'system') classes.push(theme)

	const step = levelToStep[read(DENSITY)]

	if (step !== 'md') classes.push(rootDensityClasses[step])

	if (read(MOTION) === 'reduced') classes.push(ROOT_REDUCED_MOTION_CLASS)

	if (read(SIDEBAR) === 'offcanvas') classes.push(ROOT_OFFCANVAS_SIDEBAR_CLASS)

	if (read(SURFACES) === 'glass') classes.push(ROOT_GLASS_SURFACES_CLASS)

	const focus = focusRootClass(read(FOCUS))

	if (focus !== undefined) classes.push(focus)

	return classes
}
