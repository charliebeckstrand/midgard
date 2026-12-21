import { useMemo, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridNavStore } from '../../modules/grid/context'
import { GridNavContext } from '../../modules/grid/context'
import { itemList } from '../../modules/grid/engine/grid-items/items'
import type { GridScrollRowIntoView } from '../../modules/grid/use-grid-navigation'
import { NO_WINDOW_RECORD, useGridWindow } from '../../modules/grid/use-grid-window'
import { frames, getSlot, present, renderUI, waitFor } from '../helpers'

/**
 * The measured window that the grouped and master-detail bodies share, in a
 * real browser. It must count the table head above the first row, and the
 * sticky part of that head. Nothing in those bodies calls `scrollToIndex`
 * while the cursor stands down, so a harness drives it here.
 */
describe('useGridWindow (real browser)', () => {
	type Handle = {
		scrollToIndex: (index: number, options?: { align?: 'start' | 'end' }) => void
	}

	// A grid with no cursor, so the window keeps no row of the cursor.
	const nav: GridNavStore = {
		enabled: false,
		subscribe: () => () => {},
		isActive: () => false,
		isInRange: () => false,
		fillHandle: null,
		isStopActive: () => false,
		activeKey: () => null,
		stopId: (key) => key,
		seatStop: () => {},
		cellId: () => '',
		seatHeader: () => {},
		isShown: () => false,
		claimReveal: () => false,
		publish: () => {},
	}

	/** A row height that differs from the estimate, as a wrapped row does. */
	const getHeight = (index: number) => 30 + ((index * 37) % 90)

	function Harness({ handle }: { handle: Handle }) {
		const scrollRef = useRef<HTMLDivElement>(null)

		const snapshot = useRef(NO_WINDOW_RECORD)

		const scrollIntoViewRef = useRef<GridScrollRowIntoView>(null)

		const items = useMemo(
			() =>
				Array.from({ length: 300 }, (_, index) => ({
					key: `leaf:${index}`,
					reactKey: `leaf:${index}`,
					phase: 'open' as const,
				})),
			[],
		)

		const list = useMemo(() => itemList(items), [items])

		const gridWindow = useGridWindow(
			list,
			{
				scrollRef,
				estimateSize: 44,
				pitch: undefined,
				overscan: 4,
				fitRenderedRows: () => {},
				firstWindow: false,
				stickyHeader: true,
				scrollIntoViewRef,
				infiniteScroll: null,
				measured: true,
			},
			snapshot,
			{ motions: new Map(), release: () => {}, retain: () => {} },
		)

		handle.scrollToIndex = gridWindow.scrollToIndex

		return (
			<div ref={scrollRef} data-slot="grid-scroll" style={{ height: 400, overflow: 'auto' }}>
				<table style={{ width: 300, borderCollapse: 'collapse' }}>
					<thead>
						<tr>
							<th style={{ position: 'sticky', top: 0, height: 40, background: 'white' }}>Head</th>
						</tr>
					</thead>
					<tbody ref={gridWindow.bodyRef}>
						{gridWindow.topSpacer !== 0 && (
							<tr>
								<td style={{ height: gridWindow.topSpacer, padding: 0 }} />
							</tr>
						)}
						{gridWindow.virtualItems.map((item) => (
							<tr key={item.key} ref={gridWindow.measureRef} data-index={item.index}>
								<td style={{ height: getHeight(item.index), padding: 0 }}>{item.index}</td>
							</tr>
						))}
						{gridWindow.bottomSpacer !== 0 && (
							<tr>
								<td style={{ height: gridWindow.bottomSpacer, padding: 0 }} />
							</tr>
						)}
					</tbody>
				</table>
			</div>
		)
	}

	it('lands a scrollToIndex row below the sticky head and above the bottom edge', async () => {
		const handle: Handle = { scrollToIndex: () => {} }

		const { container } = renderUI(
			<GridNavContext value={nav}>
				<Harness handle={handle} />
			</GridNavContext>,
		)

		const scroll = getSlot(container, 'grid-scroll')

		const head = present(scroll.querySelector('th'), 'the head cell')

		const row = (index: number) => scroll.querySelector<HTMLElement>(`tr[data-index="${index}"]`)

		await waitFor(() => expect(row(0)).not.toBeNull())

		for (const index of [200, 80, 250, 10]) {
			handle.scrollToIndex(index, { align: 'start' })

			await waitFor(() =>
				expect(
					Math.abs(
						present(row(index), `row ${index}`).getBoundingClientRect().top -
							head.getBoundingClientRect().bottom,
					),
				).toBeLessThanOrEqual(1),
			)
		}

		handle.scrollToIndex(150, { align: 'end' })

		const bottom = scroll.getBoundingClientRect().top + scroll.clientHeight

		await waitFor(() =>
			expect(
				Math.abs(present(row(150), 'row 150').getBoundingClientRect().bottom - bottom),
			).toBeLessThanOrEqual(1),
		)

		// The alignment holds once the scroll settles.
		await frames()

		expect(
			Math.abs(present(row(150), 'row 150').getBoundingClientRect().bottom - bottom),
		).toBeLessThanOrEqual(1)
	})
})
