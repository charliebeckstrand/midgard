import { useCallback, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useVirtualScrollMargin } from '../../primitives/virtual/use-virtual-scroll-margin'
import { frames, present, renderUI, waitFor } from '../helpers'

/**
 * The scroll margin of a list in a scroller that it does not own, in a real
 * browser. Each case moves the list with one resize, and no render of the list.
 */

/** A list in a box of a fixed height, which holds the list at its bottom edge. */
function Frame({ enabled = true }: { enabled?: boolean }) {
	const scrollerRef = useRef<HTMLDivElement>(null)

	const listRef = useRef<HTMLDivElement>(null)

	const getScrollElement = useCallback(() => (enabled ? scrollerRef.current : null), [enabled])

	const margin = useVirtualScrollMargin(listRef, getScrollElement)

	return (
		<div ref={scrollerRef} style={{ height: 300, overflowY: 'auto' }}>
			<div>
				<div data-testid="above" style={{ height: 50 }} />

				<div style={{ height: 200, display: 'flex', flexDirection: 'column-reverse' }}>
					<div ref={listRef} data-testid="list" data-margin={margin} style={{ height: 100 }} />
				</div>
			</div>
		</div>
	)
}

async function setup() {
	const { container } = renderUI(<Frame />)

	const get = (id: string) =>
		present(container.querySelector<HTMLElement>(`[data-testid="${id}"]`), id)

	const list = get('list')

	expect(list.dataset.margin).toBe('150')

	// A new observer reports each box one time. That report comes before the
	// resize of the case, so it does not stand in for the measure of the resize.
	await frames()

	return { above: get('above'), list }
}

describe('useVirtualScrollMargin', () => {
	it('measures when a list that did not window starts to window', () => {
		const { container, rerender } = renderUI(<Frame enabled={false} />)

		const list = present(container.querySelector<HTMLElement>('[data-testid="list"]'), 'list')

		expect(list.dataset.margin).toBe('0')

		rerender(<Frame enabled />)

		expect(list.dataset.margin).toBe('150')
	})

	it('takes a change of one pixel', async () => {
		const { above, list } = await setup()

		above.style.height = '51px'

		await waitFor(() => expect(list.dataset.margin).toBe('151'))
	})

	it('measures again when only a box above the parent of the list grows', async () => {
		const { above, list } = await setup()

		above.style.height = '80px'

		await waitFor(() => expect(list.dataset.margin).toBe('180'))
	})

	it('measures again when only the list resizes', async () => {
		const { list } = await setup()

		list.style.height = '160px'

		await waitFor(() => expect(list.dataset.margin).toBe('90'))
	})
})
