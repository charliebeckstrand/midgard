import { render } from '@testing-library/react'
import { useEffect, useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
	observeResizeBeforePaint,
	observeResizePausing,
} from '../../utilities/observe-resize-before-paint'
import type { ResizeObserverStub } from '../helpers/stub-resize-observer'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

let observers: ResizeObserverStub[]

let frames: FrameRequestCallback[]

beforeEach(() => {
	observers = stubResizeObserver()

	frames = []

	vi.stubGlobal(
		'requestAnimationFrame',
		vi.fn((callback: FrameRequestCallback) => frames.push(callback)),
	)

	vi.stubGlobal(
		'cancelAnimationFrame',
		vi.fn((handle: number) => {
			delete frames[handle - 1]
		}),
	)
})

/** Delivers one notification to the only observer. */
function deliver() {
	const observer = observers[0] as ResizeObserverStub

	observer.callback([], observer as unknown as ResizeObserver)
}

/** Runs the animation frames that wait. */
function runFrames() {
	const waiting = frames

	frames = []

	for (const callback of waiting) callback?.(0)
}

const box = () => document.createElement('div')

describe('observeResizePausing', () => {
	it('observes each target', () => {
		const targets = [box(), box()]

		observeResizePausing(targets, () => undefined)

		expect(observers[0]?.targets).toEqual(targets)
	})

	it('runs the write while it observes nothing, and observes again in the next frame', () => {
		const target = box()

		const observed: number[] = []

		observeResizePausing(target, () => () => {
			observed.push(observers[0]?.targets.length ?? -1)
		})

		deliver()

		expect(observed).toEqual([0])

		expect(observers[0]?.targets).toEqual([])

		runFrames()

		expect(observers[0]?.targets).toEqual([target])
	})

	it('keeps the observation through a delivery with no write', () => {
		const target = box()

		observeResizePausing(target, () => undefined)

		deliver()

		expect(observers[0]?.disconnect).not.toHaveBeenCalled()

		expect(frames).toEqual([])
	})

	it('does not observe again after a stop between the write and the next frame', () => {
		const stop = observeResizePausing(box(), () => () => {})

		deliver()

		stop()

		runFrames()

		expect(observers[0]?.targets).toEqual([])
	})

	it('does not observe again after a stop inside the write', () => {
		let stop = () => {}

		stop = observeResizePausing(box(), () => () => stop())

		deliver()

		runFrames()

		expect(observers[0]?.targets).toEqual([])
	})
})

describe('observeResizeBeforePaint', () => {
	it('commits the update before the callback returns', () => {
		function Probe() {
			const ref = useRef<HTMLDivElement>(null)

			const [size, setSize] = useState(0)

			useEffect(() => observeResizeBeforePaint(ref.current as Element, () => () => setSize(40)), [])

			return <div ref={ref}>{size}</div>
		}

		const { container } = render(<Probe />)

		// Outside `act`, as a browser delivers it: only a flush commits at once.
		vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)

		deliver()

		expect(container.textContent).toBe('40')
	})
})
