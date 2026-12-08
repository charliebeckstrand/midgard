import { calcGeneratorDuration, spring } from 'motion'
import type { PointerEvent } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTimeout } from 'ui/hooks'
import { useDragCursorHold } from '../../../hooks/use-drag-cursor.ts'
import type { AxisGate } from '../../../primitives/touch/touch-axis-intent.ts'
import { createAxisGate } from '../../../primitives/touch/touch-axis-intent.ts'
import { claimEscape } from '../../../utilities/layer-stack.ts'
import { createPressOwner } from '../../../utilities/primary-press.ts'
import type { Band, RailEntry } from './model.ts'
import { bandAt, toKey } from './model.ts'
import { DOT_SPRING } from './rail-section.tsx'

/**
 * How long a touch stays on the rail before the bubble and the dots show, in
 * milliseconds. A tap ends sooner, so a tap does not flash them.
 */
export const HOLD_DELAY = 250

/**
 * The time in which the dot of a letter shows, in milliseconds. It is the time
 * in which Motion brings the spring of the dot (`DOT_SPRING`) to rest. The dot
 * under the pointer shows first, and the bubble of a mouse waits for this
 * time. The value follows the spring when the spring changes.
 */
export const DOT_REVEAL = calcGeneratorDuration(spring({ ...DOT_SPRING, keyframes: [0, 1] }))

/**
 * The section under the pointer, and the place where the pointer came to it:
 * the index of a letter of the section, or -1 for its icon. The dots of the
 * section show from that place outward.
 */
export type Aim = { section: string; from: number }

/**
 * One gesture on the rail: its one-axis gate (`createAxisGate`), the top of
 * the track, the band of each mark, whether a mouse makes it, the key of the
 * entry that the gesture selected last, and the release of its claim of Escape
 * and of its context-menu listener.
 */
type Gesture = {
	gate: AxisGate
	top: number
	bands: Band[]
	mouse: boolean
	key?: string
	release: () => void
}

/**
 * The band of each mark of `entries` on `track`, in the order of the rail. A
 * mark that has no entry, as a letter of a section that closes, has no band.
 * A mark that the root hides has no box, and no band.
 */
function measure(track: HTMLElement, entries: readonly RailEntry[]): Band[] {
	const keys = new Set(entries.map(toKey))

	return Array.from(track.querySelectorAll<HTMLElement>('[data-mark]')).flatMap((mark) => {
		const key = mark.dataset.mark

		const box = mark.getBoundingClientRect()

		return key !== undefined && keys.has(key) && box.height > 0
			? [{ key, top: box.top, bottom: box.bottom }]
			: []
	})
}

/**
 * The gestures of the index rail on its track, for `entries`. A press selects
 * the entry under it, and a slide follows the pointer from mark to mark. Each
 * selection calls `onSelect`, and the entry of the last selection is
 * `selected`. The bubble shows when the gesture slides to a
 * second entry, or when it stays for {@link HOLD_DELAY}. The entry under a
 * mouse is `pointed`, also while the mouse presses. Its bubble shows when the
 * mouse stays on the track for {@link DOT_REVEAL}, the time in which a dot
 * shows. Thus a mouse that crosses the rail on its way to the sidebar shows no
 * bubble. `bubble` tells whether it shows.
 * The bubble shows `shown`, the entry of the last selection or of the last
 * hover. It keeps that entry as it fades, so the bubble of a hover does not
 * change to the last selection when the mouse leaves. `at` is the center of
 * the `shown` mark, from the top of the track.
 *
 * The rail is `revealed` with the bubble, or while a mouse is on the track.
 * Thus a tap jumps with no flash of the dots, and a hold or a slide shows
 * them. `revealed` is the section under the pointer, the only section that
 * shows its dots, and `from` is the place in it where the pointer came.
 *
 * A finger or a pen follows the one-axis touch rule. The track keeps the pans
 * along the inline axis (`hannou.drag.vertical`), and the slide starts only
 * when its gate (`createAxisGate`) gives a drag along the rail. Until then,
 * the press keeps the entry that it selected. A finger that moves more across
 * the rail is a pan of the browser, so the gesture ends. A pen that moves
 * across the rail keeps its wait. A mouse does not pan, so it slides from its
 * first move. Escape and the context menu of a mouse end the gesture at the
 * entry that it selected last, and the claim of Escape keeps a dialog around the rail open
 * ({@link claimEscape}).
 *
 * The rail measures each mark at the press, and at each move of a mouse, so
 * a band is the box of its mark. A section that collapses has its box only.
 */
