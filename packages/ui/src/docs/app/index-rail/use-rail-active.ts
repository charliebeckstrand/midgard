import { type RefObject, use, useEffect, useRef, useState } from 'react'
import { PathnameContext } from '../../../primitives/current/context.ts'
import { currentMark, markAt, scrollToEntry } from './body.ts'
import { type RailEntry, type RailSection, readingLine, toKey } from './model.ts'

/**
 * The active mark of the index rail: the key of the item at the line of
 * `bodyRef` (`readingLine`), or of the last jump. `jump` scrolls the body to an
 * entry and makes its mark active. The rail shows the active mark only while
 * it is revealed, with the dot of the mark in the solid tint of its section.
 *
 * The rail starts on the mark of the current page, so the server markup has
 * it. The first layout puts the current row at the top of the body
 * (`SidebarItem`), so the mark at the line is that mark. The mark stays until
 * the body scrolls, as after a jump, because a page near the end of the body
 * cannot come to the top.
 */
export function useRailActive(
	sections: readonly RailSection[],
	bodyRef: RefObject<HTMLDivElement | null>,
) {
	const paths = use(PathnameContext)

	// The key of the page that is current at the mount. The server and the
	// hydration read the same path, so they render the same mark.
	const [mountMark] = useState(() => currentMark(sections, paths))

	const [active, setActive] = useState(mountMark)

	// The scroll position that the last jump, or the mount, gave the body. The
	// mark of the jump stays active while the body stays there. A scroll to
	// another position clears it.
	const rest = useRef<number | undefined>(undefined)

	useEffect(() => {
		const body = bodyRef.current

		if (!body) return

		const follow = () => {
			if (rest.current === body.scrollTop) return

			rest.current = undefined

			setActive(markAt(body, readingLine(body.scrollTop, body.clientHeight, body.scrollHeight)))
		}

		// The mark of the current page stays at the first scroll of the body.
		// Without one, the rail reads the mark at the line.
		if (mountMark === undefined) follow()
		else rest.current = body.scrollTop

		body.addEventListener('scroll', follow, { passive: true })

		return () => body.removeEventListener('scroll', follow)
	}, [bodyRef, mountMark])

	const jump = (entry: RailEntry) => {
		const body = bodyRef.current

		if (!body) return

		scrollToEntry(body, entry)

		rest.current = body.scrollTop

		setActive(toKey(entry))
	}

	return { active, jump }
}
