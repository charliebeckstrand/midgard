import { readCookie } from '../../core/cookie.ts'
import { getOrCompute } from '../../utilities/get-or-compute.ts'
import type { StoredChoice } from '../../utilities/stored-choice.ts'

// Each section of the sidebar starts open, and its title closes it. The state
// of each section is a stored choice, as the appearance is: a copy in
// `localStorage` and a copy in a cookie. The docs server reads the cookies and
// writes a class on the root element for each closed section
// ({@link sectionRootClasses}). The rules of {@link sectionRules} hide such a
// section from the first paint to the render that applies the stored state.
// Thus the first paint has the final layout (CONVENTIONS §3.13), and the close
// does not animate on the load. The prerendered HTML has each section open,
// so the hydration render has each section open too. A section that holds the
// current page shows at the first paint, because the page opens its section.

/** The open state of one section. */
type SectionState = 'open' | 'closed'

/** The prefix of the cookie and of the `localStorage` key of a section. The section folder follows it. */
const KEY_PREFIX = 'docs-section-'

/** The prefix of the class of the root element for a closed section. The section folder follows it. */
const CLASS_PREFIX = 'docs-section-closed-'

/** A section folder, such as `modules`. Only such a name goes into a class or a selector. */
const FOLDER = /^[a-z][a-z0-9-]*$/

/**
 * The rules that apply `declarations` to `selector` in a right-to-left
 * context. `:dir()` reads the direction of the nearest `dir` attribute, so a
 * box inside a box of the other direction is correct. Chrome 111 to 119 has no
 * `:dir()` and drops that rule. There the `@supports` rule reads a `dir="rtl"`
 * attribute on the element or on an ancestor.
 *
 * @fallback dir-pseudo until floor
 */
function rtlRules(selector: string, declarations: string): string {
	return `${selector}:dir(rtl){${declarations}}@supports not selector(:dir(rtl)){${selector}:where([dir="rtl"],[dir="rtl"] *){${declarations}}}`
}

const choices = new Map<string, StoredChoice<SectionState>>()

/** The stored choice of `section`. One object for each section, so a hook that keys on it stays stable. */
export function sectionChoice(section: string): StoredChoice<SectionState> {
	return getOrCompute(choices, section, () => ({
		key: `${KEY_PREFIX}${section}`,
		values: ['open', 'closed'],
		fallback: 'open',
	}))
}

/**
 * The folder of each section in `src/docs/pages`, in the order of the sidebar.
 * The server reads a cookie only for these names, so a cookie of an unknown
 * section adds no class, and one set of closed sections gives one class list.
 */
export const SECTION_FOLDERS = [
	'components',
	'layouts',
	'modules',
	'primitives',
	'providers',
	'structure',
] as const

/**
 * The classes of the root element for the closed sections in `cookies`, the
 * `Cookie` header of a request, in the order of {@link SECTION_FOLDERS}. The
 * docs server writes them on `<html>`.
 */
export function sectionRootClasses(cookies = ''): string[] {
	return SECTION_FOLDERS.filter(
		(section) => readCookie(`${KEY_PREFIX}${section}`, cookies) === 'closed',
	).map((section) => `${CLASS_PREFIX}${section}`)
}

/**
 * The style rules that hide each closed section of the root classes until the
 * stored state applies. A section stamps `data-docs-live` from then on
 * (`useSectionsOpen`). A section that holds the current page stamps
 * `data-docs-current`, and does not hide. The letters of the section on the
 * index rail hide with the section of the same sidebar. Each copy of the
 * sidebar, as the copy in the page and the copy in the drawer, applies the
 * stored state in its own render, so a copy that has not applied it does not
 * hide the letters of another copy.
 */
export function sectionRules(sections: readonly string[]): string {
	return sections
		.filter((section) => FOLDER.test(section))
		.map((section) => {
			const root = `:root.${CLASS_PREFIX}${section}`

			const hidden = `[data-docs-section="${section}"]:not([data-docs-live]):not([data-docs-current])`

			return [
				`${root} ${hidden} [data-slot="collapse-panel"]{display:none}`,
				`${root} ${hidden} [data-docs-chevron]{rotate:-90deg}`,
				rtlRules(`${root} ${hidden} [data-docs-chevron]`, 'rotate:90deg'),
				`${root} [data-slot="sidebar"]:has(${hidden}) [data-docs-rail="${section}"]{display:none}`,
			].join('')
		})
		.join('')
}
