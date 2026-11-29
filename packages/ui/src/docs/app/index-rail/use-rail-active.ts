import { type RefObject, use, useEffect, useRef, useState } from 'react'
import { PathnameContext } from '../../../primitives/current/context.ts'
import { currentMark, markAtTop, scrollToEntry } from './body.ts'
import { type RailEntry, type RailSection, toKey } from './model.ts'

/**
 * The active mark of the index rail: the key of the item at the top of
 * `bodyRef`, or of the last jump. `jump` scrolls the body to an entry and
 * makes its mark active.
 *
 * The rail starts on the mark of the current page, so the server markup paints
 * it. The first layout puts the current row at the top of the body
 * (`SidebarItem`), so the mark at the top is that mark. The mark stays until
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
	// mark of the jump stays active while the body stays there, because the
	// body cannot bring a page near its end to the top. A scroll to another
	// position clears it.
	const rest = useRef<number | undefined>(undefined)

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

	const jump = (entry: RailEntry) => {
		const body = bodyRef.current

		if (!body) return

		scrollToEntry(body, entry)

		rest.current = body.scrollTop

		setActive(toKey(entry))
	}

	return { active, jump }
}
