'use client'

import type { MouseEvent, PointerEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fromIsoDay } from '../../core/iso-day'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { orderDates, sameDay } from './calendar-utilities'

/** How long a drag rests on a month button before the month steps, in ms. */
const STEP_REST = 500

/** The day of an enabled cell at or around `element`, else `null`. */
function readDay(element: Element | null): Date | null {
	const cell = element?.closest<HTMLButtonElement>('button[data-date]')

	if (!cell || cell.disabled || cell.getAttribute('aria-disabled') === 'true') return null

	return fromIsoDay(cell.dataset.date as string)
}

/** The month step of the header button at `element`: `-1`, `1`, or `0` for none. */
function readStep(element: Element | null): -1 | 0 | 1 {
	const index = element?.closest<HTMLElement>('[data-slot="calendar-header"] [data-index]')?.dataset
		.index

	if (index === '0') return -1

	return index === '2' ? 1 : 0
}

/** Options for {@link useCalendarRangeDrag}. @internal */
type CalendarRangeDragOptions = {
	/** The range whose ends can move, or `null` while there is none, or while a pick runs. */
	range: readonly [Date, Date] | null
	disabled: boolean
	/** Presses the day of an end that did not move. The pointer capture takes the click from the day. */
	onPress: (date: Date) => void
	/** Picks up the end on `date`. The other end holds. */
	onPickUp?: (date: Date) => void
	/** Previews the end that moves on `date`. */
	onPreview?: (date: Date) => void
	/** Commits the range of a drag that moved. */
	onDrop?: (range: [Date, Date]) => void
	/** Puts back the range of a drag that a cancel ended. */
	onCancel?: () => void
	/** Steps the view one month, while the drag rests on a month button. */
	onStep: (step: -1 | 1) => void
}

/**
 * Drags an end of a range to another day. The release commits the range. A
 * press with no drag stays a press of the day, which starts a new range. A drag that rests on a month button steps the
 * month, so an end can move to a month that does not show.
 *
 * @returns The handlers of the calendar root.
 * @internal
 */
export function useCalendarRangeDrag({
	range,
	disabled,
	onPress,
	onPickUp,
	onPreview,
	onDrop,
	onCancel,
	onStep,
}: CalendarRangeDragOptions) {
	const dragRef = useRef<{ from: Date; anchor: Date; to: Date; moved: boolean } | null>(null)

	// A press that this hook took ends in a click too, which must not press the day again.
	const handledRef = useRef(false)

	const [step, setStep] = useState<-1 | 0 | 1>(0)

	useEffect(() => {
		if (step === 0) return

		const timer = setInterval(() => onStep(step), STEP_REST)

		return () => clearInterval(timer)
	}, [step, onStep])

	const track = useTouchAxis({
		disabled,
		cursor: 'grabbing',
		onStart: ({ x, y }) => {
			const from = readDay(document.elementFromPoint(x, y))

			if (from === null || range === null) return false

			dragRef.current = {
				from,
				anchor: sameDay(from, range[0]) ? range[1] : range[0],
				to: from,
				moved: false,
			}

			handledRef.current = true

			return undefined
		},
		onMove: ({ x, y }) => {
			const drag = dragRef.current

			if (drag === null) return

			const over = document.elementFromPoint(x, y)

			setStep(readStep(over))

			const day = readDay(over)

			if (day === null || sameDay(day, drag.to)) return

			drag.to = day

			if (!drag.moved) {
				drag.moved = true

				onPickUp?.(drag.from)
			}

			onPreview?.(day)
		},
		onCancel: () => {
			const moved = dragRef.current?.moved

			dragRef.current = null

			setStep(0)

			if (moved) onCancel?.()
		},
		onEnd: () => {
			const drag = dragRef.current

			dragRef.current = null

			setStep(0)

			if (drag?.moved) onDrop?.(orderDates(drag.anchor, drag.to))
			else if (drag) onPress(drag.from)
		},
	})

	const { onPointerDown: press } = track

	const onPointerDown = (event: PointerEvent<HTMLElement>) => {
		handledRef.current = false

		const day = readDay(event.target as Element)

		if (day === null || range === null) return

		if (sameDay(day, range[0]) || sameDay(day, range[1])) press(event)
	}

	// A click of a key has no press, so it goes on to the day.
	const onClickCapture = useCallback((event: MouseEvent) => {
		if (!handledRef.current || event.detail === 0) return

		handledRef.current = false

		event.preventDefault()

		event.stopPropagation()
	}, [])

	return {
		onPointerDown,
		onPointerMove: track.onPointerMove,
		onPointerUp: track.onPointerUp,
		onPointerCancel: track.onPointerCancel,
		onLostPointerCapture: track.onLostPointerCapture,
		onClickCapture,
	}
}
