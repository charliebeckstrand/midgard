import { type RefObject, useEffect, useRef, useState } from 'react'
import { getEntries, getGroups, type RailSection, toKey } from './model.ts'
import { RailBubble } from './rail-bubble.tsx'
import { RailSectionMarks } from './rail-section.tsx'
import { useRailActive } from './use-rail-active.ts'
import { useRailGesture } from './use-rail-gesture.ts'

// The index rail at the side of the sidebar body. It has a mark for each
// section, with the icon of the section, in the order of the sidebar. Without
// the icons, the mark of a section is a small gap between two lines. While a
// section is open, a thin line follows its icon, with a band for each letter
// of its pages. A dot has no letter, so that the rail fits the height of a
// phone, and the bubble of a gesture or of a mouse shows the letter. The icons keep their
// height, and the letters share the rest of the rail. A press on a mark
// scrolls the body to the section or to the first page of the section with
// the letter, and a slide along the rail follows the finger from mark to mark.
//
// The rail follows the page at the top of the body. In a section, the dot
// moves with the scroll in each frame, from the center of one letter to the
// center of the next, so it has no delay and a missing letter does not stop
// it. Into another section, it glides across the icon or the gap. In the last
// view of the scroll, the line that the rail follows goes down to the bottom
// of the view, so the end of the scroll brings the dot to the last letter. At
// rest, the rail is calm: a dot on the line shows the place of the body, and a
// current section shows no mark. While a gesture holds the rail, or while a
// mouse is on it, the section under the pointer shows the dots of its letters
// in place of its line, and its icon has a wash when it is current. When the
// pointer goes to the icon or the line of another section, that section
// changes into its dots, and the last section changes back into its line. Each mark is a target, so a muted dot and an icon keep 3:1 on the
// sidebar. The dots move with Motion, and a reduced-motion preference skips
// the movement.
//
// The parts of the rail:
//
// - `model.ts`: the sections, the letters, the keys, the mark under a point, and the place of the dot.
// - `body.ts`: the link to the body of the sidebar.
// - `use-rail-active.ts`: the active mark and its dot, from the scroll of the body and the jumps.
// - `use-rail-gesture.ts`: the press, the hold, the slide, and the hover.
// - `rail-section.tsx`: the marks of one section, and the collapse of its letters.
// - `rail-bubble.tsx`: the bubble of a gesture or of a mouse.

/**
 * The height of the rail, in rem, from the size of `ref`. A server render and
 * jsdom make no measure. A mark scales with the font size of the root.
 */
function useRoom(ref: RefObject<HTMLDivElement | null>) {
	const [room, setRoom] = useState<number | undefined>(undefined)

	useEffect(() => {
		const rail = ref.current

		if (!rail) return

		// The observer reports the first size after `observe`, so the effect does not
		// read the size itself.
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return

			const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

			setRoom(entry.contentRect.height / rem)
		})

		observer.observe(rail)

		return () => observer.disconnect()
	}, [ref])

	return room
}

/**
 * The index rail. Each page item in `bodyRef` carries `data-rail-mark` with
 * the key of its letter (`toKey`, `getInitial`). Each section carries its
 * folder in `data-docs-section`.
 *
 * The rail is for a pointer only. A keyboard and a screen reader get to a page
 * with the search and the arrow keys of the sidebar, so the rail is hidden from
 * the accessibility tree and its marks are not in the Tab order.
 *
 * At rest, an open section shows a line with one dot for the current letter.
 * While a gesture holds the rail, or while a mouse is on it, the section under
 * the pointer shows the dots of its letters in place of its line. A rail too
 * short for the letters shows the sections only, and a rail too short for the
 * sections shows no mark.
 *
 * @param isOpen - Whether a section is open, which gives it a dot for each letter.
 * @param icons - Whether the mark of each section shows its icon, or is a gap.
 */
export function IndexRail({
	sections,
	isOpen,
	icons,
	bodyRef,
}: {
	sections: readonly RailSection[]
	isOpen: (section: string) => boolean
	icons: boolean
	bodyRef: RefObject<HTMLDivElement | null>
}) {
	const railRef = useRef<HTMLDivElement>(null)

	const trackRef = useRef<HTMLDivElement>(null)

	const groups = getGroups(sections, isOpen, useRoom(railRef), icons)

	const entries = getEntries(groups)

	const { active, slot, jump } = useRailActive(sections, entries, bodyRef, trackRef)

	const { revealed, from, bubble, pointed, at, handlers } = useRailGesture(entries, jump)

	// A letter of a closed section has no dot, so the mark of the letter is its section.
	const shown = entries.some((entry) => toKey(entry) === active) ? active : active?.split('/')[0]

	// Without the icons, the mark of a section is a gap that shows nothing, so a mouse on it shows no bubble.
	const hint = entries.find((entry) => toKey(entry) === pointed)

	const hinted = hint !== undefined && (icons || hint.letter !== undefined)

	return (
		<div ref={railRef} aria-hidden data-slot="index-rail" className="flex flex-col justify-center">
			{entries.length > 0 && (
				<div
					ref={trackRef}
					data-slot="index-rail-track"
					// The press area reaches 0.5rem past each side of the track: the gap to
					// the body and the rest of the sidebar to its edge. The track is 1.75rem
					// wide, so the area is 2.75rem (44 px), the size of a touch target.
					className="relative flex min-h-0 cursor-pointer touch-none select-none flex-col [-webkit-touch-callout:none] after:absolute after:inset-y-0 after:-inset-x-2"
					{...handlers}
				>
					{groups.map((group) => (
						<RailSectionMarks
							key={group.section}
							group={group}
							icons={icons}
							active={shown}
							slot={slot}
							pointed={pointed}
							revealed={group.section === revealed}
							from={from}
						/>
					))}
					{/* A mouse shows the bubble of the mark under it, and a press the bubble of its selection. */}
					<RailBubble
						entry={hinted ? hint : entries.find((entry) => toKey(entry) === shown)}
						visible={bubble || hinted}
						at={at}
					/>
				</div>
			)}
		</div>
	)
}
