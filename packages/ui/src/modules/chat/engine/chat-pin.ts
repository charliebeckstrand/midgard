/**
 * The rules of the pin of a chat scroller, such as a transcript or the scroll
 * region of an activity log: whether the scroller follows its end, and what
 * scroll each event causes. `useChatPin` is the React shell above them: it
 * reads the DOM, it sends the events, and it runs the scroll that each
 * transition returns.
 *
 * No rule here reads the DOM. Each event carries the facts that the rule
 * needs, so a test can step the pin through a sequence of events.
 */

/**
 * The state of the pin.
 *
 * @internal
 */
export type ChatPinState = {
	/** Whether the scroller follows its end. Only the reader releases it. */
	pinned: boolean
	/**
	 * Whether the reader moved the scroll since the scroller last reached its
	 * end: a wheel, a touch drag, a key, or a press on the scrollbar. Only such
	 * a scroll releases the pin.
	 */
	reading: boolean
	/**
	 * Whether a glide to the end runs. The shell moves the glide with the end
	 * until it lands there, so the pin does not jump to the end meanwhile. The
	 * virtualizer of a transcript moves it, and the glide of an activity log
	 * aims again at each resize of the log.
	 */
	gliding: boolean
	/** The scroll offset at the last `scroll` event, or at the `open`. */
	top: number
}

/**
 * An event that the pin takes.
 *
 * - `read`: the reader moved the scroll, or is about to move it.
 * - `open`: the scroller has its first rows, and the scroll is now at `top`.
 *   A reader who scrolled the server paint away from the end keeps that place.
 * - `scroll`: the scroller sent a `scroll` event.
 * - `settle`: the end moved with no `scroll` event, as when a row or the viewport resizes.
 * - `arrive`: new rows came at the end. `sent` tells whether one of them is the reader's message.
 * - `newest`: the reader pressed the button that goes to the newest message. Only a transcript has it.
 *
 * `atEnd` tells whether the scroll is at its end now. `smooth` tells whether a
 * glide moves smoothly, as it does when the reader does not ask for reduced motion.
 *
 * @internal
 */
export type ChatPinEvent =
	| { type: 'read' }
	| { type: 'open'; top: number; atEnd: boolean }
	| { type: 'scroll'; top: number; atEnd: boolean }
	| { type: 'settle'; atEnd: boolean }
	| { type: 'arrive'; sent: boolean; atEnd: boolean; smooth: boolean }
	| { type: 'newest'; atEnd: boolean; smooth: boolean }

/**
 * The scroll that a transition asks for: none, a jump to the end, or a glide
 * to the end with the motion of the reader.
 *
 * @internal
 */
export type ChatPinScroll = 'none' | 'jump' | 'glide'

/** The state of a transition, and the scroll that it asks for. @internal */
export type ChatPinTransition = { state: ChatPinState; scroll: ChatPinScroll }

/** The pin of a scroller that has just mounted. @internal */
export const INITIAL_PIN: ChatPinState = { pinned: true, reading: false, gliding: false, top: 0 }

/**
 * The pin holds the end. A scroller at its end is pinned, whatever took it
 * there. That includes content that gets too short to overflow, as after a
 * branch switch, for which iOS sends no `scroll` event. A move that leaves a
 * pinned scroller short of its end, and that the reader did not make, jumps
 * back there. The virtualizer, the browser, or a resize can make such a move.
 */
function holdEnd(state: ChatPinState, atEnd: boolean): ChatPinTransition {
	if (atEnd)
		return { state: { ...state, pinned: true, reading: false, gliding: false }, scroll: 'none' }

	const scroll = state.pinned && !state.reading && !state.gliding ? 'jump' : 'none'

	return { state, scroll }
}

/**
 * Pins the scroller and glides to the end. A glide that starts at the end
 * moves nothing, and no `scroll` event ends it, so it does not count as a
 * glide that runs.
 */
function glideToEnd(state: ChatPinState, atEnd: boolean, smooth: boolean): ChatPinTransition {
	return { state: { ...state, pinned: true, gliding: smooth && !atEnd }, scroll: 'glide' }
}

/**
 * The next state of the pin after `event`, and the scroll that it asks for.
 *
 * @remarks
 * A `scroll` toward the start releases the pin only while the reader moves the
 * scroll. The virtualizer corrects the offset as rows measure, the browser
 * clamps it when the content gets shorter, and on iOS the virtualizer applies
 * some corrections as a later jump. None of these is the reader, so none of
 * them releases the pin.
 *
 * An `arrive` follows the new rows while the scroller is pinned. The
 * reader's own message pins it as well: the reader sent it, so they expect to
 * see it, wherever they had scrolled.
 *
 * @internal
 */
export function transitionPin(state: ChatPinState, event: ChatPinEvent): ChatPinTransition {
	switch (event.type) {
		case 'read':
			return { state: state.reading ? state : { ...state, reading: true }, scroll: 'none' }

		// A scroll of the reader before the mount released the pin.
		case 'open':
			return { state: { ...state, top: event.top, pinned: event.atEnd }, scroll: 'none' }

		case 'scroll': {
			const released = !event.atEnd && state.reading && event.top < state.top

			const next = { ...state, top: event.top, pinned: state.pinned && !released }

			return holdEnd(next, event.atEnd)
		}

		case 'settle':
			return holdEnd(state, event.atEnd)

		case 'arrive':
			if (!state.pinned && !event.sent) return { state, scroll: 'none' }

			return glideToEnd(state, event.atEnd, event.smooth)

		case 'newest':
			return glideToEnd(state, event.atEnd, event.smooth)
	}
}
