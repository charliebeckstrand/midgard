import { describe, expect, it, vi } from 'vitest'
import type { DashboardLayoutItem } from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { inlineSign } from '../../modules/dashboard/engine/dashboard-layout'
import { act, fireEvent, renderUI, screen } from '../helpers'
import {
	lastEntry,
	pressSplitter,
	stubCanvasWidth,
	useControlledLayout,
} from '../helpers/dashboard-board'

stubCanvasWidth()

describe('inlineSign', () => {
	it('is -1 for a right-to-left direction, and 1 for each other value', () => {
		expect(inlineSign('rtl')).toBe(-1)

		expect(inlineSign('ltr')).toBe(1)

		expect(inlineSign(undefined)).toBe(1)

		expect(inlineSign(null)).toBe(1)
	})
})

/** A controlled board in `dir`, which reports each committed layout. */
function Board({
	dir,
	onLayout,
	initial = [{ id: 'a', x: 4, y: 0, w: 8, h: 10 }],
}: {
	dir: 'ltr' | 'rtl'
	initial?: DashboardLayoutItem[]
	onLayout: (next: DashboardLayoutItem[]) => void
}) {
	const layout = useControlledLayout(initial, onLayout)

	return (
		<div dir={dir}>
			<Dashboard aria-label="Board" editing layout={layout}>
				{initial.map(({ id }) => (
					<DashboardTile key={id} id={id} title={id.toUpperCase()} minWidth={0} />
				))}
			</Dashboard>
		</div>
	)
}

describe('a right-to-left board', () => {
	it('grows the end edge with the left arrow, as the edge sits on the left', () => {
		const onLayout = vi.fn()

		renderUI(<Board dir="rtl" onLayout={onLayout} />)

		pressSplitter('A', 0, 'ArrowLeft')

		expect(lastEntry(onLayout, 'a')).toMatchObject({ x: 4, w: 9 })

		pressSplitter('A', 0, 'ArrowRight')

		pressSplitter('A', 0, 'ArrowRight')

		expect(lastEntry(onLayout, 'a')).toMatchObject({ x: 4, w: 7 })
	})

	it('keeps the arrow keys of a left-to-right board', () => {
		const onLayout = vi.fn()

		renderUI(<Board dir="ltr" onLayout={onLayout} />)

		pressSplitter('A', 0, 'ArrowRight')

		expect(lastEntry(onLayout, 'a')).toMatchObject({ x: 4, w: 9 })
	})

	it.each([
		['rtl', 'ArrowLeft', 16],
		['rtl', 'ArrowRight', 0],
		['ltr', 'ArrowLeft', 0],
		['ltr', 'ArrowRight', 16],
	] as const)('moves a tile of a %s board with %s to column %i', async (dir, code, x) => {
		const onLayout = vi.fn()

		const row = ['b', 'a', 'c'].map((id, index) => ({ id, x: index * 8, y: 0, w: 8, h: 10 }))

		renderUI(<Board dir={dir} initial={row} onLayout={onLayout} />)

		const grip = screen.getByRole('button', { name: 'Move A' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code, key: code })

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(lastEntry(onLayout, 'a')).toMatchObject({ x, y: 0, w: 8 })
	})
})
