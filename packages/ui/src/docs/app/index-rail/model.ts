import { clamp } from '../../../utilities/clamp.ts'
import type { PageLink } from '../../plugin/pages.ts'

// The model of the index rail: the sections and the letters that it shows,
// the key of each mark, and the mark under a point. It reads no DOM, so each
// function is pure.

/** The letter that a page files under: the first character of its name, in upper case. */
export function getInitial(page: PageLink): string {
	return page.name.charAt(0).toUpperCase()
}

/** A letter of a section on the rail, and the count of the pages that start with it. */
export type RailLetter = { letter: string; pages: number }

/** The letters that start one or more pages, in alphabetical order, each with the count of its pages. */
export function getLetters(pages: readonly PageLink[]): RailLetter[] {
	const initials = pages.map(getInitial)

	return [...new Set(initials)]
		.sort((a, b) => a.localeCompare(b))
		.map((letter) => ({ letter, pages: initials.filter((initial) => initial === letter).length }))
}

/** The pages of one section of the sidebar, by the folder of the section. */
export type RailSection = { section: string; links: readonly PageLink[] }

/** One entry of the rail: a section, or a letter of the pages of a section. */
export type RailEntry = { section: string; letter?: string }

/**
 * One section as the rail draws it: the icon of the section, and after it
 * the dot of each letter in `letters`. A closed section has no letters.
 */
export type RailGroup = { section: string; letters: readonly RailLetter[] }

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
 * Whether a rail `room` rem high holds `groups`, each section mark `mark` rem
 * high and each dot at its smallest. Before a measure, it does.
 */
function fits(groups: readonly RailGroup[], room: number | undefined, mark: number): boolean {
	const height = groups.reduce((sum, group) => sum + mark + group.letters.length * MIN_DOT, 0)

	return room === undefined || room >= height
}

/**
 * The groups that a rail `room` rem high holds: each section with the letters
 * of each open section, or else the sections with no letters, or else none. A
 * rail without `icons` has a gap for each section, and a gap alone shows
 * nothing, so such a rail has no groups when it has no letters.
 */
export function getGroups(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
	room: number | undefined,
	icons = true,
): RailGroup[] {
	const mark = icons ? ICON : GAP

	const all = toGroups(sections, isOpen)

	// Without the icons, a rail with no letters shows nothing, but its gaps still take a press.
	if (!icons && all.every((group) => group.letters.length === 0)) return []

	if (fits(all, room, mark)) return all

	const sectionsOnly = toGroups(sections, () => false)

	return icons && fits(sectionsOnly, room, mark) ? sectionsOnly : []
}

/** The entries of `groups` in the order of the rail: each section, and after it each of its letters. */
export function getEntries(groups: readonly RailGroup[]): RailEntry[] {
	return groups.flatMap(({ section, letters }) => [
		{ section },
		...letters.map(({ letter }) => ({ section, letter })),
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

/**
 * The line of the body that the dot of the rail follows, in px from the top
 * of the content of the body. The line is at the top of the view, and in the
 * last view of the scroll it goes down to the bottom of the view. Thus the
 * end of the scroll brings the line to the end of the content, and the dot to
 * the last letter. A scroll past an end, as the bounce of iOS, holds the line
 * at that end.
 */
export function readingLine(scrollTop: number, viewHeight: number, contentHeight: number): number {
	const end = Math.max(contentHeight - viewHeight, 0)

	const scroll = clamp(scrollTop, 0, end)

	// The last view of the scroll, or the whole scroll when it is shorter than a view.
	const last = Math.min(end, viewHeight)

	const progress = last > 0 ? clamp((scroll - end + last) / last, 0, 1) : 0

	return scroll + progress * viewHeight
}

/** One stop of the dot: a line of the body, and the place of the dot on the track at that line, in px from the top of the track. */
export type Stop = { line: number; y: number }

/**
 * The place of the dot on the track for `line`, from `stops` in the order of
 * the rail. Between two stops, the dot moves in proportion to the line. Before
 * the first stop, the dot is at the first, and after the last stop, at the last.
 */
export function dotAt(line: number, stops: readonly Stop[]): number | undefined {
	const before = stops.findLast((stop) => stop.line <= line)

	const after = stops.find((stop) => stop.line > line)

	if (!before || !after) return (before ?? after)?.y

	return before.y + ((line - before.line) / (after.line - before.line)) * (after.y - before.y)
}
