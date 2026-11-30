import { type RefObject, use, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { PathnameContext } from '../../../primitives/current/context.ts'
import { forceStyleFlush } from '../../../utilities/force-style-flush.ts'
import { currentMark, getStops, markAt, scrollToEntry } from './body.ts'
import { dotAt, type RailEntry, type RailSection, readingLine, toKey } from './model.ts'

/**
 * Puts `dot` at `offset` px from the center of its mark, and makes its next
 * move a glide (`data-gliding`). The glide ends with its transition. Under a
 * reduced-motion preference, the dot has no transition, so it moves at once.
 */
function glide(dot: HTMLElement, offset: number) {
	dot.style.translate = `0 ${offset}px`

	// The browser takes the start of the glide before the transition starts.
	forceStyleFlush()

	dot.dataset.gliding = ''

	// A move in the glide changes its target, and the glide ends at the last target.
	dot.addEventListener('transitionend', () => delete dot.dataset.gliding, { once: true })
}

/** The line of `body` that the rail follows (`readingLine`). */
const readLine = (body: HTMLElement) =>
	readingLine(body.scrollTop, body.clientHeight, body.scrollHeight)

/**
 * The active mark of the index rail, and the place of its dot. The active
 * mark is the key of the item at the line of `bodyRef` (`readingLine`), or of
 * the last jump. `jump` scrolls the body to an entry and makes its mark active.
 *
 * The dot is in the active mark. In a section, it moves with the scroll of the
 * body, in each frame, from the center of one letter to the center of the next
 * (`getStops`, `dotAt`). Thus a letter that no page starts with does not stop
 * the dot, and the dot has no delay. It moves with no animation, so it stays
 * with the finger. When the item at the line goes into another section, the
 * dot glides across the icon or the gap to the first letter of that section,
 * in the tint of that section.
 *
 * The rail starts on the mark of the current page, so the server markup paints
 * it. The first layout puts the current row at the top of the body
 * (`SidebarItem`), so the mark at the top is that mark. The mark stays, with
 * its dot at its center, until the body scrolls, as after a jump, because a
 * page near the end of the body cannot come to the top.
 */
export function useRailActive(
	sections: readonly RailSection[],
	entries: readonly RailEntry[],
	bodyRef: RefObject<HTMLDivElement | null>,
	trackRef: RefObject<HTMLDivElement | null>,
) {
	const paths = use(PathnameContext)

	// The key of the page that is current at the mount. The server and the
	// hydration read the same path, so they render the same mark.
	const [mountMark] = useState(() => currentMark(sections, paths))

	const [active, setActive] = useState(mountMark)

	// The scroll position that the last jump, or the mount, gave the body. The
	// mark of the jump stays active while the body stays there, because the
	// body cannot bring a page near its end to the top. A scroll to another
	// position clears it.
	const rest = useRef<number | undefined>(undefined)

	// The section of the dot and its place on the track at the last placement.
	const placed = useRef<{ section: string; y: number } | undefined>(undefined)

	// Moves the dot from the center of its mark to its place for the line of the
	// body, between the stops of the section of its mark. Thus the dot moves
	// with the scroll in its section, and it stays at the first or the last
	// letter of the section outside them. While the body rests where a jump or
	// the mount left it, the dot stays at the center of its mark.
	//
	// When the mark of the dot goes into another section, the dot glides from
	// its last place, across the icon or the gap, to its new place.
	const place = useEffectEvent(() => {
		const body = bodyRef.current

		const track = trackRef.current

		const dot = track?.querySelector<HTMLElement>('[data-slot="index-rail-dot"]')

		const mark = dot?.closest<HTMLElement>('[data-mark]')

		const section = mark?.dataset.mark?.split('/')[0]

		if (!body || !track || !dot || !mark || !section) return

		const host = mark.getBoundingClientRect()

		const center = (host.top + host.bottom) / 2 - track.getBoundingClientRect().top

		const letters = entries.filter(
			(entry) => entry.section === section && entry.letter !== undefined,
		)

		const y =
			rest.current === body.scrollTop
				? center
				: (dotAt(readLine(body), getStops(body, track, letters)) ?? center)

		const from = placed.current

		placed.current = { section, y }

		if (from && from.section !== section && from.y !== y) glide(dot, from.y - center)

		dot.style.translate = y === center ? '' : `0 ${y - center}px`
	})

	// A layout effect, before the placement below: the mount sets the rest of the
	// mount mark before the first placement, so the dot stays where the server
	// painted it.
	useLayoutEffect(() => {
		const body = bodyRef.current

		if (!body) return

		const follow = () => {
			if (rest.current === body.scrollTop) return

			rest.current = undefined

			setActive(markAt(body, readLine(body)))

			place()
		}

		// The mark of the current page stays at the first scroll of the body.
		// Without one, the rail reads the mark at the top.
		if (mountMark === undefined) follow()
		else rest.current = body.scrollTop

		body.addEventListener('scroll', follow, { passive: true })

		return () => body.removeEventListener('scroll', follow)
	}, [bodyRef, mountMark])

	// A render can move the dot to another mark, or change the marks, so the dot
	// takes its place again before the paint.
	useLayoutEffect(() => {
		place()
	})

	const jump = (entry: RailEntry) => {
		const body = bodyRef.current

		if (!body) return

		scrollToEntry(body, entry)

		rest.current = body.scrollTop

		setActive(toKey(entry))
	}

	return { active, jump }
}
