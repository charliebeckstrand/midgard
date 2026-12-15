import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useMeasuredWidth } from '../../hooks/use-measured-width'
import type { ResizeObserverStub } from '../helpers/stub-resize-observer'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/** Renders a box that measures itself, and gives the width of the last render. */
function renderBox(width: number | undefined) {
	const seen = { width: Number.NaN }

	function Box({ width }: { width: number | undefined }) {
		const measured = useMeasuredWidth(width)

		seen.width = measured.width

		return <div ref={measured.ref} />
	}

	const view = render(<Box width={width} />)

	const setWidth = (next: number | undefined) => view.rerender(<Box width={next} />)

	return { seen, setWidth }
}

describe('useMeasuredWidth', () => {
	let observers: ResizeObserverStub[]

	beforeEach(() => {
		observers = stubResizeObserver()

		vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120.6)
	})

	/** Delivers a resize to the box. */
	function resize() {
		act(() => observers[0]?.callback([], observers[0] as unknown as ResizeObserver))
	}

	it('gives the width of the box, in whole pixels', () => {
		const { seen } = renderBox(undefined)

		resize()

		expect(seen.width).toBe(121)
	})

	it('gives an explicit width over a measured one, also 0', () => {
		const { seen, setWidth } = renderBox(undefined)

		resize()

		setWidth(0)

		expect(seen.width).toBe(0)
	})
})
