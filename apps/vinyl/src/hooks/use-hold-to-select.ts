'use client'

import type { MouseEvent, PointerEvent } from 'react'
import { useRef } from 'react'
import { useTimeout } from 'ui/hooks'

/** How long a finger stays before it selects, in milliseconds. It is the long press of iOS. */
const HOLD = 500

/**
 * How far a finger can slip while it holds, in pixels. A finger that rests moves by a few pixels,
 * and a longer way is a scroll.
 */
const SLIP = 10

/**
 * How long after the lift its click can come, in milliseconds. A browser can wait up to 300 ms for a
 * second tap before it sends the click.
 */
const CLICK = 300

/** The handlers of the box around the records. */
export type HoldToSelect = {
	onPointerDown: (event: PointerEvent) => void
	onPointerMove: (event: PointerEvent) => void
	onPointerUp: () => void
	onPointerCancel: () => void
	onContextMenuCapture: (event: MouseEvent) => void
	onClickCapture: (event: MouseEvent) => void
}

/**
 * The number of the record under a finger, or `undefined` for another part of
 * the box, such as a header. The Grid writes the number on its rows, and the
 * covers have it too. A dialog that a record opens is not in the box, though
 * its events come here.
 */
function findIndex({ currentTarget, target }: PointerEvent) {
	const row = (target as Element).closest<HTMLElement>('[data-row-index]')

	return row && currentTarget.contains(row) ? Number(row.dataset.rowIndex) : undefined
}

/**
 * Selects a record with a long press of a finger. A mouse has the circle on a
 * cover, or the checkbox of a row.
 *
 * @param onHold - Fires with the number of the record, while the finger is still down.
 */
export function useHoldToSelect(onHold: (index: number) => void): HoldToSelect {
	const timer = useTimeout()

	const start = useRef({ x: 0, y: 0 })

	/** A finger is down on a record. */
	const down = useRef(false)

	/** The finger selected a record, and the click of its lift is still to come. */
	const held = useRef(false)

	const lift = () => {
		down.current = false

		timer.clear()
	}

	return {
		onPointerDown: (event) => {
			held.current = false

			lift()

			if (event.pointerType === 'mouse' || !event.isPrimary) return

			const index = findIndex(event)

			if (index === undefined) return

			down.current = true

			start.current = { x: event.clientX, y: event.clientY }

			timer.set(() => {
				held.current = true

				onHold(index)
			}, HOLD)
		},
		onPointerMove: ({ clientX, clientY }) => {
			if (
				!held.current &&
				Math.hypot(clientX - start.current.x, clientY - start.current.y) > SLIP
			) {
				timer.clear()
			}
		},
		onPointerUp: () => {
			lift()

			// With no click, the next one is not of this finger, such as a press of Enter.
			if (held.current) {
				timer.set(() => {
					held.current = false
				}, CLICK)
			}
		},
		// The finger scrolls, so no click comes.
		onPointerCancel: () => {
			held.current = false

			lift()
		},
		// A long press opens the menu of a cell, and on Android that of a link. Here it selects.
		onContextMenuCapture: (event) => {
			if (!down.current) return

			event.preventDefault()

			event.stopPropagation()
		},
		onClickCapture: (event) => {
			if (!held.current) return

			held.current = false

			event.preventDefault()

			event.stopPropagation()
		},
	}
}
