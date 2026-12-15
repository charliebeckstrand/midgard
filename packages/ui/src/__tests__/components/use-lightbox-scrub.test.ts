import { act, renderHook } from '@testing-library/react'
import type { PointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLightboxScrub } from '../../components/lightbox/use-lightbox-scrub'
import { attach } from '../helpers'

/**
 * A row of three thumbnails, 50px wide each, with the box of the row at 0 to
 * 150. With `scrollLeft`, the content of the row is scrolled by that much, so
 * each thumbnail sits that much further left on the screen.
 */
function makeRow(scrollLeft = 0) {
	const row = attach(document.createElement('div'))

	row.setPointerCapture = vi.fn()

	row.scrollLeft = scrollLeft

	row.getBoundingClientRect = () => new DOMRect(0, 0, 150, 50)

	for (const place of [0, 1, 2]) {
		const thumb = row.appendChild(document.createElement('button'))

		thumb.getBoundingClientRect = () => new DOMRect(place * 50 - scrollLeft, 0, 50, 50)
	}

	return row
}

function setup({ scrollLeft = 0 } = {}) {
	const row = makeRow(scrollLeft)

	const onScrub = vi.fn()

	const onEnd = vi.fn()

	const { result } = renderHook(() => useLightboxScrub({ current: row }, { onScrub, onEnd }))

	let pointerType = 'mouse'

	const event = (x: number, y = 0, buttons = 1) =>
		({
			pointerId: 1,
			pointerType,
			isPrimary: true,
			button: 0,
			buttons,
			ctrlKey: false,
			clientX: x,
			clientY: y,
			currentTarget: row,
			target: row,
		}) as unknown as PointerEvent<HTMLElement>

	const handlers = () => result.current.handlers

	return {
		onScrub,
		onEnd,
		active: () => result.current.active(),
		down: (x: number, y = 0, type = 'mouse') => {
			pointerType = type

			act(() => handlers().onPointerDown(event(x, y)))
		},
		move: (x: number, y = 0, buttons = 1) =>
			act(() => handlers().onPointerMove(event(x, y, buttons))),
		up: (x: number) => act(() => handlers().onPointerUp(event(x, 0, 0))),
	}
}

describe('useLightboxScrub', () => {
	// The centers are 25, 75, and 125. The pointer at 100 is midway between 75 and 125.
	it('shows each thumbnail that the pointer comes to once, from the first, and the earlier one at a midpoint', () => {
		const { onScrub, down, move } = setup()

		down(20)

		move(45)

		move(48)

		move(100)

		expect(onScrub.mock.calls).toEqual([[0], [1]])
	})

	it('maps the pointer into the content of a row that is scrolled', () => {
		const { onScrub, down, move } = setup({ scrollLeft: 50 })

		down(0)

		move(25)

		expect(onScrub).toHaveBeenLastCalledWith(1)
	})

	it('starts a scrub of a mouse that drags across the line', () => {
		const { onScrub, down, move } = setup()

		down(25)

		move(25, 20)

		expect(onScrub).toHaveBeenCalledExactlyOnceWith(0)
	})

	it('keeps the press of a finger through a move inside the slop of a tap', () => {
		const { onScrub, down, move } = setup()

		down(25, 0, 'touch')

		move(27, 1)

		move(80)

		expect(onScrub).toHaveBeenCalledExactlyOnceWith(1)
	})

	it('ends only a press that scrubbed, at its lift', () => {
		const { onEnd, down, move, up } = setup()

		down(25)

		up(25)

		expect(onEnd).not.toHaveBeenCalled()

		down(25)

		move(80)

		up(80)

		expect(onEnd).toHaveBeenCalledOnce()
	})

	it('ends a scrub at a move with no button down', () => {
		const { onEnd, active, down, move } = setup()

		down(25)

		move(80)

		expect(active()).toBe(true)

		move(90, 0, 0)

		expect(active()).toBe(false)

		expect(onEnd).toHaveBeenCalledOnce()
	})
})
