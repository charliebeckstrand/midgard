import { type PointerEvent, type RefObject, use, useEffect, useRef, useState } from 'react'
import { cn, dataAttr } from 'ui/core'
import { Flex } from 'ui/flex'
import { useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { useIntl } from 'ui/primitives/intl'
import { useDragCursorHold } from '../../hooks/use-drag-cursor.ts'
import { ActiveIndicator, ActiveIndicatorScope } from '../../primitives/active-indicator/index.ts'
import { PathnameContext, type PathnameStore } from '../../primitives/current/context.ts'
import * as m from '../../primitives/reduced-motion/reduced-motion-elements.ts'
import { sen, ugoki } from '../../recipes/kiso/index.ts'
import { createPressOwner } from '../../utilities/primary-press.ts'
import type { PageLink } from '../plugin/pages.ts'
import { sectionLabel } from './app-messages.ts'
import { sectionIcon, sectionTint } from './section-icon.tsx'

// The index rail at the side of the sidebar body. It has a mark for each
// section, with the icon of the section, in the order of the sidebar. While a
// section is open, a thin line follows its icon, with a band for each letter
// of its pages. A dot has no letter, so that the rail fits the height of a
// phone, and the bubble of a gesture shows the letter. The icons keep their
// height, and the letters share the rest of the rail. A press on a mark
// scrolls the body to the section or to the first page of the section with
// the letter, and a slide along the rail follows the finger from mark to mark.
//
// The rail follows the item at the top of the body: the letter of a page, or
// a closed section. At rest, the rail is calm: a dot on the line shows the
// current letter, and a current section shows no mark. While a gesture holds
// the rail, or while a mouse is on it, the section under the pointer shows the
// dots of its letters in place of its line, and its icon has a wash when it is
// current. When the pointer goes to the icon or the line of another section,
// that section changes into its dots, and the last section changes back into
// its line. Each mark
// is a target, so a muted dot and an icon keep 3:1 on the sidebar. The dots
// move with Motion: the dot of the current letter is an `ActiveIndicator`,
// and it glides to the next letter as the mark changes. A reduced-motion
// preference skips the movement.
//
// The rail starts on the mark of the current page, so the server markup
// paints it. The first layout puts the current row at the top of the body
// (`SidebarItem`), so the mark at the top is that mark. The mark stays until
// the body scrolls, as after a jump, because a page near the end of the body
// cannot come to the top.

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
 * The key of an entry: the folder of its section, and then its letter after a
 * slash, as `modules/C`. A page item carries the key of its letter in
 * `data-rail-mark`, and the title of a closed section carries the key of the
 * section.
 */
export const toKey = (entry: RailEntry) =>
	entry.letter === undefined ? entry.section : `${entry.section}/${entry.letter}`

/** The entries of a rail for `sections`: each section, and after each open section each letter of its pages. */
export function getEntries(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
): RailEntry[] {
	return sections.flatMap(({ section, links }) => [
		{ section },
		...(isOpen(section) ? getLetters(links).map((letter) => ({ section, letter })) : []),
	])
}

/** The height of the mark of a section, in rem. It does not shrink. */
const ICON = 1.75

/** The height of the dot of a letter, in rem, when the rail has the room. */
const DOT = 0.75

/** The smallest height of the dot of a letter, in rem. */
const MIN_DOT = 0.375

/** Whether a rail `room` rem high holds `entries`, each dot at its smallest. Before a measure, it does. */
function fits(entries: readonly RailEntry[], room: number | undefined): boolean {
	const height = entries.reduce(
		(sum, entry) => sum + (entry.letter === undefined ? ICON : MIN_DOT),
		0,
	)

	return room === undefined || room >= height
}

/**
 * The entries that a rail `room` rem high holds: each entry, or else the
 * sections only, or else none.
 */
function fitEntries(
	sections: readonly RailSection[],
	isOpen: (section: string) => boolean,
	room: number | undefined,
): RailEntry[] {
	const all = getEntries(sections, isOpen)

	if (fits(all, room)) return all

	const sectionsOnly = getEntries(sections, () => false)

	return fits(sectionsOnly, room) ? sectionsOnly : []
}

/**
 * The height of the mark of each entry on a rail `room` rem high, in rem. A
 * mark of a section keeps its height, and the dots share the rest of the rail,
 * up to {@link DOT} each. Without a measure, each dot is {@link DOT} high.
 */
export function getHeights(entries: readonly RailEntry[], room: number | undefined): number[] {
	const dots = entries.filter((entry) => entry.letter !== undefined).length

	const icons = (entries.length - dots) * ICON

	const dot = room === undefined || dots === 0 ? DOT : Math.min(DOT, (room - icons) / dots)

	return entries.map((entry) => (entry.letter === undefined ? ICON : dot))
}

/**
 * The index of the entry under `y` on a rail from `top`, `height` high, with
 * marks in the ratio of `weights`. Each mark has a band as high as the mark, with no gap
 * between two bands, so each point selects exactly one entry. A point above
 * the rail selects the first entry, and a point below it selects the last
 * entry.
 */
export function entryAt(
	y: number,
	top: number,
	height: number,
	weights: readonly number[],
): number {
	const total = weights.reduce((sum, weight) => sum + weight, 0)

	const at = ((y - top) / height) * total

	let end = 0

	for (const [index, weight] of weights.entries()) {
		end += weight

		if (at < end) return index
	}

	return weights.length - 1
}

/** The center of the mark at `index` on a rail with marks of `weights`, as a part of the height of the rail. */
export function getCenter(index: number, weights: readonly number[]): number {
	const total = weights.reduce((sum, weight) => sum + weight, 0)

	const before = weights.slice(0, index).reduce((sum, weight) => sum + weight, 0)

	return (before + (weights[index] ?? 0) / 2) / total
}

/**
 * The element that a jump to `entry` brings to the top of `body`: the section
 * of a section entry, or the item of the first page with the letter in the
 * section. When that item is the first in its section, the section comes to
 * the top instead, so that the title of the section comes with the first
 * page. A page name is a word of the code (`plugin/pages.ts`), and a section
 * is a folder, so the key needs no escape in the selector.
 */
function getAnchor(body: HTMLElement, entry: RailEntry): Element | undefined | null {
	const section = body.querySelector(`[data-docs-section="${entry.section}"]`)

	if (entry.letter === undefined) return section

	const item = body
		.querySelector(`[data-rail-mark="${toKey(entry)}"]`)
		?.closest('[data-slot="sidebar-item"]')

	return section?.querySelector('[data-slot="sidebar-item"]') === item ? section : item
}

/** Scrolls `body` so that the anchor of `entry` is at its top. */
function scrollToEntry(body: HTMLElement, entry: RailEntry) {
	const anchor = getAnchor(body, entry)

	if (!anchor) return

	body.scrollTop += anchor.getBoundingClientRect().top - body.getBoundingClientRect().top
}

/**
 * The key of the item at the top of `body`: the first item with a mark that
 * shows, and whose box is at least half in view. A page of a closed section
 * shows no box, and the title of a closed section carries the mark of the
 * section instead.
 */
function markAtTop(body: HTMLElement): string | undefined {
	const top = body.getBoundingClientRect().top

	const item = Array.from(body.querySelectorAll<HTMLElement>('[data-rail-mark]')).find(
		(candidate) => {
			const box = candidate.getBoundingClientRect()

			return box.height > 0 && box.bottom - top > box.height / 2
		},
	)

	return item?.dataset.railMark
}

/**
 * The key of the letter of the current page in `sections`, from the path of
 * `UIProvider`. Without a current page, there is no key.
 */
function currentMark(
	sections: readonly RailSection[],
	paths: PathnameStore | undefined,
): string | undefined {
	for (const { section, links } of sections) {
		const page = paths && links.find((candidate) => paths.exact.get(candidate.path))

		if (page) return toKey({ section, letter: getInitial(page) })
	}

	return undefined
}

/**
 * How long a touch stays on the rail before the bubble and the dots show, in
 * milliseconds. A tap ends sooner, so a tap does not flash them.
 */
export const HOLD_DELAY = 250

/**
 * The section under the pointer, which shows its dots while the rail is
 * revealed, and the index of the entry where the pointer came to it.
 */
type Aim = { section: string; origin: number }

/** One gesture on the rail: the measure of the track, and the key of the entry that the gesture selected last. */
type Gesture = {
	top: number
	height: number
	key?: string
}

/**
 * The line that the marks of the letters of an open section draw together at
 * rest, in the soft tint of the section, as the dots. The dots replace it while they show. The line is 1 px wide, and each
 * dot has an odd width, and each one centers with auto margins. Thus each
 * one has the same half pixel offset, and each one snaps to the same device
 * pixel, so the dots are exactly on the line.
 */
const LINE =
	'before:absolute before:inset-0 before:mx-auto before:w-px before:bg-current/40 dark:before:bg-current/55 forced-colors:before:bg-[CanvasText]'

/** The delay between the dots of two neighbor letters as they show, in seconds. */
const REVEAL_STAGGER = 0.012

/**
 * One mark of the rail: the dot of a letter, in a soft tint of its section,
 * or the icon of a section, tinted. The icon of the active section has a
 * wash only while its section is `revealed`. A dot shows only while its
 * section is `revealed`, after `delay` seconds, so that the dots show from
 * the entry under the pointer outward. The bubble shows its letter.
 */
function Mark({
	entry,
	active,
	revealed,
	delay,
}: {
	entry: RailEntry
	active: boolean
	revealed: boolean
	delay: number
}) {
	const { ink, wash } = sectionTint(entry.section)

	if (entry.letter !== undefined) {
		return (
			<m.span
				className={cn(
					'absolute inset-0 m-auto size-1.25 rounded-full bg-current/40 dark:bg-current/55 forced-colors:bg-[CanvasText]',
					ink,
				)}
				initial={false}
				animate={{ scale: revealed ? 1 : 0 }}
				transition={revealed ? { ...ugoki.spring.snap, delay } : ugoki.spring.snap}
			/>
		)
	}

	return (
		<span
			className={cn(
				'flex h-full max-h-6 w-6 items-center justify-center rounded-md',
				ink,
				active && revealed && `${wash} ${sen.forced.outline}`,
			)}
		>
			<Icon icon={sectionIcon(entry.section)} size={16} />
		</span>
	)
}

/**
 * The index rail. Each page item in `bodyRef` carries `data-rail-mark` with
 * the key of its letter ({@link toKey}, {@link getInitial}). The title of a
 * closed section carries the folder of the section. Each section carries the
 * folder in `data-docs-section`.
 *
 * The rail is for a pointer only. A keyboard and a screen reader get to a page
 * with the search and the arrow keys of the sidebar, so the rail is hidden from
 * the accessibility tree and its marks are not in the Tab order.
 *
 * At rest, an open section shows a line with one dot for the current letter.
 * While a gesture holds the rail, or while a mouse is on it, the section under
 * the pointer shows the dots of its letters in place of its line. A rail too short for the letters shows the sections only,
 * and a rail too short for the sections shows no mark.
 *
 * @param isOpen - Whether a section is open, which gives it a dot for each letter.
 */
export function IndexRail({
	sections,
	isOpen,
	bodyRef,
}: {
	sections: readonly RailSection[]
	isOpen: (section: string) => boolean
	bodyRef: RefObject<HTMLDivElement | null>
}) {
	const intl = useIntl()

	// The height of the rail, in rem. A server render and jsdom make no measure.
	const [room, setRoom] = useState<number | undefined>(undefined)

	const entries = fitEntries(sections, isOpen, room)

	const weights = getHeights(entries, room)

	const railRef = useRef<HTMLDivElement>(null)

	const paths = use(PathnameContext)

	// The key of the page that is current at the mount. The server and the
	// hydration read the same path, so they render the same mark.
	const [mountMark] = useState(() => currentMark(sections, paths))

	const [active, setActive] = useState(mountMark)

	// A dot has no letter, and a touch covers the mark under the finger, so a
	// gesture shows the entry in a bubble at the side of the rail. The bubble
	// shows when the gesture slides to a second entry, or when it stays for
	// `HOLD_DELAY`.
	const [bubble, setBubble] = useState(false)

	// The dots show with the bubble, or while a mouse is on the rail. Thus a tap
	// jumps with no flash of the dots, and a hold or a slide shows them.
	const [hovered, setHovered] = useState(false)

	// Only the section under the pointer shows its dots. They show from the
	// entry where the pointer came to the section outward.
	const [aim, setAim] = useState<Aim | undefined>(undefined)

	const revealed = bubble || hovered ? aim?.section : undefined

	// Aims at the section of the entry at `mark`. A move in the same section keeps the origin.
	const aimAt = (mark: number) => {
		const section = entries[mark]?.section

		if (section === undefined) return

		setAim((current) => (current?.section === section ? current : { section, origin: mark }))
	}

	// Aims at the entry under the mouse at `y` on the track.
	const hover = (event: PointerEvent<HTMLDivElement>) => {
		const { top, height } = event.currentTarget.getBoundingClientRect()

		aimAt(entryAt(event.clientY, top, height, weights))
	}

	// The timer of a touch that shows the bubble. It clears on the unmount, so a
	// gesture that the unmount interrupts does not show the bubble later.
	const hold = useTimeout()

	const gesture = useRef<Gesture | undefined>(undefined)

	// The scroll position that the last jump, or the mount, gave the body. The
	// mark of the jump stays active while the body stays there, because the
	// body cannot bring a page near its end to the top. A scroll to another
	// position clears it.
	const rest = useRef<number | undefined>(undefined)

	const cursor = useDragCursorHold('pointer')

	// The pointer of the gesture. While a pen drags, the touch of a palm is a primary
	// press too, and it does not start, move, or end the gesture.
	const [press] = useState(createPressOwner)

	useEffect(() => {
		const body = bodyRef.current

		if (!body) return

		const follow = () => {
			if (rest.current === body.scrollTop) return

			rest.current = undefined

			setActive(markAtTop(body))
		}

		// The mark of the current page stays at the first scroll of the body.
		// Without one, the rail reads the mark at the top.
		if (mountMark === undefined) follow()
		else rest.current = body.scrollTop

		body.addEventListener('scroll', follow, { passive: true })

		return () => body.removeEventListener('scroll', follow)
	}, [bodyRef, mountMark])

	useEffect(() => {
		const rail = railRef.current

		if (!rail) return

		// The observer reports the first size after `observe`, so the effect does not
		// read the size itself. A mark scales with the font size of the root.
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return

			const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

			setRoom(entry.contentRect.height / rem)
		})

		observer.observe(rail)

		return () => observer.disconnect()
	}, [])

	const select = (y: number) => {
		const body = bodyRef.current

		const current = gesture.current

		if (!body || !current) return

		const mark = entryAt(y, current.top, current.height, weights)

		const entry = entries[mark]

		if (entry === undefined || toKey(entry) === current.key) return

		aimAt(mark)

		// A slide to a second entry shows the bubble before the timer does.
		if (current.key !== undefined && hold.pending()) {
			hold.clear()

			setBubble(true)
		}

		current.key = toKey(entry)

		scrollToEntry(body, entry)

		rest.current = body.scrollTop

		setActive(current.key)
	}

	const end = (event: PointerEvent<HTMLDivElement>) => {
		if (!press.owns(event)) return

		press.release()

		hold.clear()

		gesture.current = undefined

		cursor.end()

		setBubble(false)
	}

	const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (!press.claim(event)) return

		// The press keeps the focus where it is and starts no text selection.
		event.preventDefault()

		const { top, height } = event.currentTarget.getBoundingClientRect()

		gesture.current = { top, height }

		hold.set(() => setBubble(true), HOLD_DELAY)

		// The capture keeps the moves of the gesture on the rail when the pointer
		// leaves it, so the gesture ends on the rail too.
		event.currentTarget.setPointerCapture(event.pointerId)

		cursor.start()

		select(event.clientY)
	}

	// A letter of a closed section has no dot, so the mark of the letter is its section.
	const shown = entries.some((entry) => toKey(entry) === active) ? active : active?.split('/')[0]

	const index = entries.findIndex((entry) => toKey(entry) === shown)

	const activeEntry = entries[index]

	return (
		<div ref={railRef} aria-hidden data-slot="index-rail" className="flex flex-col justify-center">
			{entries.length > 0 && (
				<ActiveIndicatorScope orientation="vertical">
					<div
						data-slot="index-rail-track"
						// The press area reaches 0.5rem past each side of the track: the gap to
						// the body and the rest of the sidebar to its edge. The track is 1.75rem
						// wide, so the area is 2.75rem (44 px), the size of a touch target.
						className="relative flex min-h-0 cursor-pointer touch-none select-none flex-col [-webkit-touch-callout:none] after:absolute after:inset-y-0 after:-inset-x-2"
						onPointerEnter={(event) => {
							if (event.pointerType !== 'mouse') return

							hover(event)

							setHovered(true)
						}}
						onPointerLeave={(event) => {
							if (event.pointerType === 'mouse') setHovered(false)
						}}
						onPointerDown={onPointerDown}
						onPointerMove={(event) => {
							if (press.owns(event)) select(event.clientY)
							else if (event.pointerType === 'mouse') hover(event)
						}}
						onPointerUp={end}
						onPointerCancel={end}
						onLostPointerCapture={end}
					>
						{entries.map((entry, mark) => (
							<span
								key={toKey(entry)}
								data-mark={toKey(entry)}
								data-active={dataAttr(mark === index)}
								// The letters of a section that the root marks as closed hide until the stored state applies (`sectionRules`).
								data-docs-rail={entry.letter === undefined ? undefined : entry.section}
								// The heights are `ICON`, `DOT`, and `MIN_DOT` of `getHeights`.
								className={cn(
									'flex w-7 items-center justify-center',
									entry.letter === undefined
										? 'h-7 shrink-0'
										: cn(
												'relative h-3 min-h-1.5 shrink',
												sectionTint(entry.section).ink,
												entry.section !== revealed && LINE,
											),
								)}
							>
								<Mark
									entry={entry}
									active={mark === index}
									revealed={entry.section === revealed}
									delay={Math.abs(mark - (aim?.origin ?? 0)) * REVEAL_STAGGER}
								/>
								{/* The dot of the current letter, in the solid tint of its section. It is
								in the mark, so the first paint puts it there also when the root hides the
								letters of a closed section above it. It glides to the next mark. */}
								{mark === index && entry.letter !== undefined && (
									<ActiveIndicator
										className={cn(
											// The fill of the indicator has a dark variant, so the ink replaces it in each theme.
											'm-auto size-1.75 bg-current dark:bg-current',
											sectionTint(entry.section).ink,
											sen.forced.mark,
										)}
									/>
								)}
							</span>
						))}
						<Flex
							as="span"
							align="center"
							justify="center"
							gap="sm"
							data-slot="index-rail-bubble"
							data-visible={dataAttr(bubble && activeEntry !== undefined)}
							// The center of the active entry.
							style={{ top: `${getCenter(Math.max(index, 0), weights) * 100}%` }}
							className={cn(
								'pointer-events-none absolute end-full me-8 h-12 min-w-12 -translate-y-1/2 scale-75 whitespace-nowrap rounded-full bg-zinc-900 ps-3 pe-4 font-semibold text-white opacity-0 shadow-lg transition-[opacity,scale] duration-150 ease-out data-visible:scale-100 data-visible:opacity-100 motion-reduce:transition-none dark:bg-white dark:text-zinc-900',
								activeEntry?.letter === undefined ? 'text-base' : 'text-xl',
								sen.forced.outline,
							)}
						>
							{/* The icon tells the section of a letter, as `C` of the components from `C` of the modules. */}
							{activeEntry && (
								<>
									<Icon icon={sectionIcon(activeEntry.section)} size={20} />
									{activeEntry.letter ?? sectionLabel(intl, activeEntry.section)}
								</>
							)}
						</Flex>
					</div>
				</ActiveIndicatorScope>
			)}
		</div>
	)
}
