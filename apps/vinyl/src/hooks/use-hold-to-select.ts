'use client'

import type { MouseEvent, PointerEvent } from 'react'
import { useRef } from 'react'
import { useTimeout } from 'ui/hooks'

/** How long a finger stays before it selects, in milliseconds. It is the long press of iOS. */
const HOLD = 500

/** How far a finger can slip while it holds, in pixels. A longer way is a scroll. */
const SLIP = 10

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
 * Selects a record with a long press of a finger. A mouse has the circle on a
 * cover, or the checkbox of a row.
 *
 * @param onHold - Fires with the element under the finger, while the finger is still down.
 */
export function useHoldToSelect(onHold: (target: Element) => void): HoldToSelect {
	const timer = useTimeout()

	const start = useRef({ x: 0, y: 0 })

	/** A finger is down. */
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

			timer.clear()

			if (event.pointerType === 'mouse' || !event.isPrimary) return

			down.current = true

			start.current = { x: event.clientX, y: event.clientY }

			const target = event.target as Element

			timer.set(() => {
				held.current = true

				onHold(target)
			}, HOLD)
		},
		onPointerMove: ({ clientX, clientY }) => {
			if (Math.hypot(clientX - start.current.x, clientY - start.current.y) > SLIP) timer.clear()
		},
		onPointerUp: lift,
		onPointerCancel: lift,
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
