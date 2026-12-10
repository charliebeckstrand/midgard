// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ChatPinEvent, ChatPinState } from '../../modules/chat/engine/chat-transcript-pin'
import { INITIAL_PIN, transitionPin } from '../../modules/chat/engine/chat-transcript-pin'

/** Steps the pin through `events`, and gives the end state and each scroll. */
function run(events: ChatPinEvent[], from: ChatPinState = INITIAL_PIN) {
	let state = from

	const scrolls = events.map((event) => {
		const transition = transitionPin(state, event)

		state = transition.state

		return transition.scroll
	})

	return { state, scrolls }
}

/** A pin that the reader released: they scrolled up from 500 to 400. */
const released = run([
	{ type: 'open', top: 500, atEnd: true },
	{ type: 'read' },
	{ type: 'scroll', top: 400, atEnd: false },
]).state

describe('transitionPin', () => {
	it('starts pinned, with no reader input and no glide', () => {
		expect(INITIAL_PIN).toEqual({ pinned: true, reading: false, gliding: false, top: 0 })
	})

	it('opens released when the reader scrolled the server paint away from the end', () => {
		const { state, scrolls } = run([{ type: 'open', top: 200, atEnd: false }])

		expect(state).toMatchObject({ pinned: false, top: 200 })

		expect(scrolls).toEqual(['none'])
	})

	it('releases the pin when the reader scrolls toward the start', () => {
		expect(released.pinned).toBe(false)
	})

	it('keeps the pin through a move toward the start that the reader did not make', () => {
		const { state, scrolls } = run([
			{ type: 'open', top: 500, atEnd: true },
			{ type: 'scroll', top: 400, atEnd: false },
		])

		expect(state.pinned).toBe(true)

		// The pin jumps back to the end.
		expect(scrolls).toEqual(['none', 'jump'])
	})

	it('keeps the pin when the reader scrolls toward the end', () => {
		const { state } = run([
			{ type: 'open', top: 500, atEnd: true },
			{ type: 'read' },
			{ type: 'scroll', top: 600, atEnd: false },
		])

		expect(state.pinned).toBe(true)
	})

	it('pins again, and clears the reader input, when the scroll reaches the end', () => {
		const { state, scrolls } = run([{ type: 'scroll', top: 900, atEnd: true }], released)

		expect(state).toMatchObject({ pinned: true, reading: false, gliding: false, top: 900 })

		expect(scrolls).toEqual(['none'])
	})

	it('pins when the content gets too short to overflow, with no scroll event', () => {
		const { state } = run([{ type: 'settle', atEnd: true }], released)

		expect(state.pinned).toBe(true)
	})

	it('jumps back to the end when a resize leaves a pinned transcript short of it', () => {
		const { scrolls } = run([{ type: 'settle', atEnd: false }])

		expect(scrolls).toEqual(['jump'])
	})

	it('does not jump while the reader moves the scroll', () => {
		const { state, scrolls } = run([{ type: 'read' }, { type: 'settle', atEnd: false }])

		expect(state.pinned).toBe(true)

		expect(scrolls).toEqual(['none', 'none'])
	})

	it('leaves a released pin where it is on a resize', () => {
		const { scrolls } = run([{ type: 'settle', atEnd: false }], released)

		expect(scrolls).toEqual(['none'])
	})

	describe('new rows', () => {
		it('glides to a new row while pinned', () => {
			const { state, scrolls } = run([{ type: 'arrive', sent: false, atEnd: false, smooth: true }])

			expect(state).toMatchObject({ pinned: true, gliding: true })

			expect(scrolls).toEqual(['glide'])
		})

		it('leaves a reader who scrolled up where they are', () => {
			const { state, scrolls } = run(
				[{ type: 'arrive', sent: false, atEnd: false, smooth: true }],
				released,
			)

			expect(state).toBe(released)

			expect(scrolls).toEqual(['none'])
		})

		it("pins and glides for the reader's own message, wherever they scrolled", () => {
			const { state, scrolls } = run(
				[{ type: 'arrive', sent: true, atEnd: false, smooth: true }],
				released,
			)

			expect(state.pinned).toBe(true)

			expect(scrolls).toEqual(['glide'])
		})

		it('does not jump while the glide runs, and ends the glide at the end', () => {
			const { state, scrolls } = run([
				{ type: 'arrive', sent: false, atEnd: false, smooth: true },
				{ type: 'settle', atEnd: false },
				{ type: 'scroll', top: 300, atEnd: false },
				{ type: 'scroll', top: 800, atEnd: true },
			])

			expect(scrolls).toEqual(['glide', 'none', 'none', 'none'])

			expect(state.gliding).toBe(false)
		})

		it('counts no glide that starts at the end, as no scroll event would end it', () => {
			const { state } = run([{ type: 'arrive', sent: false, atEnd: true, smooth: true }])

			expect(state.gliding).toBe(false)
		})

		it('counts no glide under reduced motion, as the follow jumps', () => {
			const { state, scrolls } = run([{ type: 'arrive', sent: false, atEnd: false, smooth: false }])

			expect(state.gliding).toBe(false)

			expect(scrolls).toEqual(['glide'])
		})
	})

	it('pins and glides when the reader presses the newest button', () => {
		const { state, scrolls } = run([{ type: 'newest', atEnd: false, smooth: true }], released)

		expect(state).toMatchObject({ pinned: true, gliding: true })

		expect(scrolls).toEqual(['glide'])
	})

	it('measures a scroll of the reader from the first jump, not from the top', () => {
		// Before the browser reports the jump to 500, the reader scrolls to 450.
		const { state } = run([
			{ type: 'open', top: 500, atEnd: true },
			{ type: 'read' },
			{ type: 'scroll', top: 450, atEnd: false },
		])

		expect(state.pinned).toBe(false)
	})
})
