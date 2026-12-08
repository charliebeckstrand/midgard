import { readCookie } from '../../../core/cookie.ts'
import type { StoredChoice } from '../../../utilities/stored-choice.ts'
import type { RailParts } from './model.ts'
import { ICON } from './model.ts'

// The reader chooses how the index rail shows in the settings: the rail
// without the icons of the sections, the rail with the icons, the icons
// only, or no rail. The choice is a stored
// choice, as the state of each section is: a copy in `localStorage` and a copy
// in a cookie. The docs server reads the cookie and writes a class on the
// root element for a choice that is not the default ({@link railRootClasses}).
// The prerendered HTML has the default rail, so the hydration render has it
// too. Each icon is in the markup, in a gap between two sections that hides
// it. The rules of {@link RAIL_RULES} show the parts that the choice adds,
// and hide the parts that the choice removes, from
// the first paint to the render that applies the stored choice. Thus the first
// paint has the final layout (CONVENTIONS §3.13).
//
// The root class tells the choice at the load of the page only. When the
// choice changes, in this tab or in another, the class goes away
// ({@link retireRailRootClass}), and the render alone shows the choice from
// then on. Thus a copy of the sidebar that mounts later, as in a drawer that
// opens, shows the choice too.

/**
 * The choices of the rail: the rail without the icons of the sections, the
 * rail with the icons, the icons only, or no rail.
 */
export type RailMode = 'rail' | 'rail-icons' | 'icons' | 'none'

/** The stored choice of the rail. */
export const RAIL_CHOICE: StoredChoice<RailMode> = {
	key: 'docs-rail',
	values: ['rail', 'rail-icons', 'icons', 'none'],
	fallback: 'rail',
}

/**
 * The parts of the rail that each choice shows. A choice with no part shows
 * no rail. The sidebar renders the rail from this table, and
 * {@link RAIL_RULES} gives the same parts to the first paint.
 */
export const RAIL_PARTS: Record<RailMode, RailParts> = {
	rail: { icons: false, letters: true },
	'rail-icons': { icons: true, letters: true },
	icons: { icons: true, letters: false },
	none: { icons: false, letters: false },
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

	const choice = RAIL_CHOICE.values.find((value) => value === mode)

	return choice && choice !== RAIL_CHOICE.fallback ? [`${CLASS_PREFIX}${choice}`] : []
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
 * The rules that change the rail of the server markup, which has the parts of
 * the default choice, into the parts of `mode`. A choice with no part hides
 * the rail, and its room with it. A choice that adds the icons gives each gap
 * between two sections the height (`ICON` of the model) and the icon of its
 * section. A choice that removes the letters hides them.
 */
function modeRules(mode: RailMode): string[] {
	const parts = RAIL_PARTS[mode]

	const base = RAIL_PARTS[RAIL_CHOICE.fallback]

	const rail = `:root.${CLASS_PREFIX}${mode} [data-slot="index-rail"]`

	if (!parts.icons && !parts.letters) return [`${rail}{display:none}`]

	return [
		...(parts.icons && !base.icons
			? [
					`${rail} [data-docs-rail-icon]{height:${ICON}rem}`,
					`${rail} [data-docs-rail-icon]>*{display:flex}`,
				]
			: []),
		...(base.letters && !parts.letters ? [`${rail} [data-docs-rail]{display:none}`] : []),
	]
}

/**
 * The style rules that apply the choice of the root class while the class
 * stays ({@link retireRailRootClass}), from {@link RAIL_PARTS}. With "Icons
 * only", the letters that leave in the render after hydration thus stay
 * hidden while their exit runs, and the icons do not move.
 */
export const RAIL_RULES = RAIL_CHOICE.values.flatMap(modeRules).join('')
