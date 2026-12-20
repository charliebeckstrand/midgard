import type { RefObject } from 'react'
import { useId } from 'react'
import { cn } from 'ui/core'
import { MotionRoot } from 'ui/primitives/motion'
import { holdTouchScroll } from '../../../primitives/touch/touch-axis-intent.ts'
import { hannou } from '../../../recipes/kiso/index.ts'
import { scrollToEntry } from './body.ts'
import type { RailMode } from './mode.ts'
import { RAIL_PARTS, railHeightRules } from './mode.ts'
import type { RailEntry, RailSection } from './model.ts'
import { getEntries, getGroups, getHeights, hasGap, toKey } from './model.ts'
import { RailBubble } from './rail-bubble.tsx'
import { RailSectionMarks } from './rail-section.tsx'
import { useRailGesture } from './use-rail-gesture.ts'

// The index rail at the side of the sidebar body. It has a mark for each
// section, with the icon of the section, in the order of the sidebar. Without
// the icons, a section has a small gap between two lines, which is not a mark,
// so the rail has the marks of the letters only. While a
// section is open, a thin line follows its icon, with a band for each letter
// of its pages. A dot has no letter, so that the rail fits the height of a
// phone, and the bubble of a gesture or of a mouse shows the letter. The icons keep their
// height, and the letters share the rest of the rail. A press on a mark
// scrolls the body to the section or to the first page of the section with
// the letter, and a slide along the rail follows the finger from mark to mark.
//
// The rail is for navigation only, and it does not follow the scroll of the
// body. At rest, the rail is calm: each open section shows its line. While a
// gesture holds the rail, or while a mouse is on it, the section under the
// pointer shows the dots of its letters in place of its line. The dot under a
// mouse has a tint halfway between the soft tint and the solid tint of the
// section, and the icon under a mouse has a wash. When the pointer goes to the icon or the line of another
// section, that section changes into its dots, and the last section changes
// back into its line. When a mouse comes onto the rail, its bubble waits for
// the time in which a dot shows. Thus a mouse that crosses the rail shows no
// bubble. Then the bubble follows the mouse at once. Each mark is a target, so
// a muted dot and an icon keep 3:1 on the sidebar. The dots move with Motion, and a reduced-motion preference skips
// the movement. The bubble of a mouse waits with reduced motion too, because
// the wait is for the intent of the mouse, not for the movement.
//
// The parts of the rail:
//
// - `model.ts`: the sections, the letters, the keys, and the mark under a point.
// - `mode.ts`: the choices of the rail, their parts, and the rules that hide parts.
// - `use-rail-mode.ts`: the stored choice of the reader.
// - `body.ts`: the element of the body that a jump brings to the top.
// - `use-rail-gesture.ts`: the press, the hold, the slide, and the hover.
// - `rail-section.tsx`: the marks of one section, and the collapse of its letters.
// - `rail-bubble.tsx`: the bubble of a gesture or of a mouse.

/**
 * The index rail. Each page item in `bodyRef` carries `data-rail-mark` with
 * the key of its letter (`toKey`, `getInitial`). Each section carries its
 * folder in `data-docs-section`.
 *
 * The rail is for a pointer only. A keyboard and a screen reader get to a page
 * with the search and the arrow keys of the sidebar, so the rail is hidden from
 * the accessibility tree and its marks are not in the Tab order.
 *
 * At rest, an open section shows a line. While a gesture holds the rail, or
 * while a mouse is on it, the section under the pointer shows the dots of its
 * letters in place of its line. A rail too short for the letters shows the
 * sections only, and a rail too short for the sections shows no mark. The
 * rail is a size container, and the rules of its height hide these parts
 * (`railHeightRules`). A row around the rail with a definite height can be a
 * size container too. There, a rail too short for the sections hides with its
 * room. Thus the server markup has each part, and the first paint
 * shows the parts that fit, with no measure. Until the stored state applies,
 * a section that the root marks as closed still counts in the heights. Thus a
 * short rail can show fewer parts until then.
 *
 * The rail is in the padding at the end of the sidebar, with a gap to the
 * body, while `parts` has a part. The room follows the choice and the rules of
 * the height only, and not the sections that are open. The server knows the
 * choice, and the rules of the height apply at the first paint, so the first
 * paint has the final room (CONVENTIONS §3.13). With no part, or on a rail
 * that hides with its room, the body keeps the padding.
 *
 * @param isOpen - Whether a section is open, which gives it a dot for each letter.
 * @param mode - The choice of the rail, which gives its parts (`RAIL_PARTS`). The parts are the mark of the icon of each section, or a gap, and the dots of the letters.
 */
export function IndexRail({
	sections,
	isOpen,
	mode,
	bodyRef,
}: {
	sections: readonly RailSection[]
	isOpen: (section: string) => boolean
	mode: RailMode
	bodyRef: RefObject<HTMLDivElement | null>
}) {
	const parts = RAIL_PARTS[mode]

	// The rules of the height select this rail only, because each copy of the sidebar has a rail.
	const id = useId()

	const groups = getGroups(sections, isOpen, parts)

	const entries = getEntries(groups, parts)

	const jump = (entry: RailEntry) => {
		if (bodyRef.current) scrollToEntry(bodyRef.current, entry)
	}

	const { revealed, from, bubble, selected, pointed, shown, at, handlers } = useRailGesture(
		entries,
		jump,
	)

	return (
		<div
			aria-hidden
			data-slot="index-rail"
			data-rail-id={id}
			// The gap is the `sm` gap of a flex row, and the end margin reaches into the padding of the sidebar.
			// The rail is as wide as a mark also when it shows no mark, so that the room does not change.
			// It is a size container for the rules of its height.
			className={cn(
				'flex flex-col justify-center',
				(parts.icons || parts.letters) &&
					'density-ms-[1,1.5,2,2.5,3] -me-4 w-7 @container-size [container-name:index-rail]',
			)}
		>
			<style>
				{railHeightRules(`[data-rail-id="${id}"]`, mode, (choice) =>
					getHeights(sections, isOpen, choice),
				)}
			</style>
			{entries.length > 0 && (
				<div
					ref={holdTouchScroll}
					data-slot="index-rail-track"
					// The press area reaches 0.5rem past each side of the track: the gap to
					// the body and the rest of the sidebar to its edge. The track is 1.75rem
					// wide, so the area is 2.75rem (44 px), the size of a touch target. A finger
					// slides along the rail, so the track keeps the pans along the inline axis
					// (`hannou.drag.vertical`).
					className={cn(
						'relative flex min-h-0 cursor-pointer select-none flex-col [-webkit-touch-callout:none] after:absolute after:inset-y-0 after:-inset-x-2',
						hannou.drag.vertical,
					)}
					{...handlers}
				>
					{/* The dots and the letters of each section animate with Motion. */}
					<MotionRoot>
						{groups.map((group, index) => (
							<RailSectionMarks
								key={group.section}
								group={group}
								icons={parts.icons}
								gap={hasGap(groups, index)}
								selected={selected}
								pointed={pointed}
								revealed={group.section === revealed}
								from={from}
							/>
						))}
					</MotionRoot>
					{/* A mouse that stays shows the bubble of the mark under it, and a press the bubble of its selection. */}
					<RailBubble
						entry={entries.find((entry) => toKey(entry) === shown)}
						visible={bubble}
						at={at}
					/>
				</div>
			)}
		</div>
	)
}
