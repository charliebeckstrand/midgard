import type { PageLink } from '../../plugin/pages.ts'

// The model of the index rail: the sections and the letters that it shows,
// the key of each mark, and the mark under a point. It reads no DOM, so each
// function is pure.

/** The letter that a page files under: the first character of its name, in upper case. */
export function getInitial(page: PageLink): string {
	return page.name.charAt(0).toUpperCase()
}

/** The letters that start one or more pages, in alphabetical order. */
export function getLetters(pages: readonly PageLink[]): string[] {
	return [...new Set(pages.map(getInitial))].sort((a, b) => a.localeCompare(b))
}

/** The pages of one section of the sidebar, by the folder of the section. */
export type RailSection = { section: string; links: readonly PageLink[] }

/** One entry of the rail: a section, or a letter of the pages of a section. */
export type RailEntry = { section: string; letter?: string }

/**
 * One section as the rail draws it: the icon of the section, and after it
 * the dot of each letter in `letters`. A closed section has no letters.
 */
export type RailGroup = { section: string; letters: readonly string[] }

/**
 * The parts of a rail: the mark of the icon of each section, and the dots of
 * the letters of each open section. Without the icons, each section has a gap
 * that is not a mark. With neither part, the rail has no entry.
 */
export type RailParts = { icons: boolean; letters: boolean }

/**
 * The key of an entry: the folder of its section, and then its letter after a
 * slash, as `modules/C`. A page item carries the key of its letter in
 * `data-rail-mark`.
 */
export const toKey = (entry: RailEntry) =>
	entry.letter === undefined ? entry.section : `${entry.section}/${entry.letter}`

/** The height of the mark of a section with its icon, in rem. It does not shrink. */
export const ICON = 1.75

/** The height of the mark of a section without its icon, a gap between two sections, in rem. */
export const GAP = 0.5

/** The height of the dot of a letter, in rem, when the rail has the room. */
export const DOT = 0.75

/** The smallest height of the dot of a letter, in rem. */
export const MIN_DOT = 0.375

/** The groups of `sections`: each section, with the letters of its pages while it is open. */
function toGroups(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
): RailGroup[] {
	return sections.map(({ section, links }) => ({
		section,
		letters: isOpen(section) ? getLetters(links) : [],
	}))
}

/**
 * Whether the section at `index` of `groups` has a gap on a rail without
 * icons. A gap is between two sections, so a section has a gap only after a
 * section with letters. Thus no gap is above the first line of the rail.
 */
export const hasGap = (groups: readonly RailGroup[], index: number) =>
	groups.slice(0, index).some((group) => group.letters.length > 0)

/**
 * The smallest height of a rail with `groups`, in rem, with `icons` or
 * without, and each dot at its smallest. With icons, each section has the
 * mark of its icon (`ICON`). Without icons, each section has a gap (`GAP`)
 * only if {@link hasGap}.
 */
function getHeight(groups: readonly RailGroup[], icons: boolean): number {
	const marks = icons
		? groups.length * ICON
		: groups.filter((_, index) => hasGap(groups, index)).length * GAP

	const dots = groups.reduce((sum, group) => sum + group.letters.length * MIN_DOT, 0)

	return marks + dots
}

/**
 * The groups of `sections` with `parts`: each section, with the letters of
 * each open section when the rail has the letters. The rail draws each group,
 * and the rules of its height hide the parts that do not fit ({@link getHeights}).
 */
export function getGroups(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
	{ letters }: RailParts,
): RailGroup[] {
	return toGroups(sections, (section) => letters && isOpen(section))
}

/**
 * The smallest heights of a rail, in rem: `letters` for each mark, and
 * `sections` for the sections without their letters. A rail lower than
 * `letters` shows the sections only, and a rail lower than `sections` shows no
 * mark. A rail without the icons has a gap for each section, and a gap is not
 * an entry ({@link getEntries}). Thus such a rail has no sections only, and
 * its two heights are equal.
 */
export type RailHeights = { letters: number; sections: number }

/** The smallest heights of a rail of `sections` with `parts` ({@link RailHeights}). */
export function getHeights(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
	parts: RailParts,
): RailHeights {
	const letters = getHeight(getGroups(sections, isOpen, parts), parts.icons)

	return {
		letters,
		sections: parts.icons
			? getHeight(
					toGroups(sections, () => false),
					true,
				)
			: letters,
	}
}

/**
 * The entries of `groups` in the order of the rail: each section with the
 * `icons`, and each letter of the section after it. A gap shows nothing, so
 * it is not an entry.
 */
export function getEntries(groups: readonly RailGroup[], { icons }: RailParts): RailEntry[] {
	return groups.flatMap(({ section, letters }) => [
		...(icons ? [{ section }] : []),
		...letters.map((letter) => ({ section, letter })),
	])
}

/** The band of one mark on the rail: the key of the mark, and the top and the bottom of its box. */
export type Band = { key: string; top: number; bottom: number }

/**
 * The band under `y`, from `bands` in the order of the rail. A point between
 * two bands selects the band below it. A point above the rail selects the
 * first band, and a point below it selects the last band.
 */
export function bandAt(y: number, bands: readonly Band[]): Band | undefined {
	return bands.find((band) => y < band.bottom) ?? bands.at(-1)
}
