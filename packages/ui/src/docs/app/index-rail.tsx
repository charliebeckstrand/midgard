import { type PointerEvent, type RefObject, use, useEffect, useRef, useState } from 'react'
import { cn, dataAttr } from 'ui/core'
import { Flex } from 'ui/flex'
import { useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { useIntl } from 'ui/primitives/intl'
import { useDragCursorHold } from '../../hooks/use-drag-cursor.ts'
import { PathnameContext, type PathnameStore } from '../../primitives/current/context.ts'
import { sen } from '../../recipes/kiso/index.ts'
import { clamp } from '../../utilities/clamp.ts'
import { createPressOwner } from '../../utilities/primary-press.ts'
import type { PageLink } from '../plugin/pages.ts'
import { sectionLabel } from './app-messages.ts'
import { sectionIcon, sectionTint } from './section-icon.tsx'

// The index rail at the side of the sidebar body. It has a mark for each
// section, with the icon of the section, in the order of the sidebar. While
// the first section, the components, is open, a mark for each letter of its
// pages follows its icon. A press on a mark scrolls the body to the section or
// to the first page with the letter, and a slide along the rail follows the
// finger from mark to mark. The rail shows the mark of the item at the top of
// the body: the letter of a component, or the section of another page or of a
// closed section, and mutes the other marks. A muted letter keeps 4.5:1 on the
// sidebar, because each letter is a target. An icon keeps 3:1.
//
// The rail starts on the mark of the current page, so the server markup
// paints it. The first layout puts the current row at the top of the body
// (`SidebarItem`), so the mark at the top is that mark. The mark stays until
// the body scrolls, as after a jump, because a page near the end of the body
// cannot come to the top.
//
// A short rail has no space for each mark. Then the rail collapses: it shows
// some of the marks, with a dot between two of them, and a slide still gets
// to each mark. A rail with no space for the fewest marks shows no mark.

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

/** One entry of the rail: a section, or a letter of the pages of the first section. */
export type RailEntry = { section: string; letter?: string }

/**
 * The key of an entry: its letter, or the folder of its section. A page item
 * and the title of a closed section carry the key in `data-rail-mark`. A letter
 * is one upper case character, and a folder is a lower case word, so no key is
 * both.
 */
const toKey = (entry: RailEntry) => entry.letter ?? entry.section

/**
 * The entries of a rail for `sections`: each section, and after the first
 * section each letter of its pages when `lettered`.
 */
export function getEntries(sections: readonly RailSection[], lettered: boolean): RailEntry[] {
	return sections.flatMap(({ section, links }, index) => [
		{ section },
		...(index === 0 && lettered ? getLetters(links).map((letter) => ({ section, letter })) : []),
	])
}

/** The smallest height of a mark of the rail, in rem. A letter of the rail is 0.75rem high. */
const MIN_SLOT = 0.875

/** The fewest marks that a collapsed rail shows: three entries, with a dot between two of them. */
export const MIN_MARKS = 5

/**
 * The marks of a rail with space for `slots` marks. Each mark is an entry, or
 * `undefined` for a dot. When each entry fits, the marks are the entries.
 *
 * When some entries do not fit, the marks are an odd count of slots or fewer.
 * Each even mark is an entry, and each odd mark is a dot. The first mark is
 * the first entry, the last mark is the last entry, and the other entries
 * divide the gap between them equally. Below {@link MIN_MARKS}, there is no mark.
 */
export function getMarks<T>(entries: readonly T[], slots: number): (T | undefined)[] {
	if (slots >= entries.length) return [...entries]

	if (slots < MIN_MARKS) return []

	const count = slots % 2 === 0 ? slots - 1 : slots

	return Array.from({ length: count }, (_, mark) =>
		mark % 2 === 0 ? entries[slotToEntry(mark, count, entries.length)] : undefined,
	)
}

/**
 * The position of the entry at `index` on a rail of `slots` marks, in marks.
 * The center of the first mark is 0, and the center of the last mark is
 * `slots - 1`. The entries divide that distance equally.
 */
export function entryToSlot(index: number, slots: number, count: number): number {
	return count < 2 ? 0 : (index * (slots - 1)) / (count - 1)
}

/** The index of the entry nearest to `slot`, the inverse of {@link entryToSlot}. */
function slotToEntry(slot: number, slots: number, count: number): number {
	const index = slots < 2 ? 0 : Math.round((slot * (count - 1)) / (slots - 1))

	return clamp(index, 0, count - 1)
}

/**
 * The index of the entry under `y` on a rail of `slots` marks and `count`
 * entries. The center of a mark selects its entry, so a press on a mark
 * selects that entry. A point between two marks selects the entry nearest to
 * it in {@link entryToSlot}.
 *
 * When each entry has a mark, the rail divides its height into one equal band
 * for each entry, with no gap between two bands, so each point selects
 * exactly one entry. A point above the rail selects the first entry, and a
 * point below it selects the last entry.
 */
export function entryAt(
	y: number,
	top: number,
	height: number,
	slots: number,
	count: number,
): number {
	return slotToEntry(((y - top) / height) * slots - 0.5, slots, count)
}

/**
 * The element that a jump to `entry` brings to the top of `body`: the section
 * of a section entry, or the item of the first page with a letter. When that
 * item is the first in its section, the section comes to the top instead, so
 * that the title of the section comes with the first page. A page name is a
 * word of the code (`plugin/pages.ts`), and a section is a folder, so the key
 * needs no escape in the selector.
 */
function getAnchor(body: HTMLElement, entry: RailEntry): Element | undefined | null {
	const section = body.querySelector(`[data-docs-section="${entry.section}"]`)

	if (entry.letter === undefined) return section

	const item = body
		.querySelector(`[data-rail-mark="${entry.letter}"]`)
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
 * The key of the current page in `sections`, from the path of `UIProvider`:
 * its letter in the first section, or else its section. Without a current
 * page, there is no key.
 */
function currentMark(
	sections: readonly RailSection[],
	paths: PathnameStore | undefined,
): string | undefined {
	for (const [index, { section, links }] of sections.entries()) {
		const page = paths && links.find((candidate) => paths.exact.get(candidate.path))

		if (page) return index === 0 ? getInitial(page) : section
	}

	return undefined
}

/**
 * How long a touch stays on the rail before the bubble shows, in milliseconds.
 * A tap ends sooner, so a tap does not flash the bubble.
 */
export const HOLD_DELAY = 250

/** One gesture on the rail: the measure of the rail, and the key of the entry that the gesture selected last. */
type Gesture = {
	top: number
	height: number
	key?: string
}

/** One mark of the rail: the letter, or the icon of the section, tinted, with a wash when active. */
function Mark({ entry, active }: { entry: RailEntry | undefined; active: boolean }) {
	if (!entry) return '•'

	if (entry.letter !== undefined) return entry.letter

	const { ink, wash } = sectionTint(entry.section)

	return (
		<span
			className={cn(
				'flex h-full max-h-5.5 w-5.5 items-center justify-center rounded-md',
				ink,
				active && `${wash} ${sen.forced.outline}`,
			)}
		>
			<Icon icon={sectionIcon(entry.section)} size={14} />
		</span>
	)
}

/**
 * The index rail. Each page item in `bodyRef` carries `data-rail-mark` with
 * its key: its letter ({@link getInitial}) in the first section, or else the
 * folder of its section. The title of a closed section carries the folder of
 * the section. Each section carries the folder in `data-docs-section`.
 *
 * The rail is for a pointer only. A keyboard and a screen reader get to a page
 * with the search and the arrow keys of the sidebar, so the rail is hidden from
 * the accessibility tree and its marks are not in the Tab order.
 *
 * @param lettered - Whether the first section is open, which gives it a mark for each letter.
 */
export function IndexRail({
	sections,
	lettered,
	bodyRef,
}: {
	sections: readonly RailSection[]
	lettered: boolean
	bodyRef: RefObject<HTMLDivElement | null>
}) {
	const intl = useIntl()

	const entries = getEntries(sections, lettered)

	// The count of marks that the height of the rail holds. Before the first
	// measure, which a server render and jsdom do not make, each entry shows.
	const [slots, setSlots] = useState<number | undefined>(undefined)

	const marks = getMarks(entries, slots ?? entries.length)

	// A collapsed rail hides some entries, so the bubble shows the entry for a mouse too.
	const collapsed = marks.length < entries.length

	const railRef = useRef<HTMLDivElement>(null)

	const paths = use(PathnameContext)

	// The key of the page that is current at the mount. The server and the
	// hydration read the same path, so they render the same mark.
	const [mountMark] = useState(() => currentMark(sections, paths))

	const [active, setActive] = useState(mountMark)

	// A touch covers the mark under the finger, so a slide by touch shows the
	// entry in a bubble at the side of the rail. The bubble shows when the slide
	// gets to a second entry, or when the touch stays for `HOLD_DELAY`.
	const [bubble, setBubble] = useState(false)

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

			setSlots(Math.floor(entry.contentRect.height / (MIN_SLOT * rem)))
		})

		observer.observe(rail)

		return () => observer.disconnect()
	}, [])

	const select = (y: number) => {
		const body = bodyRef.current

		const current = gesture.current

		if (!body || !current) return

		const entry = entries[entryAt(y, current.top, current.height, marks.length, entries.length)]

		if (entry === undefined || toKey(entry) === current.key) return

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

		if (event.pointerType !== 'mouse' || collapsed) hold.set(() => setBubble(true), HOLD_DELAY)

		// The capture keeps the moves of the gesture on the rail when the pointer
		// leaves it, so the gesture ends on the rail too.
		event.currentTarget.setPointerCapture(event.pointerId)

		cursor.start()

		select(event.clientY)
	}

	const first = sections[0]

	// While the first section is closed, its letters have no mark, so the mark of a letter is the section.
	const shown =
		!lettered && first && active !== undefined && getLetters(first.links).includes(active)
			? first.section
			: active

	const index = entries.findIndex((entry) => toKey(entry) === shown)

	const activeEntry = entries[index]

	// The position of the active entry on the rail, in marks. A collapsed rail can
	// hide the active entry, so the mark nearest to it shows as active.
	const position = entryToSlot(Math.max(index, 0), marks.length, entries.length)

	const activeMark = index === -1 ? -1 : Math.round(position)

	return (
		<div ref={railRef} aria-hidden data-slot="index-rail" className="flex flex-col justify-center">
			{marks.length > 0 && (
				<div
					data-slot="index-rail-track"
					className="relative flex min-h-0 cursor-pointer touch-none select-none flex-col [-webkit-touch-callout:none]"
					onPointerDown={onPointerDown}
					onPointerMove={(event) => {
						if (press.owns(event)) select(event.clientY)
					}}
					onPointerUp={end}
					onPointerCancel={end}
					onLostPointerCapture={end}
				>
					{marks.map((entry, mark) => (
						<span
							// A dot has no entry, and its position is fixed for each count of marks.
							key={entry ? toKey(entry) : `dot-${mark}`}
							data-mark={entry && toKey(entry)}
							data-active={dataAttr(mark === activeMark)}
							// The letters of a section that the root marks as closed hide until the stored state applies (`sectionRules`).
							data-docs-rail={entry?.letter === undefined ? undefined : entry.section}
							className="flex h-6 min-h-3.5 w-7 shrink items-center justify-center font-medium text-xs/none text-zinc-600 transition-colors not-data-active:hover:text-zinc-800 data-active:font-semibold data-active:text-zinc-950 motion-reduce:transition-none dark:text-zinc-400 dark:data-active:text-white dark:not-data-active:hover:text-zinc-200"
						>
							<Mark entry={entry} active={mark === activeMark} />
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
						style={{ top: `${((position + 0.5) / marks.length) * 100}%` }}
						className={cn(
							'pointer-events-none absolute end-full me-8 h-12 min-w-12 -translate-y-1/2 scale-75 whitespace-nowrap rounded-full bg-zinc-900 px-3 font-semibold text-white text-xl opacity-0 shadow-lg transition-[opacity,scale] duration-150 ease-out data-visible:scale-100 data-visible:opacity-100 motion-reduce:transition-none dark:bg-white dark:text-zinc-900',
							activeEntry?.letter === undefined && 'ps-3 pe-4 text-base',
							sen.forced.outline,
						)}
					>
						{activeEntry?.letter ??
							(activeEntry && (
								<>
									<Icon icon={sectionIcon(activeEntry.section)} size={20} />
									{sectionLabel(intl, activeEntry.section)}
								</>
							))}
					</Flex>
				</div>
			)}
		</div>
	)
}
