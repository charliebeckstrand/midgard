import { _resetIOSDetectionForTests } from '@tanstack/virtual-core'
import { useMemo, useRef } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { frames, getSlot, present, renderUI, waitFor } from '../helpers'
import { settledValue } from './helpers/sample'

/**
 * The spacers of a measured window with a row pitch. The virtualizer also
 * caches the size of a row that measures at its estimate, so a cached size is
 * no sign that a row broke the pitch. Real layout, so real browser.
 */
describe('useVirtualWindow pitch on the measured path (real browser)', () => {
	const COUNT = 100

	/** An estimate over `data`, as a caller makes for its rows. */
	const estimates = (row: number, _data: string | undefined) => () => row

	/** The keys over `data`, as a caller makes for its rows. */
	const keys = (before: number, _data: string | undefined) => (index: number) => index - before

	type ListProps = {
		/** The height of a row, and the pitch. */
		row: number
		/** The index of a row with two times the height. */
		tall?: number
		/** The count of rows that the list has before the row with the key 0. */
		before?: number
		/** A new value makes a new estimate function and key getter with the same results. */
		data?: string
	}

	function List({ row, tall, before = 0, data }: ListProps) {
		const scrollRef = useRef<HTMLDivElement>(null)

		const getItemKey = useMemo(() => keys(before, data), [before, data])

		const estimateSize = useMemo(() => estimates(row, data), [row, data])

		const { virtualItems, topSpacer, bottomSpacer, measureRef } = useVirtualWindow({
			count: COUNT + before,
			getScrollElement: () => scrollRef.current,
			estimateSize,
			overscan: 2,
			getItemKey,
			pitch: `${row}px`,
		})

		return (
			<div
				ref={scrollRef}
				data-slot="list"
				style={{ height: 200, overflow: 'auto', overflowAnchor: 'none' }}
			>
				<div data-slot="top" data-height={topSpacer} style={{ height: topSpacer }} />
				{virtualItems.map((item) => (
					<div
						key={item.key}
						ref={measureRef}
						data-index={item.index}
						data-key={item.key}
						style={{ height: item.index === tall ? row * 2 : row }}
					/>
				))}
				<div style={{ height: bottomSpacer }} />
			</div>
		)
	}

	/** Gives the browser the user agent of Safari, so a wheel holds each scroll correction. */
	const holdSafari = () => {
		vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
		)

		_resetIOSDetectionForTests()

		onTestFinished(_resetIOSDetectionForTests)
	}

	async function renderScrolled(tall?: number) {
		const view = renderUI(<List row={40} tall={tall} />)

		const scroller = getSlot(view.container, 'list')

		await waitFor(() => expect(scroller.querySelector('[data-index]')).not.toBeNull())

		scroller.scrollTop = 1000

		await settledValue(() => scroller.scrollTop)

		return { ...view, scroller, top: getSlot(view.container, 'top') }
	}

	it('keeps a CSS length for the spacers while each row measures at its estimate', async () => {
		const { top } = await renderScrolled()

		await waitFor(() => expect(top.dataset.height).toBe('calc(23 * 40px)'))
	})

	it('gives a new estimate to each row while no row broke the old one', async () => {
		const { scroller, rerender } = await renderScrolled()

		rerender(<List row={60} />)

		await waitFor(() => expect(scroller.scrollHeight).toBe(COUNT * 60))
	})

	it('goes to pixels when a row measures to another size', async () => {
		const { top } = await renderScrolled(1)

		await waitFor(() => expect(top.dataset.height).toMatch(/^\d+$/))
	})

	// The text of a row that starts above the view and grows must not move.
	it('holds the scroll offset when a row that spans the top grows with a new estimate function', async () => {
		const { scroller, rerender } = await renderScrolled()

		scroller.scrollTop = 1010

		await settledValue(() => scroller.scrollTop)

		rerender(<List row={40} data="next" tall={25} />)

		await waitFor(() => expect(scroller.scrollHeight).toBe((COUNT + 1) * 40))

		await frames(2)

		expect(scroller.scrollTop).toBe(1010)
	})

	it('keeps the rows in view still for an insert while a wheel in Safari holds the scroller', async () => {
		holdSafari()

		const { scroller, top, rerender } = await renderScrolled()

		const rowTop = () =>
			present(
				scroller.querySelector('[data-key="25"]'),
				'the first row in view',
			).getBoundingClientRect().top

		const before = rowTop()

		scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, bubbles: true }))

		rerender(<List row={40} before={3} />)

		await frames(2)

		expect(scroller.scrollTop).toBe(1000)

		expect(rowTop()).toBeCloseTo(before, 0)

		await waitFor(() => expect(scroller.scrollTop).toBe(1120))

		await waitFor(() => expect(top.dataset.height).toMatch(/^calc/))

		expect(rowTop()).toBeCloseTo(before, 0)
	})

	// The scroller is shorter than the layout by the held move, so the bound of a
	// second anchor step must include that move.
	it('keeps the held move near the end when the list renders again during the hold', async () => {
		holdSafari()

		const { scroller, rerender } = await renderScrolled()

		const end = scroller.scrollHeight - scroller.clientHeight

		scroller.scrollTop = end - 40

		await settledValue(() => scroller.scrollTop)

		const rowTop = () =>
			present(scroller.querySelector('[data-key="96"]'), 'a row in view').getBoundingClientRect()
				.top

		const before = rowTop()

		scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, bubbles: true }))

		rerender(<List row={40} before={3} />)

		await frames(2)

		// A new key getter with the same keys, as an inline one of the caller.
		rerender(<List row={40} before={3} data="next" />)

		await waitFor(() => expect(scroller.scrollTop).toBe(end - 40 + 120))

		await frames(2)

		expect(rowTop()).toBeCloseTo(before, 0)
	})

	// CSS ignores a negative height, and the spacer then keeps its old one.
	it('gives no negative spacer for a held move larger than the rows above the window', async () => {
		holdSafari()

		const { scroller, top, rerender } = await renderScrolled()

		scroller.scrollTop = 40

		await waitFor(() => expect(scroller.querySelector('[data-key="0"]')).not.toBeNull())

		await settledValue(() => scroller.scrollTop)

		scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, bubbles: true }))

		rerender(<List row={40} before={3} />)

		await frames(2)

		expect(scroller.scrollTop).toBe(40)

		expect(top.dataset.height).toBe('0')
	})
})
