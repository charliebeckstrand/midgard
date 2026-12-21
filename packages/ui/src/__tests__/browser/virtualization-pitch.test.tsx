import { useCallback, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { getSlot, renderUI, waitFor } from '../helpers'
import { settledValue } from './helpers/sample'

/**
 * The spacers of a measured window with a row pitch. The virtualizer also
 * caches the size of a row that measures at its estimate, so a cached size is
 * no sign that a row broke the pitch. Real layout, so real browser.
 */
describe('useVirtualWindow pitch on the measured path (real browser)', () => {
	const COUNT = 100

	function List({ row, tall }: { row: number; tall?: number }) {
		const scrollRef = useRef<HTMLDivElement>(null)

		const getItemKey = useCallback((index: number) => index, [])

		const { virtualItems, topSpacer, bottomSpacer, measureRef } = useVirtualWindow({
			count: COUNT,
			getScrollElement: () => scrollRef.current,
			estimateSize: row,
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
						style={{ height: item.index === tall ? row * 2 : row }}
					/>
				))}
				<div style={{ height: bottomSpacer }} />
			</div>
		)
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
})
