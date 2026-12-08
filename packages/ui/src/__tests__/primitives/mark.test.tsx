import { renderHook } from '@testing-library/react'
import { MotionGlobalConfig, animateValue } from 'motion'
import { createRef } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../components/segment'
import { Mark } from '../../primitives/mark/mark'
import { useMarkPress } from '../../primitives/mark/use-mark-press'
import { bySlot, fireEvent, getSlot, renderUI, screen, waitFor } from '../helpers'

describe('Mark', () => {
	it('renders a span element', () => {
		const { container } = renderUI(<Mark />)

		const mark = bySlot(container, 'mark')

		expect(mark).toBeInTheDocument()

		expect(mark?.tagName).toBe('SPAN')
	})

	it('passes native attributes and a ref to the mark', () => {
		const ref = createRef<HTMLSpanElement>()

		const { container } = renderUI(<Mark ref={ref} data-testid="mark" />)

		const mark = bySlot(container, 'mark')

		expect(ref.current).toBe(mark)

		expect(mark).toHaveAttribute('data-testid', 'mark')
	})

	it('takes its shape from a class, with no inline style at rest', () => {
		const { container } = renderUI(<Mark className="rounded-full" />)

		const mark = bySlot(container, 'mark')

		expect(mark?.className).toContain('rounded-full')

		expect(mark?.className).not.toContain('rounded-lg')

		expect(mark?.getAttribute('style')).toBeNull()
	})
})

describe('useMarkPress', () => {
	it('returns ref and tapHandlers', () => {
		const { result } = renderHook(() => useMarkPress())

		expect(result.current).toHaveProperty('ref')

		expect(result.current).toHaveProperty('tapHandlers')

		expect(result.current.tapHandlers).toHaveProperty('onPointerDown')

		expect(result.current.tapHandlers).toHaveProperty('onPointerUp')

		expect(result.current.tapHandlers).toHaveProperty('onPointerLeave')
	})
})

describe('useMarkPress dip', () => {
	/** Renders a Segment whose marked item is "Overview", and gives its item and its mark. */
	function renderSegment() {
		const view = renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const item = screen.getByRole('radio', { name: 'Overview' })

		return { ...view, item, mark: getSlot(view.container, 'mark') }
	}

	// The travel owns the `transform` of the mark, so the dip writes `scale`.
	it('dips the scale of the mark on a press, and gives the scale back to the CSS on the release', async () => {
		MotionGlobalConfig.skipAnimations = true

		onTestFinished(() => {
			MotionGlobalConfig.skipAnimations = false
		})

		const { item, mark } = renderSegment()

		fireEvent.pointerDown(item)

		await waitFor(() => expect(mark.style.scale).toBe('0.99'))

		expect(mark.style.transform).toBe('')

		fireEvent.pointerUp(item)

		await waitFor(() => expect(mark.style.scale).toBe(''))
	})

	it('stops the dip when the host unmounts', () => {
		const stop = vi.fn()

		vi.mocked(animateValue).mockReturnValueOnce({ speed: 1, stop } as never)

		const { item, unmount } = renderSegment()

		fireEvent.pointerDown(item)

		unmount()

		expect(stop).toHaveBeenCalledOnce()
	})
})
