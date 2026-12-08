import { Profiler, useCallback, useRef, useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { act, frames, getSlot, renderUI, waitFor, windowBody } from '../helpers'
import { once } from './helpers/signals'
import { pause } from './helpers/wall-clock'

/**
 * The React commits of a windowed list around a `scroll` event that keeps the
 * rendered items, in a real browser. The virtualizer sets its `isScrolling`
 * flag on each `scroll` event and clears it 150 ms later. No render reads the
 * flag, so neither change must commit. The start anchor writes `scrollTop`
 * after a list change above the viewport, and that write sends a `scroll`
 * event too.
 */
describe('useVirtualWindow commits around a scroll (real browser)', () => {
	/**
	 * Longer than the 150 ms after which the virtualizer clears `isScrolling`.
	 * The virtualizer arms its timer while the `scroll` event dispatches, and
	 * {@link scrollRest} arms the hold after that event. A timer with a later
	 * deadline runs later, on each machine, and `pause` then adds two frames for
	 * the commit. So the margin above 150 ms needs no room for load.
	 */
	const SCROLL_END = 200

	/**
	 * Runs `move`, which scrolls `el`, and holds for {@link SCROLL_END} from the
	 * `scroll` event. A hold that starts before the event can end before the
	 * virtualizer clears `isScrolling`.
	 */
	async function scrollRest(el: HTMLElement, move: () => void) {
		const scrolled = once(el, 'scroll')

		move()

		await scrolled

		await pause(SCROLL_END)
	}

	it('commits nothing for a scroll step that keeps the rendered rows', async () => {
		type Row = { id: number; name: string }

		const rows: Row[] = Array.from({ length: 1000 }, (_, index) => ({
			id: index + 1,
			name: `Row ${index + 1}`,
		}))

		const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

		let commits = 0

		const view = renderUI(
			<Profiler id="grid" onRender={() => commits++}>
				<div style={{ width: 400 }}>
					<Grid<Row>
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						maxHeight="400px"
						header={{ position: 'sticky' }}
						virtualize
					/>
				</div>
			</Profiler>,
		)

		const scroll = getSlot(view.container, 'grid-scroll')

		const body = windowBody(view.container)

		await waitFor(() => expect(body.querySelector(':scope > tr[data-grid-row]')).not.toBeNull())

		const rendered = () =>
			Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]'))
				.map((row) => row.dataset.gridRow)
				.join()

		/** Whether no row edge is near the top or the bottom edge of the scroller. */
		const clearOfEdges = () => {
			const box = scroll.getBoundingClientRect()

			const edges = [box.top, box.top + scroll.clientHeight, box.bottom]

			return Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]')).every(
				(row) => {
					const { top, bottom } = row.getBoundingClientRect()

					return edges.every((edge) => Math.abs(top - edge) > 4 && Math.abs(bottom - edge) > 4)
				},
			)
		}

		// Find an offset where a step of one pixel changes no visible row.
		await scrollRest(scroll, () => {
			scroll.scrollTop = 2000
		})

		while (!clearOfEdges()) {
			await scrollRest(scroll, () => {
				scroll.scrollTop += 3
			})
		}

		for (let step = 0; step < 3; step++) {
			const before = rendered()

			commits = 0

			await scrollRest(scroll, () => {
				scroll.scrollTop += 1
			})

			expect(rendered()).toBe(before)

			expect(commits).toBe(0)
		}
	})

	it('commits no scroll render after a list change above the viewport', async () => {
		const handle = { prepend: (_ids: number[]) => {} }

		const getHeight = (id: number) => 30 + ((id * 37) % 90)

		let commits = 0

		function List() {
			const scrollRef = useRef<HTMLDivElement>(null)

			const [ids, setIds] = useState(() => Array.from({ length: 200 }, (_, index) => index))

			handle.prepend = (next) => setIds((prev) => [...next, ...prev])

			const getItemKey = useCallback((index: number) => ids[index] ?? index, [ids])

			const { virtualItems, topSpacer, bottomSpacer, measureRef } = useVirtualWindow({
				count: ids.length,
				getScrollElement: () => scrollRef.current,
				estimateSize: 44,
				overscan: 2,
				getItemKey,
			})

			return (
				<div
					ref={scrollRef}
					data-slot="anchored-list"
					style={{ height: 300, overflow: 'auto', overflowAnchor: 'none' }}
				>
					<div style={{ height: topSpacer }} />
					{virtualItems.map((item) => {
						const id = ids[item.index] ?? -1

						return (
							<div
								key={item.key}
								ref={measureRef}
								data-index={item.index}
								data-row={id}
								style={{ height: getHeight(id) }}
							>
								Row {id}
							</div>
						)
					})}
					<div style={{ height: bottomSpacer }} />
				</div>
			)
		}

		const { container } = renderUI(
			<Profiler id="list" onRender={() => commits++}>
				<List />
			</Profiler>,
		)

		const scroller = getSlot(container, 'anchored-list')

		await waitFor(() => expect(scroller.querySelector('[data-row]')).not.toBeNull())

		await scrollRest(scroller, () => {
			scroller.scrollTop = 2000
		})

		for (let run = 0; run < 2; run++) {
			const before = scroller.scrollTop

			// The anchor write sends a `scroll` event, which can come after the frames below.
			const scrolled = once(scroller, 'scroll')

			act(() => handle.prepend([1000 + run * 3, 1001 + run * 3, 1002 + run * 3]))

			// The change and the anchor move commit before the next frame.
			await frames()

			expect(scroller.scrollTop).toBeGreaterThan(before)

			commits = 0

			await scrolled

			await pause(SCROLL_END)

			expect(commits).toBe(0)
		}
	})
})
