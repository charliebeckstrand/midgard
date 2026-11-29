import { readCookie } from '../../../utilities/cookie.ts'
import type { StoredChoice } from '../../../utilities/stored-choice.ts'

// The reader chooses how the index rail shows in the settings: the whole
// rail, the icons of the sections only, or no rail. The choice is a stored
// choice, as the state of each section is: a copy in `localStorage` and a copy
// in a cookie. The docs server reads the cookie and writes a class on the
// root element for a choice that is not the default ({@link railRootClasses}).
// The prerendered HTML has the whole rail, so the hydration render has it too.
// The rules of {@link RAIL_RULES} hide the parts that the choice removes, from
// the first paint to the render that applies the stored choice. Thus the first
// paint has the final layout (CONVENTIONS §3.13).
//
// The root class tells the choice at the load of the page only. When the
// choice changes, in this tab or in another, the class goes away
// ({@link retireRailRootClass}), and the render alone shows the choice from
// then on. Thus a copy of the sidebar that mounts later, as in a drawer that
// opens, shows the choice too.

/** The choices of the rail: the whole rail, the icons of the sections only, or no rail. */
export type RailMode = 'rail' | 'icons' | 'none'

/** The stored choice of the rail. */
export const RAIL_CHOICE: StoredChoice<RailMode> = {
	key: 'docs-rail',
	values: ['rail', 'icons', 'none'],
	fallback: 'rail',
}

/** The prefix of the class of the root element for a choice. The choice follows it. */
const CLASS_PREFIX = 'docs-rail-'

/**
 * The class of the root element for the choice in `cookies`, the `Cookie`
 * header of a request. The default choice has no class. The docs server
 * writes the class on `<html>`.
 */
export function railRootClasses(cookies = ''): string[] {
	const mode = readCookie(RAIL_CHOICE.key, cookies)

	return mode === 'icons' || mode === 'none' ? [`${CLASS_PREFIX}${mode}`] : []
}

/**
 * Removes the class of `root` for a choice that is not `mode`, the stored
 * choice. The class does not come back, so the first change of the choice
 * removes it for the life of the page. Call it in the browser only.
 */
export function retireRailRootClass(root: Element, mode: RailMode) {
	for (const choice of RAIL_CHOICE.values) {
		if (choice !== mode) root.classList.remove(`${CLASS_PREFIX}${choice}`)
	}
}

/**
 * The style rules that apply the choice of the root class while the class
 * stays ({@link retireRailRootClass}). "Icons" hides the letters of each
 * section, and "None" hides the rail and gives its room to the body. With
 * "Icons", the letters that leave in the render after hydration thus stay
 * hidden while their exit runs, and the icons do not move.
 */
export const RAIL_RULES = [
	`:root.${CLASS_PREFIX}icons [data-slot="index-rail"] [data-docs-rail]{display:none}`,
	`:root.${CLASS_PREFIX}none [data-slot="index-rail"]{display:none}`,
	`:root.${CLASS_PREFIX}none :has(>[data-slot="index-rail"]){margin-inline-end:0}`,
].join('')