export function useRailGesture(
	entries: readonly RailEntry[],
	onSelect: (entry: RailEntry) => void,
) {
	// A dot has no letter, and a touch covers the mark under the finger, so a
	// gesture shows the entry in a bubble at the side of the rail.
	const [bubble, setBubble] = useState(false)

	const [at, setAt] = useState(0)

	// The key of the entry that the last press or slide selected. Its mark has
	// `data-selected`.
	const [selected, setSelected] = useState<string | undefined>(undefined)

	const [hovered, setHovered] = useState(false)

	// Whether the mouse stayed on the track for `DOT_REVEAL`. The bubble of a
	// hover waits for it.
	const [dwelled, setDwelled] = useState(false)

	// The key of the entry under a mouse, also while the mouse presses. Its bubble
	// shows when the mouse stays on the track for `DOT_REVEAL`.
	const [pointed, setPointed] = useState<string | undefined>(undefined)

	// The key of the entry that the bubble shows: the last selection or the last
	// hover, whichever came last. It stays as the bubble fades.
	const [shown, setShown] = useState<string | undefined>(undefined)

	const [aim, setAim] = useState<Aim | undefined>(undefined)

	// The timer of a touch that shows the bubble. It clears on the unmount, so a
	// gesture that the unmount interrupts does not show the bubble later.
	const hold = useTimeout()

	// The timer of a mouse that comes onto the track. It clears on the unmount too.
	const dwell = useTimeout()

	const gesture = useRef<Gesture | undefined>(undefined)

	const cursor = useDragCursorHold('pointer')

	// The pointer of the gesture. While a pen drags, the touch of a palm is a primary
	// press too, and it does not start, move, or end the gesture.
	const [press] = useState(createPressOwner)

	const findEntry = (band: Band | undefined) =>
		band && entries.find((entry) => toKey(entry) === band.key)

	// Aims at the section of `entry`. A move in the same section keeps the place
	// where the pointer came. A new gesture and a new hover clear the aim first,
	// so the dots show from the place where they start.
	const aimAt = (entry: RailEntry) => {
		const from = entries
			.filter((candidate) => candidate.section === entry.section && candidate.letter !== undefined)
			.findIndex((candidate) => candidate.letter === entry.letter)

		setAim((current) =>
			current?.section === entry.section ? current : { section: entry.section, from },
		)
	}

	const select = (y: number) => {
		const current = gesture.current

		const band = current && bandAt(y, current.bands)

		const entry = findEntry(band)

		if (!current || !band || !entry || band.key === current.key) return

		aimAt(entry)

		// A slide to a second entry shows the bubble before the timer does.
		if (current.key !== undefined && hold.pending()) {
			hold.clear()

			setBubble(true)
		}

		current.key = band.key

		setSelected(band.key)

		setShown(band.key)

		// A mouse points at the mark that it holds, so the hover follows the slide.
		if (current.mouse) setPointed(band.key)

		setAt((band.top + band.bottom) / 2 - current.top)

		onSelect(entry)
	}

	// Aims at the entry under a mouse that is not pressed, and points the bubble at it.
	const hover = (event: PointerEvent<HTMLDivElement>) => {
		const track = event.currentTarget

		const band = bandAt(event.clientY, measure(track, entries))

		const entry = findEntry(band)

		if (!band || !entry) return

		aimAt(entry)

		setPointed(band.key)

		setShown(band.key)

		setAt((band.top + band.bottom) / 2 - track.getBoundingClientRect().top)
	}

	// A rail that leaves the page during a gesture releases its claim of Escape.
	useLayoutEffect(() => () => gesture.current?.release(), [])

	// Ends the gesture, and keeps the entry that it selected last.
	const finish = () => {
		gesture.current?.release()

		press.release()

		hold.clear()

		gesture.current = undefined

		cursor.end()

		setBubble(false)
	}

	const end = (event: PointerEvent<HTMLDivElement>) => {
		if (press.owns(event)) finish()
	}

	// Follows a press that moves. A finger or a pen slides only once it drags
	// along the rail, and a finger that moves across the rail ends the gesture.
	const slide = (event: PointerEvent<HTMLDivElement>) => {
		const current = gesture.current

		if (!current) return

		const intent = current.gate.read({ x: event.clientX, y: event.clientY })

		if (intent === 'pan') end(event)

		if (intent === 'drag') select(event.clientY)
	}

	const handlers = {
		onPointerEnter: (event: PointerEvent<HTMLDivElement>) => {
			if (event.pointerType !== 'mouse') return

			setAim(undefined)

			hover(event)

			setHovered(true)

			dwell.set(() => setDwelled(true), DOT_REVEAL)
		},
		onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
			if (event.pointerType !== 'mouse') return

			setHovered(false)

			dwell.clear()

			setDwelled(false)

			setPointed(undefined)
		},
		onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
			if (!press.claim(event)) return

			// The press keeps the focus where it is and starts no text selection.
			event.preventDefault()

			const track = event.currentTarget

			const mouse = event.pointerType === 'mouse'

			// Escape and the context menu of a mouse end the gesture at the entry that
			// it selected last, as they end a press of `useTouchAxis`. A touch that
			// holds still sends a context menu on Android, and the hold shows the
			// bubble. The claim keeps the Escape press from a dialog around the rail.
			const view = track.ownerDocument.defaultView ?? window

			if (mouse) view.addEventListener('contextmenu', finish, true)

			const releaseEscape = claimEscape({ view, onEscape: finish })

			gesture.current = {
				gate: createAxisGate(event, 'vertical'),
				top: track.getBoundingClientRect().top,
				bands: measure(track, entries),
				mouse,
				release: () => {
					view.removeEventListener('contextmenu', finish, true)

					releaseEscape()
				},
			}

			setAim(undefined)

			// A touch or a pen selects the entry, and its bubble follows the rules of a
			// press. A mouse keeps its hover through the press (`select`).
			if (!mouse) setPointed(undefined)

			hold.set(() => setBubble(true), HOLD_DELAY)

			// The capture keeps the moves of the gesture on the rail when the pointer
			// leaves it, so the gesture ends on the rail too.
			track.setPointerCapture(event.pointerId)

			cursor.start()

			select(event.clientY)
		},
		onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
			if (press.owns(event)) slide(event)
			else if (event.pointerType === 'mouse') hover(event)
		},
		onPointerUp: end,
		onPointerCancel: end,
		onLostPointerCapture: end,
	}

	return {
		revealed: bubble || hovered ? aim?.section : undefined,
		from: aim?.from ?? -1,
		bubble: bubble || (dwelled && pointed !== undefined),
		selected,
		pointed,
		shown,
		at,
		handlers,
	}
}
