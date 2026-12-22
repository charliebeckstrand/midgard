import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { listenToReader } from '../../modules/chat/use-chat-pin'

/** A scroller with one row, at 100px from the top of the page, and the reads of its reader. */
function makeScroller() {
	const scroller = document.createElement('div')

	const row = document.createElement('p')

	scroller.append(row)

	document.body.append(scroller)

	vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 300, 300))

	const read = vi.fn()

	const stop = listenToReader(scroller, read)

	onTestFinished(() => {
		stop()

		scroller.remove()
	})

	const send = (target: EventTarget, type: string, init?: PointerEventInit) =>
		target.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, ...init }))

	return { scroller, row, read, stop, send }
}

describe('listenToReader', () => {
	it('reads a press on the scrollbar and a press of the middle button, and no other press on a row', () => {
		const { scroller, row, read, send } = makeScroller()

		send(row, 'pointerdown')

		expect(read).toHaveBeenCalledTimes(0)

		send(row, 'pointerdown', { button: 1 })

		expect(read).toHaveBeenCalledTimes(1)

		send(scroller, 'pointerdown')

		expect(read).toHaveBeenCalledTimes(2)
	})

	it('does not read a press of the middle button on a link, which opens the link', () => {
		const { row, read, send } = makeScroller()

		const link = document.createElement('a')

		link.href = '/order'

		row.append(link)

		send(link, 'pointerdown', { button: 1 })

		expect(read).not.toHaveBeenCalled()
	})

	it('reads a drag from a row only while it is past the top edge', () => {
		const { row, read, send } = makeScroller()

		send(row, 'pointerdown')

		send(row, 'pointermove', { clientY: 101 })

		expect(read).not.toHaveBeenCalled()

		send(document.body, 'pointermove', { clientY: 100 })

		expect(read).toHaveBeenCalledOnce()
	})

	it.each(['pointerup', 'pointercancel'])('ends the drag at a %s', (end) => {
		const { row, read, send } = makeScroller()

		send(row, 'pointerdown')

		send(document.body, end)

		send(document.body, 'pointermove', { clientY: 0 })

		expect(read).not.toHaveBeenCalled()
	})

	it('does not read a drag that starts outside the scroller, or with another button', () => {
		const { row, read, send } = makeScroller()

		send(document.body, 'pointerdown')

		send(document.body, 'pointermove', { clientY: 0 })

		send(row, 'pointerdown', { button: 2 })

		send(document.body, 'pointermove', { clientY: 0 })

		expect(read).not.toHaveBeenCalled()
	})

	it('reads nothing after it stops', () => {
		const { scroller, row, read, stop, send } = makeScroller()

		send(row, 'pointerdown')

		stop()

		send(document.body, 'pointermove', { clientY: 0 })

		send(scroller, 'pointerdown')

		scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }))

		scroller.dispatchEvent(new Event('touchmove'))

		scroller.dispatchEvent(new KeyboardEvent('keydown'))

		expect(read).not.toHaveBeenCalled()
	})
})
