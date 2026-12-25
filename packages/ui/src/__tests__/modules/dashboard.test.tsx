import { act } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import {
	Profiler,
	StrictMode,
	Suspense,
	createRef,
	use,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { createPortal } from 'react-dom'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import type { MockInstance } from 'vitest'
import { afterEach, describe, expect, onTestFinished, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../components/dialog'
import type {
	DashboardGestureEnd,
	DashboardHandle,
	DashboardLayoutItem,
	DashboardProps,
	DashboardSelection,
} from '../../modules/dashboard'
import {
	Dashboard,
	DashboardTile,
	useDashboardRows,
	useDashboardScope,
} from '../../modules/dashboard'
import { useDashboardTileId } from '../../modules/dashboard/context'
import type { DashboardStore } from '../../modules/dashboard/engine/dashboard-store'
import type { QueryGroup } from '../../modules/query/engine/types'
import { ControlScope } from '../../primitives/control/context'
import { useHeaderActions, useHeaderActionsValue } from '../../primitives/header'
import {
	allBySlot,
	attach,
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	frames,
	getSlot,
	nonEmpty,
	present,
	renderUI,
	screen,
	tick,
	unmountAtCleanup,
	within,
} from '../helpers'
import type { TileCarry } from '../helpers/dashboard-board'
import {
	ControlledDashboard,
	SALES_LAYOUT,
	SalesBoard,
	StoreProbe,
	carryTile,
	expectHiddenTiles,
	pressSplitter,
	settlePointerDrags,
	stubCanvasWidth,
	useControlledLayout,
} from '../helpers/dashboard-board'
import { pointerSensorDetached } from '../helpers/dnd-kit'
import { it, onFakeClock } from '../helpers/fake-clock'
import { serverMarkup } from '../helpers/hydrate'

stubCanvasWidth()

/** Three free-form tiles of one span: two in the first row, and one under the first. */
const GRID: DashboardLayoutItem[] = [
	{ id: 'a', x: 0, y: 0, w: 8, h: 10 },
	{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
	{ id: 'c', x: 0, y: 10, w: 8, h: 10 },
]

/** The spies of one drag case on {@link Grid}. */
type GridSpies = {
	onLayout?: (next: DashboardLayoutItem[]) => void
	onDragStart?: DashboardProps['onDragStart']
	onDragEnd?: DashboardProps['onDragEnd']
	onRemove?: () => void
}

/** A controlled board in edit mode with the {@link GRID} layout. It saves each commit. */
function Grid({ onLayout, onDragStart, onDragEnd, onRemove }: GridSpies) {
	return (
		<Dashboard
			aria-label="Sales"
			editing
			layout={useControlledLayout(GRID, onLayout)}
			onDragStart={onDragStart}
			onDragEnd={onDragEnd}
		>
			<DashboardTile id="a" title="Revenue" onRemove={onRemove} />

			<DashboardTile id="b" title="Traffic" />

			<DashboardTile id="c" title="Orders" />
		</Dashboard>
	)
}

/** Renders {@link Grid} with a new spy for each drag callback, and gives the spies. */
function renderGrid() {
	const onLayout = vi.fn()

	const onDragStart = vi.fn()

	const onDragEnd = vi.fn()

	const view = renderUI(
		<Grid onLayout={onLayout} onDragStart={onDragStart} onDragEnd={onDragEnd} />,
	)

	return { ...view, onLayout, onDragStart, onDragEnd }
}

/**
 * Counts the renders of each tile. `Counted` wraps a tile in a `Profiler` that
 * adds one to the count of its `id` each time the tile renders. The `Profiler`
 * hides the tile from the board.
 */
function tileCounter() {
	expectHiddenTiles()

	const renders = new Map<string, number>()

	function Counted({ id, children }: { id: string; children: ReactNode }) {
		return (
			<Profiler id={id} onRender={() => renders.set(id, (renders.get(id) ?? 0) + 1)}>
				{children}
			</Profiler>
		)
	}

	return { renders, Counted }
}

/** The text of the dnd-kit live region, which narrates each drag. */
function dragNarration(): string {
	return document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? ''
}

/** The press of the main mouse button, which the pointer sensor needs. */
const PRIMARY = { isPrimary: true, button: 0 }

/**
 * A widget whose menu the header row of its tile draws, as a chart does with
 * `ChartHeaderActions`. It gives its name to the controls, and keeps its own
 * menu button when the header row draws none.
 */
function MenuWidget({ name }: { name: string }) {
	const hosted = useHeaderActions(name)

	return hosted ? <p>{name}</p> : <button type="button">{`${name} menu`}</button>
}

/** The controls of a {@link MenuWidget} in the header row. They mark the name that the widget gives. */
function MenuActions({ name }: { name: string }) {
	const given = useHeaderActionsValue<string>()

	return (
		<button type="button" data-given={given ?? undefined}>
			{`${name} menu`}
		</button>
	)
}

describe('Dashboard', () => {
	it('renders each tile with a layout entry on the server, at its saved cell', () => {
		const html = renderToString(<SalesBoard />)

		expect(html).toContain('grid-area:1 / 1 / span 27 / span 12')

		expect(html).toContain('grid-area:1 / 13 / span 27 / span 12')

		expect(html).toContain('grid-area:28 / 1 / span 20 / span 8')
	})

	it('derives the row unit from the container, with no measurement', () => {
		const { container } = renderUI(<SalesBoard />)

		const canvas = bySlot(container, 'dashboard-canvas')

		// The CSS engine folds the division, so read the unit, not the exact string.
		expect(canvas?.style.getPropertyValue('--dashboard-row')).toContain('cqi')

		expect(canvas?.style.gridAutoRows).toBe('var(--dashboard-row)')

		expect(bySlot(container, 'dashboard')?.tagName).toBe('SECTION')
	})

	it('renders each tile title as a level 3 heading', () => {
		renderUI(<SalesBoard />)

		expect(screen.getByRole('heading', { level: 3, name: 'Revenue' })).toBeInTheDocument()
	})

	it('names each titled tile, and draws no grip at rest', () => {
		renderUI(<SalesBoard />)

		expect(screen.getByRole('group', { name: 'Revenue' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Move Revenue' })).not.toBeInTheDocument()
	})

	it('fades the splitter bars only where the reader allows motion', () => {
		const { container } = renderUI(<SalesBoard editing />)

		const transitions = (element: Element) =>
			[...element.classList].filter((name) => name.includes('transition'))

		// jsdom applies no Tailwind CSS, so the class carries the pin. Each splitter
		// fades its bar.
		for (const element of allBySlot(container, 'dashboard-resize-handle')) {
			for (const name of nonEmpty(transitions(element), 'transition class')) {
				expect(name.startsWith('motion-safe:')).toBe(true)
			}
		}
	})

	it('makes the content inert in edit mode, and keeps it live at rest', () => {
		const { container, rerender } = renderUI(<SalesBoard />)

		const [content] = allBySlot(container, 'dashboard-tile-content')

		expect(content).not.toHaveAttribute('inert')

		rerender(<SalesBoard editing />)

		expect(content).toHaveAttribute('inert')

		expect(screen.getByRole('button', { name: 'Move Revenue' })).toBeInTheDocument()

		// Each tile gets a grip; the tile with no header gets it on its corner.
		expect(allBySlot(container, 'dashboard-handle')).toHaveLength(3)

		// The grip is a native `<button>`, so dnd-kit's `role="button"` is redundant.
		for (const handle of allBySlot(container, 'dashboard-handle')) {
			expect(handle).not.toHaveAttribute('role')
		}
	})

	it('draws the controls of the widget in the header row at rest, and none in edit mode', () => {
		const board = (editing: boolean) => (
			<Dashboard aria-label="Sales" editing={editing} layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile
					id="a"
					title="Revenue"
					ratio={16 / 9}
					widgetActions={<MenuActions name="Revenue" />}
				>
					<MenuWidget name="Revenue" />
				</DashboardTile>

				<DashboardTile id="c" widgetActions={<MenuActions name="Untitled" />}>
					<MenuWidget name="Untitled" />
				</DashboardTile>
			</Dashboard>
		)

		const { container, rerender } = renderUI(board(false))

		const [header] = allBySlot(container, 'card-header')

		// The widget gives its state to the controls, and draws no copy of its own.
		expect(
			within(header as HTMLElement).getByRole('button', { name: 'Revenue menu' }),
		).toHaveAttribute('data-given', 'Revenue')

		expect(screen.getAllByRole('button', { name: 'Revenue menu' })).toHaveLength(1)

		// A tile with no header row draws no controls, so the widget keeps its own.
		expect(screen.getByRole('button', { name: 'Untitled menu' })).not.toHaveAttribute('data-given')

		rerender(board(true))

		expect(bySlot(header as HTMLElement, 'dashboard-tile-widget-actions')).toBeNull()

		// The content is inert in edit mode, so no widget draws its own controls,
		// also on a tile with no header row.
		expect(screen.queryByRole('button', { name: 'Revenue menu' })).toBeNull()

		expect(screen.queryByRole('button', { name: 'Untitled menu' })).toBeNull()
	})

	it('draws the controls of the widget in the header row of the server render', () => {
		const container = attach(
			serverMarkup(
				<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
					<DashboardTile id="a" title="Revenue" widgetActions={<MenuActions name="Revenue" />}>
						<MenuWidget name="Revenue" />
					</DashboardTile>
				</Dashboard>,
			),
		)

		const [header] = allBySlot(container, 'card-header')

		// The header row renders before the widget, so it draws the controls itself.
		expect(
			within(header as HTMLElement).getByRole('button', { name: 'Revenue menu' }),
		).toBeInTheDocument()

		expect(within(container).getAllByRole('button', { name: 'Revenue menu' })).toHaveLength(1)
	})

	it('gives the widget its own controls again when the controls in the header row throw', () => {
		function BrokenActions(): ReactNode {
			throw new Error('boom')
		}

		vi.spyOn(console, 'error').mockImplementation(() => {})

		const onTileError = vi.fn()

		const { container } = renderUI(
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={onTileError}
			>
				<DashboardTile id="a" title="Revenue" widgetActions={<BrokenActions />}>
					<MenuWidget name="Revenue" />
				</DashboardTile>
			</Dashboard>,
		)

		// The failed controls leave the header row, and the widget keeps its menu.
		expect(bySlot(container, 'dashboard-tile-widget-actions')).toBeNull()

		expect(screen.getByRole('button', { name: 'Revenue menu' })).toBeInTheDocument()

		expect(onTileError).toHaveBeenCalledWith('a', expect.any(Error))
	})

	it('gives the controls of the widget the scope of its tile', () => {
		// The controls read the data of the widget, so they read the same tile.
		function TileName() {
			return <span>{`Controls of ${useDashboardTileId()}`}</span>
		}

		const html = renderToString(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile id="a" title="Revenue" widgetActions={<TileName />}>
					<p>Chart</p>
				</DashboardTile>
			</Dashboard>,
		)

		expect(html).toContain('Controls of a')
	})

	it('draws the controls of the expanded copy in the title row of the dialog, out of the tile', () => {
		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile
					id="a"
					title="Revenue"
					expandable
					widgetActions={<MenuActions name="Revenue" />}
				>
					<MenuWidget name="Revenue" />
				</DashboardTile>
			</Dashboard>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Expand Revenue' }))

		const dialog = screen.getByRole('dialog')

		// The tile keeps its controls in its header row, and the title row of the
		// dialog draws the controls of the copy. Each copy gives its own controls
		// their state, and draws no copy of its own.
		expect(screen.getAllByRole('button', { name: 'Revenue menu' })).toHaveLength(2)

		const controls = within(dialog).getByRole('button', { name: 'Revenue menu' })

		expect(controls).toHaveAttribute('data-given', 'Revenue')

		// The controls share the title row with the title, as in the header row of the tile.
		expect(controls.parentElement?.parentElement).toContainElement(
			within(dialog).getByRole('heading', { name: 'Revenue' }),
		)

		expect(getSlot(dialog, 'dashboard-tile-expanded')).not.toContainElement(controls)
	})

	it('puts the expand control after the controls of the widget, at the far end of the row', () => {
		const { container } = renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile
					id="a"
					title="Revenue"
					expandable
					actions={<button type="button">Filter</button>}
					widgetActions={<MenuActions name="Revenue" />}
				>
					<MenuWidget name="Revenue" />
				</DashboardTile>
			</Dashboard>,
		)

		const [header] = allBySlot(container, 'card-header')

		// The DOM order is the visual order and the tab order.
		const names = within(header as HTMLElement)
			.getAllByRole('button')
			.map((button) => button.getAttribute('aria-label') ?? button.textContent)

		expect(names).toEqual(['Filter', 'Revenue menu', 'Expand Revenue'])
	})

	it('puts the hint button right after the title, before the actions', () => {
		const { container } = renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile
					id="a"
					title="Revenue"
					hint="Click a bar to filter the other tiles"
					expandable
					actions={<button type="button">Filter</button>}
				>
					<p>Chart</p>
				</DashboardTile>
			</Dashboard>,
		)

		const [header] = allBySlot(container, 'card-header')

		const names = within(header as HTMLElement)
			.getAllByRole('button')
			.map((button) => button.getAttribute('aria-label') ?? button.textContent)

		expect(names).toEqual(['About Revenue', 'Filter', 'Expand Revenue'])

		// The title and the hint button share the lead of the row, so the button follows the title.
		const hint = bySlot(header as HTMLElement, 'dashboard-tile-hint')

		expect(hint?.closest('div')).toContainElement(bySlot(header as HTMLElement, 'card-title'))

		// The hint shows in a tooltip, not as a line under the title.
		expect(bySlot(header as HTMLElement, 'card-description')).toBeNull()
	})

	it('draws a header row for a tile that has only a hint', () => {
		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile id="a" hint="Click a bar to filter the other tiles">
					<p>Chart</p>
				</DashboardTile>
			</Dashboard>,
		)

		expect(screen.getByRole('button', { name: 'About a' })).toBeInTheDocument()
	})

	it('shows the hint button after the title in the expand dialog', () => {
		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile
					id="a"
					title="Revenue"
					hint="Click a bar to filter the other tiles"
					expandable
				>
					<p>Chart</p>
				</DashboardTile>
			</Dashboard>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Expand Revenue' }))

		const dialog = screen.getByRole('dialog')

		const hint = within(dialog).getByRole('button', { name: 'About Revenue' })

		expect(hint.closest('div')).toContainElement(within(dialog).getByText('Revenue'))
	})

	it('draws no empty title row above a description alone in the expand dialog', () => {
		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile id="a" description="Last 30 days" expandable>
					<p>Chart</p>
				</DashboardTile>
			</Dashboard>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Expand a' }))

		const header = getSlot(screen.getByRole('dialog'), 'dialog-header')

		expect(header.children).toHaveLength(1)

		expect(header).toHaveTextContent('Last 30 days')
	})

	it('keeps the hit area of each header button to its own width', () => {
		const { container } = renderUI(<SalesBoard editing />)

		// jsdom applies no Tailwind CSS, so the class carries the pin. The icon
		// buttons of the row touch, so on a coarse pointer each hit area keeps to
		// its button. `touch-target-geometry.test.tsx` measures the cap.
		for (const header of allBySlot(container, 'card-header'))
			expect(header).toHaveClass('[--touch-target-gap-x:0px]')
	})

	it('gives each edge a keyboard splitter, and no south edge to a ratio tile', () => {
		renderUI(<SalesBoard editing />)

		expect(screen.getByRole('separator', { name: 'Resize Revenue' })).toHaveAttribute(
			'aria-orientation',
			'vertical',
		)

		expect(screen.getAllByRole('separator', { name: 'Resize c' })).toHaveLength(2)
	})

	it('gives a south splitter to a tile whose ratio is not usable', () => {
		renderUI(
			<SalesBoard editing>
				<DashboardTile id="d" title="Photo" ratio={0 / 0}>
					<div data-testid="content-d" />
				</DashboardTile>
			</SalesBoard>,
		)

		const splitters = screen.getAllByRole('separator', { name: 'Resize Photo' })

		expect(splitters).toHaveLength(2)

		const before = splitters[1]?.getAttribute('aria-valuenow')

		pressSplitter('Photo', 1, 'ArrowDown')

		expect(screen.getAllByRole('separator', { name: 'Resize Photo' })[1]).not.toHaveAttribute(
			'aria-valuenow',
			before ?? '',
		)
	})

	it('shows each splitter bar at rest where the primary pointer is coarse', () => {
		const { container } = renderUI(<SalesBoard editing />)

		const splitters = allBySlot(container, 'dashboard-resize-handle')

		// Two on the ratio tile "a", none on "b" at the end edge of the board, and three on the free-form tile.
		expect(splitters).toHaveLength(5)

		// jsdom applies no Tailwind CSS, so the class carries the pin. A touch screen
		// matches no hover, and a tap matches no focus-visible.
		for (const splitter of splitters)
			expect(splitter).toHaveClass('pointer-coarse:after:opacity-100')
	})

	it('commits a keyboard resize, and emits a ratio tile without h', () => {
		const onValueChange = vi.fn()

		function Controlled() {
			return <SalesBoard editing layout={useControlledLayout(SALES_LAYOUT, onValueChange)} />
		}

		renderUI(<Controlled />)

		pressSplitter('c', 0, 'ArrowRight')

		expect(onValueChange).toHaveBeenCalledTimes(1)

		const next = onValueChange.mock.calls[0]?.[0] as DashboardLayoutItem[]

		expect(next.find((item) => item.id === 'c')).toEqual({ id: 'c', x: 0, y: 27, w: 9, h: 20 })

		expect(next.find((item) => item.id === 'a')).toEqual({ id: 'a', x: 0, y: 0, w: 12 })
	})

	// A chord such as Alt+ArrowLeft (history back) is for the browser.
	it.each([
		['Alt+ArrowLeft', 'ArrowLeft', { altKey: true }],
		['Ctrl+ArrowRight', 'ArrowRight', { ctrlKey: true }],
		['Cmd+ArrowRight', 'ArrowRight', { metaKey: true }],
	])('ignores %s on a splitter and keeps its default', (_name, key, modifier) => {
		const onValueChange = vi.fn()

		function Controlled() {
			return <SalesBoard editing layout={useControlledLayout(SALES_LAYOUT, onValueChange)} />
		}

		renderUI(<Controlled />)

		const [east] = screen.getAllByRole('separator', { name: 'Resize c' })

		const proceeded = fireEvent.keyDown(present(east, 'east splitter of c'), { key, ...modifier })

		expect(proceeded).toBe(true)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('marks the grip and the card as held while the keyboard lifts a tile, so the grab hand closes', async () => {
		const { container } = renderUI(<SalesBoard editing />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		const card = grip.closest('[data-slot="card"]')

		expect(grip).not.toHaveAttribute('data-dragging')

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(grip).toHaveAttribute('data-dragging')

		expect(card).toHaveAttribute('data-dragging')

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(grip).not.toHaveAttribute('data-dragging')

		expect(bySlot(container, 'dashboard-placeholder')).toBeNull()
	})

	it('lifts no tile on Shift+Space', () => {
		renderUI(<SalesBoard editing />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		expect(fireEvent.keyDown(grip, { code: 'Space', key: ' ', shiftKey: true })).toBe(true)

		expect(grip).not.toHaveAttribute('data-dragging')
	})

	it('keeps the lift of a tile while Space stays down', () => {
		const onDragStart = vi.fn()

		const onDragEnd = vi.fn()

		renderUI(<Grid onDragStart={onDragStart} onDragEnd={onDragEnd} />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		// A held key repeats, and each repeat would drop or lift the tile again.
		for (let count = 0; count < 3; count++) {
			expect(fireEvent.keyDown(grip, { code: 'Space', key: ' ', repeat: true })).toBe(false)
		}

		expect(onDragStart).toHaveBeenCalledOnce()

		expect(onDragEnd).not.toHaveBeenCalled()

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter' })

		expect(fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter', repeat: true })).toBe(false)
	})

	it('gives the grip the violet focus ring of a lift while the keyboard carries the tile', async () => {
		renderUI(<SalesBoard editing />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		// jsdom applies no Tailwind CSS, so the class carries the pin.
		expect(grip).toHaveClass('focus-visible:outline-focus-600')

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(grip).toHaveClass('focus-visible:outline-violet-600')

		expect(grip).not.toHaveClass('focus-visible:outline-focus-600')

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(grip).toHaveClass('focus-visible:outline-focus-600')

		expect(grip).not.toHaveClass('focus-visible:outline-violet-600')
	})

	it('cancels a pointer drag on Escape, and keeps the dialog around the board open', async () => {
		onTestFinished(pointerSensorDetached)

		const onOpenChange = vi.fn()

		const onDragEnd = vi.fn()

		renderUI(
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit the board">
					<SalesBoard editing onDragEnd={onDragEnd} />
				</DialogPanel>
			</Dialog>,
		)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		carryTile(grip).move('ArrowRight', 2)

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(grip).not.toHaveAttribute('data-dragging')

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'a', canceled: true }),
		)
	})

	it('puts a lifted tile back on Escape, and keeps the dialog around the board open', async () => {
		const onOpenChange = vi.fn()

		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		renderUI(
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit the board">
					<SalesBoard
						editing
						onDragEnd={onDragEnd}
						layout={{ defaultValue: SALES_LAYOUT, onValueChange: onLayout }}
					/>
				</DialogPanel>
			</Dialog>,
		)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		expect(onLayout).toHaveBeenCalledTimes(1)

		expect(fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })).toBe(false)

		expect(onOpenChange).not.toHaveBeenCalled()

		// Escape commits the layout from the start of the lift.
		expect(onLayout).toHaveBeenCalledTimes(2)

		expect(onLayout.mock.lastCall?.[0]).toEqual(SALES_LAYOUT)

		await expectAnnouncement(
			'Canceled. Revenue returned to column 1 of 24, row 1, 12 columns wide.',
			'assertive',
		)

		expect(grip).not.toHaveAttribute('data-dragging')

		// The lift ends on the cells of its start, so its end is canceled.
		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: SALES_LAYOUT,
		})

		// With no lift, the next Escape reaches the dialog.
		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('shows the grabbing cursor on the whole page while a tile drags, until the drop or the cancel', async () => {
		onTestFinished(pointerSensorDetached)

		renderUI(<SalesBoard editing />)

		const cursor = () => document.head.querySelector('style[data-drag-cursor]')

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		carryTile(grip)

		expect(cursor()).not.toBeNull()

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(cursor()).toBeNull()

		await pointerSensorDetached()

		const carry = carryTile(grip)

		expect(cursor()).not.toBeNull()

		carry.drop()

		await act(tick)

		expect(cursor()).toBeNull()
	})

	it('shows no grabbing cursor for a keyboard lift', () => {
		renderUI(<SalesBoard editing />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(document.head.querySelector('style[data-drag-cursor]')).toBeNull()
	})

	it('brackets a keyboard lift with onDragStart and onDragEnd, around its steps', () => {
		const log: string[] = []

		const saved: DashboardLayoutItem[][] = []

		const ends: DashboardGestureEnd[] = []

		renderUI(
			<Grid
				onLayout={(next) => {
					saved.push(next)

					log.push('layout')
				}}
				onDragStart={({ id }) => log.push(`start ${id}`)}
				onDragEnd={(event) => {
					ends.push(event)

					log.push(`end ${event.id} ${event.canceled}`)
				}}
			/>,
		)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter' })

		expect(log).toEqual(['start a', 'layout', 'end a false'])

		// The end gives the layout that the step saved.
		expect(ends[0]?.layout).toEqual(saved[0])
	})

	it('gives the saved layout at the end of a lift, after a change from outside', () => {
		const onDragEnd = vi.fn()

		const moved: DashboardLayoutItem[] = [
			...GRID.slice(0, 2),
			{ id: 'c', x: 8, y: 10, w: 8, h: 10 },
		]

		const board = (value: DashboardLayoutItem[]) => (
			<Dashboard
				aria-label="Sales"
				editing
				layout={{ value, onValueChange: vi.fn() }}
				onDragEnd={onDragEnd}
			>
				<DashboardTile id="a" title="Revenue" />

				<DashboardTile id="b" title="Traffic" />

				<DashboardTile id="c" title="Orders" />
			</Dashboard>
		)

		const { rerender } = renderUI(board(GRID))

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		rerender(board(moved))

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter' })

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: moved })
	})

	it('ends a keyboard lift when the board unmounts', () => {
		const { onDragStart, onDragEnd, unmount } = renderGrid()

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: GRID })

		unmount()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: GRID })
	})

	it('commits each step of a keyboard lift, and keeps the steps on Enter', async () => {
		const onLayout = vi.fn()

		renderUI(
			<SalesBoard editing layout={{ defaultValue: SALES_LAYOUT, onValueChange: onLayout }} />,
		)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		expect(grip).toBePressed()

		await expectAnnouncement(/Picked up Revenue\./, 'assertive')

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		expect(onLayout).toHaveBeenCalledTimes(1)

		const moved = onLayout.mock.lastCall?.[0]

		fireEvent.keyDown(grip, { code: 'Enter', key: 'Enter' })

		await expectAnnouncement('Dropped Revenue.', 'assertive')

		expect(grip).not.toHaveAttribute('aria-pressed')

		// A drop commits nothing more, and Escape after it puts nothing back.
		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(onLayout).toHaveBeenCalledExactlyOnceWith(moved)
	})

	describe('Escape on a lift', () => {
		/** Renders a board, and gives the call that changes tile c from outside. */
		function renderLive(initial = GRID, minWidth = 0) {
			const board: {
				change?: (next?: object, id?: string) => void
				layout: DashboardLayoutItem[]
			} = {
				layout: initial,
			}

			const onDragEnd = vi.fn()

			function Live() {
				const [value, setValue] = useState(initial)

				board.layout = value

				board.change = (next = { h: 12 }, id = 'c') =>
					setValue((prev) => prev.map((item) => (item.id === id ? { ...item, ...next } : item)))

				return (
					<Dashboard
						aria-label="Sales"
						editing
						layout={{ value, onValueChange: setValue }}
						onDragEnd={onDragEnd}
					>
						<DashboardTile id="a" title="Revenue" minWidth={minWidth} />

						<DashboardTile id="b" title="Traffic" minWidth={minWidth} />

						<DashboardTile id="c" title="Orders" minWidth={minWidth} />

						{initial.length > 3 && <DashboardTile id="d" title="Costs" />}
					</Dashboard>
				)
			}

			renderUI(<Live />)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			const press = (key: string) => fireEvent.keyDown(grip, { key })

			return { board, press, onDragEnd }
		}

		const CHANGED = GRID.map((item) => (item.id === 'c' ? { ...item, h: 12 } : item))

		it.each([
			['after the last step', ['ArrowRight'], []],
			['before the last step', ['ArrowRight'], ['ArrowRight']],
		])('puts the tile back and keeps a change %s', (_name, first, then) => {
			const { board, press, onDragEnd } = renderLive()

			press(' ')

			for (const key of first) press(key)

			expect(board.layout).not.toEqual(GRID)

			act(() => board.change?.())

			for (const key of then) press(key)

			press('Escape')

			expect(board.layout.find((item) => item.id === 'a')).toEqual(GRID[0])

			expect(board.layout.find((item) => item.id === 'b')).toEqual(GRID[1])

			expect(board.layout.find((item) => item.id === 'c')).toEqual(CHANGED[2])

			expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
				id: 'a',
				canceled: true,
				layout: board.layout,
			})
		})

		it('puts the tile back with a span that the app gave it during the lift', () => {
			const { board, press } = renderLive()

			press(' ')

			press('ArrowRight')

			act(() => board.change?.({ h: 9 }, 'a'))

			press('Escape')

			expect(board.layout.find((item) => item.id === 'a')).toEqual({ ...GRID[0], h: 9 })
		})

		it('commits the start when the app took the first step and not the last one', () => {
			const onLayout = vi.fn()

			function Slow() {
				const [value, setValue] = useState(GRID)

				const take = (next: DashboardLayoutItem[]) => {
					onLayout(next)

					if (onLayout.mock.calls.length === 1) setValue(next)
				}

				return (
					<Dashboard aria-label="Sales" editing layout={{ value, onValueChange: take }}>
						<DashboardTile id="a" title="Revenue" />

						<DashboardTile id="b" title="Traffic" />

						<DashboardTile id="c" title="Orders" />
					</Dashboard>
				)
			}

			renderUI(<Slow />)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			for (const key of [' ', 'ArrowRight', 'ArrowLeft', 'Escape']) fireEvent.keyDown(grip, { key })

			expect(onLayout).toHaveBeenCalledTimes(3)

			expect(onLayout.mock.lastCall?.[0]).toEqual(GRID)
		})

		it('puts back an overlap that the saved layout had', () => {
			const overlap = [
				...GRID.slice(0, 2),
				{ id: 'c', x: 0, y: 20, w: 8, h: 10 },
				{ id: 'd', x: 4, y: 25, w: 8, h: 10 },
			]

			const { board, press } = renderLive(overlap)

			press(' ')

			press('ArrowRight')

			press('Escape')

			expect(board.layout).toEqual(overlap)
		})

		it('commits the start when the app takes an early step late', () => {
			const onLayout = vi.fn()

			const app: { take?: (next: DashboardLayoutItem[]) => void } = {}

			function Late() {
				const [value, setValue] = useState(GRID)

				app.take = setValue

				return (
					<Dashboard aria-label="Sales" editing layout={{ value, onValueChange: onLayout }}>
						<DashboardTile id="a" title="Revenue" />

						<DashboardTile id="b" title="Traffic" />

						<DashboardTile id="c" title="Orders" />
					</Dashboard>
				)
			}

			renderUI(<Late />)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			for (const key of [' ', 'ArrowRight', 'ArrowDown']) fireEvent.keyDown(grip, { key })

			expect(onLayout).toHaveBeenCalledTimes(2)

			act(() => app.take?.(onLayout.mock.calls[0]?.[0]))

			fireEvent.keyDown(grip, { key: 'Escape' })

			expect(onLayout.mock.lastCall?.[0]).toEqual(GRID)
		})

		it('keeps a tile that moved from outside into the start cell', () => {
			const { board, press } = renderLive()

			press(' ')

			press('ArrowRight')

			act(() => board.change?.({ x: 0, y: 0 }))

			press('Escape')

			expect(board.layout.find((item) => item.id === 'c')).toMatchObject({ x: 0, y: 0 })

			// The free cell that is the nearest to the start.
			expect(board.layout.find((item) => item.id === 'a')).toMatchObject({ x: 0, y: 10 })
		})

		it.each([
			['to the nearest free cell', { h: 12 }, { x: 0, y: 12 }],
			['in the cell of the step when that is the nearest one', {}, { x: 0, y: 10 }],
		])('gives the tile its start span back, %s', (_, change, place) => {
			const row = GRID.map((item) => (item.id === 'c' ? { ...item, x: 16, y: 0 } : item))

			const { board, press } = renderLive(row)

			press(' ')

			press('ArrowDown')

			expect(board.layout.find((item) => item.id === 'a')).toMatchObject({ y: 10, w: 24 })

			act(() => board.change?.({ x: 0, y: 0, ...change }))

			press('Escape')

			expect(board.layout.find((item) => item.id === 'a')).toMatchObject({ ...place, w: 8, h: 10 })
		})

		// A minimum width wider than the canvas puts the board in the re-pack.
		it('puts the tile back in reading order in the re-pack', () => {
			// Traffic has a span of its own, so a drag to its cell does not change places with it.
			const wide = GRID.map((item) => (item.id === 'b' ? { ...item, w: 12 } : item))

			const { board, press } = renderLive(wide, 2000)

			press(' ')

			press('ArrowDown')

			act(() => board.change?.())

			press('Escape')

			const order = board.layout.toSorted((a, b) => a.y - b.y || a.x - b.x).map((item) => item.id)

			expect(order).toEqual(['a', 'b', 'c'])

			expect(board.layout.find((item) => item.id === 'c')?.h).toBe(12)
		})

		it('puts back each tile that a step moved when nothing changed from outside', () => {
			const gapped = GRID.map((item) => (item.id === 'c' ? { ...item, y: 30 } : item))

			const { board, press } = renderLive(gapped, 2000)

			press(' ')

			press('ArrowDown')

			// Traffic takes the first place.
			expect(board.layout.find((item) => item.id === 'b')?.x).toBe(0)

			press('Escape')

			expect(board.layout).toEqual(gapped)
		})

		it('commits the start when the app has not taken the last step yet', () => {
			const onLayout = vi.fn()

			renderUI(
				<Dashboard aria-label="Sales" editing layout={{ value: GRID, onValueChange: onLayout }}>
					<DashboardTile id="a" title="Revenue" />

					<DashboardTile id="b" title="Traffic" />

					<DashboardTile id="c" title="Orders" />
				</Dashboard>,
			)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			for (const key of [' ', 'ArrowRight', 'Escape']) fireEvent.keyDown(grip, { key })

			expect(onLayout).toHaveBeenCalledTimes(2)

			expect(onLayout.mock.lastCall?.[0]).toEqual(GRID)
		})
	})

	it('scrolls the grip of a lifted tile into view after a step', async () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderUI(<SalesBoard editing layout={{ defaultValue: SALES_LAYOUT }} />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		// The focus and the scroll come on the frame after the step.
		await act(() => frames())

		expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' })

		expect(scroll.mock.contexts[0]).toBe(grip)

		expect(grip).toHaveFocus()
	})

	it('scrolls the grip of a lifted tile into view after Escape puts it back', async () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderUI(<SalesBoard editing layout={{ defaultValue: SALES_LAYOUT }} />)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		await act(() => frames())

		// The step scrolled once, so the count starts after it.
		scroll.mockClear()

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		await act(() => frames())

		expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' })

		expect(scroll.mock.contexts[0]).toBe(grip)

		expect(grip).toHaveFocus()
	})

	it('lifts no tile under a lock', () => {
		const onLayout = vi.fn()

		renderUI(
			<ControlScope locked={true}>
				<SalesBoard editing layout={{ defaultValue: SALES_LAYOUT, onValueChange: onLayout }} />
			</ControlScope>,
		)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		fireEvent.keyDown(grip, { code: 'ArrowDown', key: 'ArrowDown' })

		expect(grip).not.toHaveAttribute('data-dragging')

		expect(onLayout).not.toHaveBeenCalled()
	})

	// dnd-kit removes the document listeners of a pointer sensor 50 ms after a
	// release. The setups drop the timers of the fake clock after each case, so
	// this hook runs the wait first, also after a case that fails.
	describe('pointer gestures', () => {
		onFakeClock()

		afterEach(pointerSensorDetached)

		it('drags a card with the pointer to the end of its row, which fills, and ends the drop once', () => {
			const { container, onLayout, onDragStart, onDragEnd } = renderGrid()

			const card = screen.getByRole('group', { name: 'Revenue' })

			fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Revenue' }), {
				...PRIMARY,
				clientX: 0,
				clientY: 0,
			})

			// The pointer sensor lifts the tile after 3 px of travel.
			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(onDragStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: GRID })

			expect(card).toHaveAttribute('data-dragging')

			// At a 50 px pitch, 800 px is 16 columns: the free cells at the end of the first row.
			// Traffic and Revenue share the full width.
			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 800, clientY: 0 })

			expect(bySlot(container, 'dashboard-placeholder')?.style.gridArea).toBe(
				'1 / 13 / span 10 / span 12',
			)

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 800, clientY: 0 })

			expect(onLayout).toHaveBeenCalledTimes(1)

			expect(onLayout.mock.lastCall?.[0]).toContainEqual({ id: 'a', x: 12, y: 0, w: 12, h: 10 })

			expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ id: 'a', canceled: false }),
			)
		})

		it('ends a keyboard lift before a pointer drag of the tile starts', () => {
			const log: string[] = []

			renderUI(
				<Grid
					onDragStart={({ id }) => log.push(`start ${id}`)}
					onDragEnd={({ id, canceled }) => log.push(`end ${id} ${canceled}`)}
				/>,
			)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

			fireEvent.pointerDown(grip, { ...PRIMARY, clientX: 0, clientY: 0 })

			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(log).toEqual(['start a', 'end a true', 'start a'])

			// The pointer drag holds the grip pressed.
			expect(grip).toBePressed()

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(log).toEqual(['start a', 'end a true', 'start a', 'end a true'])

			// The drop leaves no lift behind.
			expect(grip).not.toHaveAttribute('aria-pressed')
		})

		it('ends a keyboard lift before a pointer drag of another tile starts', () => {
			const log: string[] = []

			renderUI(
				<Grid
					onDragStart={({ id }) => log.push(`start ${id}`)}
					onDragEnd={({ id, canceled }) => log.push(`end ${id} ${canceled}`)}
				/>,
			)

			const lifted = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => lifted.focus())

			fireEvent.keyDown(lifted, { code: 'Space', key: ' ' })

			// A touch drag moves no focus, so the lifted grip gets no blur.
			fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Traffic' }), {
				...PRIMARY,
				clientX: 0,
				clientY: 0,
			})

			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(log).toEqual(['start a', 'end a true', 'start b'])

			expect(lifted).not.toHaveAttribute('aria-pressed')

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(log).toEqual(['start a', 'end a true', 'start b', 'end b true'])
		})

		it('starts no drag from a press on the card outside the grip', () => {
			const onDragStart = vi.fn()

			renderUI(<Grid onDragStart={onDragStart} />)

			const card = screen.getByRole('group', { name: 'Revenue' })

			fireEvent.pointerDown(card, { ...PRIMARY, clientX: 0, clientY: 0 })

			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(onDragStart).not.toHaveBeenCalled()

			expect(card).not.toHaveAttribute('data-dragging')

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })
		})

		it('starts no drag from a press on a tile control that moves', () => {
			const onDragStart = vi.fn()

			renderUI(<Grid onDragStart={onDragStart} onRemove={vi.fn()} />)

			const remove = screen.getByRole('button', { name: 'Remove Revenue' })

			fireEvent.pointerDown(remove, { ...PRIMARY, clientX: 0, clientY: 0 })

			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(onDragStart).not.toHaveBeenCalled()

			expect(screen.getByRole('group', { name: 'Revenue' })).not.toHaveAttribute('data-dragging')

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })
		})

		it.each([
			['an app action', 'Menu'],
			['the portal of an app action', 'Item'],
			['Clear', 'Clear the selection in Revenue'],
		])('starts no drag from a press on %s that moves, and runs its click', (_, name) => {
			const onDragStart = vi.fn()

			const onPress = vi.fn()

			// A menu of the app renders its items in a portal, and React bubbles their events to the card.
			const actions = (
				<>
					<button type="button" onClick={onPress}>
						Menu
					</button>

					{createPortal(
						<button type="button" onClick={onPress}>
							Item
						</button>,
						document.body,
					)}
				</>
			)

			renderUI(
				<ControlledDashboard
					aria-label="Sales"
					editing
					initial={GRID}
					selection={{
						defaultValue: [{ source: 'a', field: 'region', values: ['West'] }],
						onValueChange: onPress,
					}}
					onDragStart={onDragStart}
				>
					<DashboardTile id="a" title="Revenue" actions={actions} />

					<DashboardTile id="b" title="Traffic" />
				</ControlledDashboard>,
			)

			const control = screen.getByRole('button', { name })

			// A travel of 4 px passes the 3 px at which the pointer sensor lifts a tile.
			fireEvent.pointerDown(control, { ...PRIMARY, clientX: 0, clientY: 0 })

			fireEvent.pointerMove(document, { ...PRIMARY, clientX: 4, clientY: 0 })

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 4, clientY: 0 })

			// A lift stops the next click on the document, so the control runs only when no drag starts.
			fireEvent.click(control)

			expect(onDragStart).not.toHaveBeenCalled()

			expect(onPress).toHaveBeenCalledTimes(1)
		})
	})

	it('reports each change of the projection to the app', () => {
		const onProjectedChange = vi.fn()

		const board = (minWidth: number) => (
			<Dashboard
				aria-label="Sales"
				editing
				layout={{ defaultValue: SALES_LAYOUT }}
				onProjectedChange={onProjectedChange}
			>
				<DashboardTile id="c" title="Orders" minWidth={minWidth} />
			</Dashboard>
		)

		// At a 50 px pitch, 8 columns hold 400 px.
		const { rerender } = renderUI(board(0))

		expect(onProjectedChange).not.toHaveBeenCalled()

		rerender(board(600))

		expect(onProjectedChange).toHaveBeenCalledExactlyOnceWith(true)

		// In the re-pack, a tile drags to reorder, and it does not resize.
		expect(screen.getByRole('button', { name: 'Move Orders' })).toBeInTheDocument()

		expect(screen.queryByRole('separator', { name: 'Resize Orders' })).not.toBeInTheDocument()

		rerender(board(0))

		expect(onProjectedChange).toHaveBeenLastCalledWith(false)

		expect(onProjectedChange).toHaveBeenCalledTimes(2)
	})

	// The first render paints the saved layout. A board whose first measure
	// projects reports `true` one time, after the mount.
	it('reports a projection that the first measure makes', () => {
		const onProjectedChange = vi.fn()

		renderUI(
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onProjectedChange={onProjectedChange}
			>
				<DashboardTile id="c" title="Orders" minWidth={600} />
			</Dashboard>,
		)

		expect(onProjectedChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	it('renders only the tile whose cell changed', () => {
		const { renders, Counted } = tileCounter()

		renderUI(
			<Dashboard aria-label="Sales" editing layout={{ defaultValue: SALES_LAYOUT }}>
				<Counted id="a">
					<DashboardTile id="a" title="Revenue" ratio={16 / 9} />
				</Counted>

				<Counted id="c">
					<DashboardTile id="c" title="Orders" />
				</Counted>
			</Dashboard>,
		)

		renders.clear()

		pressSplitter('Orders', 0, 'ArrowRight')

		expect(renders.get('c')).toBeGreaterThan(0)

		expect(renders.get('a')).toBeUndefined()
	})

	it('keeps a tile that did not hydrate yet when the app renders the board again with the same children', async () => {
		// The widget suspends on the client, so its tile stays on the server markup.
		let held = false

		const never = new Promise<never>(() => {})

		function Widget() {
			if (held) use(never)

			return <p>Server text</p>
		}

		// The app keeps the children, as a constant.
		const tiles = (
			<DashboardTile id="a" title="Revenue" mount="always">
				<Widget />
			</DashboardTile>
		)

		const board = (label: string) => (
			<Dashboard aria-label={label} layout={{ defaultValue: SALES_LAYOUT }}>
				{tiles}
			</Dashboard>
		)

		const container = attach(serverMarkup(board('Sales')))

		held = true

		const onRecoverableError = vi.fn()

		const root = await act(async () =>
			unmountAtCleanup(hydrateRoot(container, board('Sales'), { onRecoverableError })),
		)

		await act(async () => root.render(board('Revenue')))

		// A forced hydration would suspend, and the tile would show its fallback.
		expect(container.textContent).toContain('Server text')

		expect(onRecoverableError).not.toHaveBeenCalled()
	})

	it('paints each tile once on mount, when the registered cell equals the cell of its entry', () => {
		const { renders, Counted } = tileCounter()

		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<Counted id="a">
					<DashboardTile id="a" title="Revenue" ratio={16 / 9} />
				</Counted>

				<Counted id="c">
					<DashboardTile id="c" title="Orders" />
				</Counted>
			</Dashboard>,
		)

		// Each tile paints its entry before it registers, and the registration gives the same cell.
		// The second commit is the title tooltip, which keeps its trigger node in state, as
		// floating-ui does. A registration that moves the tile adds a third.
		expect(Object.fromEntries(renders)).toEqual({ a: 2, c: 2 })
	})

	it('renders only the tiles that change on a preview frame', async () => {
		const { renders, Counted } = tileCounter()

		const { container } = renderUI(
			<Dashboard aria-label="Sales" editing layout={{ defaultValue: GRID }}>
				<Counted id="a">
					<DashboardTile id="a" title="Revenue" />
				</Counted>

				<Counted id="b">
					<DashboardTile id="b" title="Traffic" />
				</Counted>

				<Counted id="c">
					<DashboardTile id="c" title="Orders" />
				</Counted>
			</Dashboard>,
		)

		onTestFinished(pointerSensorDetached)

		const grip = screen.getByRole('button', { name: 'Move Orders' })

		const carry = carryTile(grip)

		carry.move('ArrowRight', 7)

		renders.clear()

		// Eight columns to the right, Orders fills its row. The row over it does not change.
		carry.move('ArrowRight')

		expect(bySlot(container, 'dashboard-placeholder')?.style.gridArea).toBe(
			'11 / 1 / span 10 / span 24',
		)

		expect(Object.fromEntries(renders)).toEqual({ c: 1 })

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })
	})

	it('wakes no reader of the store for a drag step that still changes nothing', async () => {
		let board: DashboardStore | undefined

		renderUI(
			<Dashboard aria-label="Sales" editing layout={{ defaultValue: GRID }}>
				<StoreProbe
					onStore={(store) => {
						board = store
					}}
				/>

				<DashboardTile id="a" title="Revenue" />

				<DashboardTile id="b" title="Traffic" />

				<DashboardTile id="c" title="Orders" />
			</Dashboard>,
		)

		onTestFinished(pointerSensorDetached)

		const grip = screen.getByRole('button', { name: 'Move Revenue' })

		const carry = carryTile(grip)

		const listener = vi.fn()

		if (!board) throw new Error('StoreProbe gave no store')

		board.subscribe(listener)

		// One column to the right, Revenue meets Traffic and snaps back to its start cell.
		carry.move('ArrowRight')

		expect(dragNarration()).toBe('Revenue cannot go here. A drop now changes nothing.')

		expect(listener).not.toHaveBeenCalled()

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })
	})

	it('confines an error to its tile, reports it, and retries', () => {
		const onTileError = vi.fn()

		let fail = true

		function Flaky() {
			if (fail) throw new Error('boom')

			return <p>Recovered</p>
		}

		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={onTileError}
			>
				<DashboardTile id="a" title="Revenue">
					<Flaky />
				</DashboardTile>

				<DashboardTile id="b" title="Traffic">
					<p>Fine</p>
				</DashboardTile>
			</Dashboard>,
		)

		expect(screen.getByRole('alert')).toHaveTextContent('Revenue failed to render.')

		expect(screen.getByText('Fine')).toBeInTheDocument()

		expect(onTileError).toHaveBeenCalledWith('a', expect.any(Error))

		fail = false

		// `Button` sets no `type`, so without one Retry would submit an enclosing form.
		expect(screen.getByRole('button', { name: 'Retry' })).toHaveAttribute('type', 'button')

		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

		expect(screen.getByText('Recovered')).toBeInTheDocument()
	})

	/** The props of the test widgets. Only `fail` changes the output. */
	type WidgetProps = {
		fail: boolean
		rows?: number[]
		onPick?: () => void
		value?: unknown
	}

	/** A widget that throws while `fail` is set. */
	function Widget({ fail }: WidgetProps) {
		if (fail) throw new Error('boom')

		return <p>Recovered</p>
	}

	/** A widget that renders, and then throws in a layout effect while `fail` is set. */
	function LayoutEffectWidget({ fail }: WidgetProps) {
		useLayoutEffect(() => {
			if (fail) throw new Error('boom')
		})

		return <p>Recovered</p>
	}

	/** A widget that renders, and then throws in a passive effect while `fail` is set. */
	function PassiveEffectWidget({ fail }: WidgetProps) {
		useEffect(() => {
			if (fail) throw new Error('boom')
		})

		return <p>Recovered</p>
	}

	/**
	 * A widget that throws in a layout effect while `fail` is set, but only on the
	 * second run of the effect. StrictMode gives the second run on each mount.
	 */
	function LayoutEffectRerunWidget({ fail }: WidgetProps) {
		const ran = useRef(false)

		useLayoutEffect(() => {
			if (fail && ran.current) throw new Error('boom')

			ran.current = true
		})

		return <p>Recovered</p>
	}

	/**
	 * A widget that throws in a passive effect while `fail` is set, but only on the
	 * second run of the effect. StrictMode gives the second run on each mount.
	 */
	function PassiveEffectRerunWidget({ fail }: WidgetProps) {
		const ran = useRef(false)

		useEffect(() => {
			if (fail && ran.current) throw new Error('boom')

			ran.current = true
		})

		return <p>Recovered</p>
	}

	/** The promise of each `value` of {@link SuspendingWidget}. */
	const loads = new WeakMap<object, Promise<void>>()

	/** A widget that suspends once for each new object `value`, and then throws while `fail` is set. */
	function SuspendingWidget({ fail, value }: WidgetProps) {
		const key = Object(value)

		const load = loads.get(key) ?? Promise.resolve()

		loads.set(key, load)

		use(load)

		if (fail) throw new Error('boom')

		return <p>Recovered</p>
	}

	/** A widget that holds {@link SuspendingWidget} in its own Suspense boundary. */
	function NestedSuspenseWidget(props: WidgetProps) {
		return (
			<Suspense fallback={<p>Loading</p>}>
				<SuspendingWidget {...props} />
			</Suspense>
		)
	}

	/** A board with one tile that holds `widget`, and that reports each error to `onTileError`. */
	function errorBoard(widget: ReactNode, onTileError: DashboardProps['onTileError']) {
		return (
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={onTileError}
			>
				<DashboardTile id="a" title="Revenue">
					{widget}
				</DashboardTile>
			</Dashboard>
		)
	}

	it('keeps the error state for a new widget element until Retry', () => {
		const onTileError = vi.fn()

		vi.spyOn(console, 'error').mockImplementation(() => {})

		const { rerender } = renderUI(errorBoard(<Widget fail />, onTileError))

		// A fixed element renders nothing again on its own.
		rerender(errorBoard(<Widget fail={false} />, onTileError))

		expect(screen.getByRole('alert')).toHaveTextContent('Revenue failed to render.')

		expect(onTileError).toHaveBeenCalledTimes(1)

		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

		expect(screen.getByText('Recovered')).toBeInTheDocument()
	})

	it.each([
		['an equal element', () => <Widget fail />],
		['an element with new inline props', () => <Widget fail rows={[1]} onPick={() => {}} />],
	])(
		'reports an error once when onTileError sets app state, and the parent renders %s',
		(_, widget) => {
			const onReport = vi.fn()

			vi.spyOn(console, 'error').mockImplementation(() => {})

			function App() {
				const [reports, setReports] = useState<unknown[]>([])

				return (
					<Dashboard
						aria-label="Sales"
						layout={{ defaultValue: SALES_LAYOUT }}
						onTileError={(_id, error) => {
							onReport()

							setReports((prev) => [...prev, error])
						}}
					>
						<DashboardTile id="a" title={`Revenue ${reports.length}`}>
							{widget()}
						</DashboardTile>
					</Dashboard>
				)
			}

			renderUI(<App />)

			expect(screen.getByRole('alert')).toHaveTextContent('Revenue 1 failed to render.')

			expect(onReport).toHaveBeenCalledTimes(1)
		},
	)

	/**
	 * An app that sets state in each report, and gives `widget` a prop value from
	 * `make` on each render. The reports count holds the renders apart.
	 */
	function ReportingApp({
		fail,
		make,
		widget: Shown,
	}: {
		fail: boolean
		make: (reports: number) => unknown
		widget: ComponentType<WidgetProps>
	}) {
		const [reports, setReports] = useState(0)

		return (
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={() => setReports((prev) => prev + 1)}
			>
				<DashboardTile id="a" title={`Revenue ${reports}`}>
					<Shown fail={fail} value={make(reports)} />
				</DashboardTile>
			</Dashboard>
		)
	}

	/** A new `Map` that holds the reports count. */
	const reportsMap = (reports: number) => new Map([['west', reports]])

	it.each([
		['takes a new Map', () => new Map([['west', 1]]), Widget, false],
		['takes a new Intl formatter', () => new Intl.NumberFormat('en-US'), Widget, false],
		[
			'takes a stamp that changes on each render',
			(reports: number) => 1_700_000_000_000 + reports,
			Widget,
			false,
		],
		['throws in a layout effect', reportsMap, LayoutEffectWidget, false],
		['throws in a passive effect', reportsMap, PassiveEffectWidget, false],
		[
			'throws in a layout effect on its second run, under StrictMode',
			reportsMap,
			LayoutEffectRerunWidget,
			true,
		],
		[
			'throws in a passive effect on its second run, under StrictMode',
			reportsMap,
			PassiveEffectRerunWidget,
			true,
		],
	])(
		'reports an error once when onTileError sets app state, and the widget %s',
		(_, make, widget, reactStrictMode) => {
			vi.spyOn(console, 'error').mockImplementation(() => {})

			const { rerender } = renderUI(<ReportingApp fail make={make} widget={widget} />, {
				reactStrictMode,
			})

			// The render that the report causes gives a new element, and it renders nothing again.
			expect(screen.getByRole('alert')).toHaveTextContent('Revenue 1 failed to render.')

			// A fixed widget waits for Retry.
			rerender(<ReportingApp fail={false} make={make} widget={widget} />)

			expect(screen.getByRole('alert')).toHaveTextContent('Revenue 1 failed to render.')

			fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

			expect(screen.getByText('Recovered')).toBeInTheDocument()
		},
	)

	it.each([
		['suspends before it throws', SuspendingWidget],
		['suspends in its own Suspense boundary before it throws', NestedSuspenseWidget],
	])(
		'reports an error once when onTileError sets app state, and the widget %s',
		async (_, widget) => {
			vi.spyOn(console, 'error').mockImplementation(() => {})

			// A child that suspends needs an awaited act.
			await act(async () => {
				renderUI(<ReportingApp fail make={reportsMap} widget={widget} />)
			})

			// Each new Map suspends once. The report renders the app again, and the tile renders nothing again.
			for (let round = 0; round < 5; round++) {
				await act(tick)
			}

			expect(screen.getByRole('alert')).toHaveTextContent('Revenue 1 failed to render.')
		},
	)

	it('confines an error in the actions to the header controls, and reports it', () => {
		const onTileError = vi.fn()

		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={onTileError}
			>
				<DashboardTile id="a" title="Revenue" actions={<Widget fail />}>
					<p>Chart</p>
				</DashboardTile>

				<DashboardTile id="b" title="Traffic" actions={<button type="button">Menu</button>}>
					<p>Fine</p>
				</DashboardTile>
			</Dashboard>,
		)

		// The controls go away with no error state, and the rest of the tile stays.
		const revenue = screen.getByRole('group', { name: 'Revenue' })

		expect(revenue).toHaveTextContent('Chart')

		expect(bySlot(revenue, 'dashboard-tile-actions')).toBeEmptyDOMElement()

		expect(screen.queryByRole('alert')).toBeNull()

		expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument()

		expect(onTileError).toHaveBeenCalledWith('a', expect.any(Error))
	})

	it('confines an error in the description to the header, and reports it', () => {
		const onTileError = vi.fn()

		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(
			<Dashboard
				aria-label="Sales"
				layout={{ defaultValue: SALES_LAYOUT }}
				onTileError={onTileError}
			>
				<DashboardTile id="a" title="Revenue" description={<Widget fail />}>
					<p>Chart</p>
				</DashboardTile>

				<DashboardTile id="b" title="Traffic" description="This year">
					<p>Fine</p>
				</DashboardTile>
			</Dashboard>,
		)

		// The description goes away with its element, and the title and the widget stay.
		const revenue = screen.getByRole('group', { name: 'Revenue' })

		expect(revenue).toHaveTextContent('Chart')

		expect(bySlot(revenue, 'card-description')).toBeNull()

		expect(screen.queryByRole('alert')).toBeNull()

		expect(screen.getByRole('group', { name: 'Traffic' })).toHaveTextContent('This year')

		expect(onTileError).toHaveBeenCalledWith('a', expect.any(Error))
	})

	it('renders the board on the server when a description throws', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		const html = renderToString(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<DashboardTile id="a" title="Revenue" description={<Widget fail />}>
					<p>Chart</p>
				</DashboardTile>

				<DashboardTile id="b" title="Traffic">
					<p>Fine</p>
				</DashboardTile>
			</Dashboard>,
		)

		// The Suspense boundary of the guard hands the error to a client render. The dev
		// error text names components, so match the markup of each widget.
		expect(html).toContain('<p>Chart</p>')

		expect(html).toContain('<p>Fine</p>')
	})

	it('shows nothing in place of actions that suspend, and keeps the board', async () => {
		const never = new Promise<never>(() => {})

		function Waiting(): ReactNode {
			return use(never)
		}

		// A child that suspends needs an awaited act.
		await act(async () => {
			renderUI(
				<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
					<DashboardTile id="a" title="Revenue" actions={<Waiting />}>
						<p>Chart</p>
					</DashboardTile>

					<DashboardTile id="b" title="Traffic">
						<p>Fine</p>
					</DashboardTile>
				</Dashboard>,
			)
		})

		const revenue = screen.getByRole('group', { name: 'Revenue' })

		expect(revenue).toHaveTextContent('Chart')

		expect(bySlot(revenue, 'dashboard-tile-actions')).toBeEmptyDOMElement()

		expect(screen.getByText('Fine')).toBeInTheDocument()
	})

	it('shows the placeholder in a tile whose widget suspends, and keeps the other tiles', async () => {
		const gate = deferred()

		function Slow(): ReactNode {
			use(gate.promise)

			return <p>Loaded</p>
		}

		// A child that suspends needs an awaited act.
		await act(async () => {
			renderUI(
				<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
					<DashboardTile id="a" title="Revenue">
						<Slow />
					</DashboardTile>

					<DashboardTile id="b" title="Traffic">
						<p>Fine</p>
					</DashboardTile>
				</Dashboard>,
			)
		})

		const revenue = screen.getByRole('group', { name: 'Revenue' })

		// The Suspense boundary of the tile holds the wait, so the board stays drawn.
		expect(bySlot(revenue, 'placeholder')).toBeInTheDocument()

		expect(screen.getByRole('group', { name: 'Traffic' })).toHaveTextContent('Fine')

		await act(async () => gate.resolve())

		expect(revenue).toHaveTextContent('Loaded')

		expect(bySlot(revenue, 'placeholder')).toBeNull()
	})
})

describe('Dashboard gesture owner', () => {
	settlePointerDrags()

	/** Lets dnd-kit tear down after a drop. */
	const settleTick = () => act(tick)

	/** The pointer drag of the last {@link lift}. */
	let carry: TileCarry | undefined

	/** Carries the tile of the grip `name` with the pointer the travel of `steps` presses of `code`. */
	async function lift(name: string, code = 'ArrowRight', steps = 0): Promise<HTMLElement> {
		const grip = screen.getByRole('button', { name })

		carry = carryTile(grip)

		carry.move(code, steps)

		return grip
	}

	/** Moves the pointer of the live drag the travel of one press of `code`. */
	function step(code: string): void {
		carry?.move(code)
	}

	/** Drops the live drag with a release. */
	async function drop(_grip: HTMLElement): Promise<void> {
		carry?.drop()

		await settleTick()
	}

	/** The painted grid area of the tile that holds `element`. */
	function readArea(element: HTMLElement): string {
		const shell = element.closest<HTMLElement>('[data-slot="dashboard-tile"]')

		return shell?.style.gridArea ?? ''
	}

	/** A controlled board that saves each commit, and reports it to `onLayout`. */
	function Controlled({
		editing = true,
		locked = false,
		onLayout,
		onDragEnd,
	}: {
		editing?: boolean
		/** A lock scope around the board, as a `Form` gives while a submit runs. */
		locked?: boolean
		onLayout: (next: DashboardLayoutItem[]) => void
		onDragEnd?: DashboardProps['onDragEnd']
	}) {
		return (
			<ControlScope locked={locked}>
				<SalesBoard
					editing={editing}
					onDragEnd={onDragEnd}
					layout={useControlledLayout(SALES_LAYOUT, onLayout)}
				/>
			</ControlScope>
		)
	}

	/** Collects the unhandled rejections of one case. */
	function collectRejections(): unknown[] {
		const rejections: unknown[] = []

		const onRejection = (reason: unknown) => {
			rejections.push(reason)
		}

		process.on('unhandledRejection', onRejection)

		onTestFinished(() => {
			process.off('unhandledRejection', onRejection)
		})

		return rejections
	}

	it('ends the settle phase of a drop whose onValueChange throws, and ends the drag once as canceled', async () => {
		const failure = new Error('The save failed.')

		const onValueChange = vi.fn(() => {
			throw failure
		})

		const onDragEnd = vi.fn()

		// dnd-kit runs the drop in an async handler, so the throw escapes as a rejection.
		const rejections = collectRejections()

		const { rerender } = renderUI(
			<SalesBoard editing layout={{ value: SALES_LAYOUT, onValueChange }} onDragEnd={onDragEnd} />,
		)

		// Twelve columns to the right, Revenue covers the cell of Traffic.
		await drop(await lift('Move Revenue', 'ArrowRight', 12))

		expect(onValueChange).toHaveBeenCalledTimes(1)

		expect(rejections).toEqual([failure])

		// The app keeps its value, so the drop saved nothing.
		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: SALES_LAYOUT,
		})

		// The app kept its layout, so each tile paints its saved cell.
		expect(readArea(screen.getByRole('group', { name: 'Revenue' }))).toBe(
			'1 / 1 / span 27 / span 12',
		)

		expect(readArea(screen.getByRole('group', { name: 'Traffic' }))).toBe(
			'1 / 13 / span 27 / span 12',
		)

		const moved = SALES_LAYOUT.map((item) => (item.id === 'c' ? { ...item, y: 40 } : item))

		rerender(<SalesBoard editing layout={{ value: moved, onValueChange }} onDragEnd={onDragEnd} />)

		expect(readArea(screen.getByTestId('content-c'))).toBe('41 / 1 / span 20 / span 8')
	})

	it('ends a drop as saved when the onValueChange of an uncontrolled layout throws', async () => {
		const failure = new Error('The save failed.')

		const onValueChange = vi.fn((_: DashboardLayoutItem[]) => {
			throw failure
		})

		const onDragEnd = vi.fn()

		const rejections = collectRejections()

		renderUI(
			<SalesBoard
				editing
				layout={{ defaultValue: SALES_LAYOUT, onValueChange }}
				onDragEnd={onDragEnd}
			/>,
		)

		await drop(await lift('Move Revenue', 'ArrowRight', 12))

		expect(rejections).toEqual([failure])

		// The board holds its own layout, so it keeps the drop.
		const saved = onValueChange.mock.lastCall?.[0]

		expect(saved).toContainEqual({ id: 'a', x: 12, y: 0, w: 12 })

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: false, layout: saved })

		expect(readArea(screen.getByRole('group', { name: 'Revenue' }))).toBe(
			'1 / 13 / span 27 / span 12',
		)
	})

	it('refuses a splitter step during a drag, so the drop commits alone and ends once', async () => {
		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		renderUI(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

		// Eight columns to the right, Revenue shifts against Traffic.
		const grip = await lift('Move Revenue', 'ArrowRight', 8)

		pressSplitter('c', 0, 'ArrowLeft')

		expect(onLayout).not.toHaveBeenCalled()

		await drop(grip)

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'a', canceled: false }),
		)

		expect(onLayout).toHaveBeenCalledTimes(1)

		const next = onLayout.mock.lastCall?.[0] as DashboardLayoutItem[]

		// Revenue and Traffic have one size, so two tiles on one cell share an origin.
		expect(new Set(next.map((item) => `${item.x},${item.y}`)).size).toBe(next.length)

		expect(next.find((item) => item.id === 'c')).toEqual({ id: 'c', x: 0, y: 27, w: 8, h: 20 })
	})

	it('paints the saved cell after a declined drop, and then lets tidy commit', async () => {
		const board = createRef<DashboardHandle>()

		const onValueChange = vi.fn()

		// Revenue sits under a gap, so tidy has a move to make.
		const saved: DashboardLayoutItem[] = [
			{ id: 'a', x: 0, y: 8, w: 8, h: 10 },
			{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
		]

		renderUI(
			<Dashboard ref={board} aria-label="Sales" editing layout={{ value: saved, onValueChange }}>
				<DashboardTile id="a" title="Revenue" />

				<DashboardTile id="b" title="Traffic" />
			</Dashboard>,
		)

		// The app keeps its value, so it declines the drop.
		await drop(await lift('Move Revenue', 'ArrowRight', 12))

		expect(onValueChange).toHaveBeenCalledTimes(1)

		expect(readArea(screen.getByRole('group', { name: 'Revenue' }))).toBe(
			'9 / 1 / span 10 / span 8',
		)

		let moved = false

		act(() => {
			moved = board.current?.tidy() ?? false
		})

		expect(moved).toBe(true)

		expect(onValueChange).toHaveBeenLastCalledWith([
			{ id: 'a', x: 0, y: 0, w: 8, h: 10 },
			{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
		])
	})

	/** A board whose layout and tiles the test sets. It saves nothing by itself. */
	function Held({
		value,
		withC = true,
		onLayout,
		onDragEnd,
	}: {
		value: DashboardLayoutItem[]
		withC?: boolean
		onLayout: (next: DashboardLayoutItem[]) => void
		onDragEnd: DashboardProps['onDragEnd']
	}) {
		return (
			<Dashboard
				aria-label="Sales"
				editing
				layout={{ value, onValueChange: onLayout }}
				onDragEnd={onDragEnd}
			>
				<DashboardTile id="a" title="Revenue" ratio={16 / 9} />

				<DashboardTile id="b" title="Traffic" ratio={16 / 9} />

				{withC && (
					<DashboardTile id="c">
						<div data-testid="content-c" />
					</DashboardTile>
				)}
			</Dashboard>
		)
	}

	it('cancels a drop after an outside move, so the move stays', async () => {
		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		const { rerender } = renderUI(
			<Held value={SALES_LAYOUT} onLayout={onLayout} onDragEnd={onDragEnd} />,
		)

		const grip = await lift('Move Revenue', 'ArrowRight', 12)

		const moved = SALES_LAYOUT.map((item) => (item.id === 'c' ? { ...item, y: 40 } : item))

		rerender(<Held value={moved} onLayout={onLayout} onDragEnd={onDragEnd} />)

		await drop(grip)

		expect(onLayout).not.toHaveBeenCalled()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: moved })

		expect(readArea(screen.getByTestId('content-c'))).toBe('41 / 1 / span 20 / span 8')

		expect(readArea(screen.getByRole('group', { name: 'Revenue' }))).toBe(
			'1 / 1 / span 27 / span 12',
		)
	})

	it('cancels a drop after an outside remove, so the entry stays removed', async () => {
		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		const { rerender } = renderUI(
			<Held value={SALES_LAYOUT} onLayout={onLayout} onDragEnd={onDragEnd} />,
		)

		const grip = await lift('Move Revenue', 'ArrowRight', 12)

		const removed = SALES_LAYOUT.filter((item) => item.id !== 'c')

		rerender(<Held value={removed} withC={false} onLayout={onLayout} onDragEnd={onDragEnd} />)

		await drop(grip)

		expect(onLayout).not.toHaveBeenCalled()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: removed })
	})

	it.each([
		{ change: 'edit mode ends', props: { editing: false } },
		{ change: 'a lock arrives', props: { locked: true } },
	])(
		'ends a drag as canceled when $change, so a later release commits nothing',
		async ({ props }) => {
			const onLayout = vi.fn()

			const onDragEnd = vi.fn()

			const { rerender } = renderUI(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

			await lift('Move Revenue', 'ArrowRight', 12)

			rerender(<Controlled {...props} onLayout={onLayout} onDragEnd={onDragEnd} />)

			expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
				id: 'a',
				canceled: true,
				layout: SALES_LAYOUT,
			})

			expect(readArea(screen.getByRole('group', { name: 'Revenue' }))).toBe(
				'1 / 1 / span 27 / span 12',
			)

			// The grip left with edit mode or took the lock, and the pointer is still down.
			carry?.drop()

			await settleTick()

			expect(onLayout).not.toHaveBeenCalled()

			expect(onDragEnd).toHaveBeenCalledTimes(1)
		},
	)

	it('ends a drag as canceled when the board unmounts, so a later release commits nothing', async () => {
		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		const { unmount } = renderUI(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

		await lift('Move Revenue', 'ArrowRight', 12)

		unmount()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: SALES_LAYOUT,
		})

		carry?.drop()

		await settleTick()

		expect(onLayout).not.toHaveBeenCalled()

		expect(onDragEnd).toHaveBeenCalledTimes(1)
	})

	/** The page-wide rule that holds the grabbing cursor. */
	const cursor = () => document.head.querySelector('style[data-drag-cursor]')

	it('lifts the grabbing cursor when edit mode ends a drag, so one Escape closes the dialog', async () => {
		const onOpenChange = vi.fn()

		const onDragEnd = vi.fn()

		const inDialog = (editing: boolean) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit the board">
					<SalesBoard editing={editing} onDragEnd={onDragEnd} />
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(inDialog(true))

		await lift('Move Revenue', 'ArrowRight', 2)

		expect(cursor()).not.toBeNull()

		rerender(inDialog(false))

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'a', canceled: true }),
		)

		expect(cursor()).toBeNull()

		fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Escape', key: 'Escape' })

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('keeps the dialog open on Escape after the carried tile leaves, and ends the drag once', async () => {
		const onOpenChange = vi.fn()

		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		const inDialog = (withC: boolean) => (
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="Edit the board">
					<Held value={SALES_LAYOUT} withC={withC} onLayout={onLayout} onDragEnd={onDragEnd} />
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(inDialog(true))

		await lift('Move c', 'ArrowRight', 2)

		rerender(inDialog(false))

		fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Escape', key: 'Escape' })

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'c', canceled: true }),
		)

		expect(onLayout).not.toHaveBeenCalled()

		expect(cursor()).toBeNull()
	})

	it('lifts no tile and narrates nothing for a drag that a live resize refuses', async () => {
		const onLayout = vi.fn()

		const onDragStart = vi.fn()

		const { container } = renderUI(
			<Dashboard
				aria-label="Sales"
				editing
				layout={{ value: SALES_LAYOUT, onValueChange: onLayout }}
				onDragStart={onDragStart}
			>
				<DashboardTile id="a" title="Revenue" ratio={16 / 9} />

				<DashboardTile id="c" title="Orders" />
			</Dashboard>,
		)

		const [east] = screen.getAllByRole('separator', { name: 'Resize Orders' })

		if (east === undefined) throw new Error('Orders has no east splitter.')

		fireEvent.pointerDown(east, { ...PRIMARY, pointerId: 1, clientX: 400, clientY: 0 })

		fireEvent.pointerMove(east, { pointerId: 1, clientX: 500, clientY: 0 })

		const grip = await lift('Move Revenue', 'ArrowRight', 2)

		expect(onDragStart).not.toHaveBeenCalled()

		expect(container.querySelector('[data-dragging]')).toBeNull()

		expect(grip).not.toHaveAttribute('aria-pressed')

		expect(dragNarration()).toBe('')

		// The release ends the resize, so the next Escape reaches the dnd-kit drag.
		fireEvent.pointerUp(east, { pointerId: 1 })

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(dragNarration()).toBe('')
	})

	it('ends the dnd-kit drag with the board when edit mode ends, so the page keys work again', async () => {
		const onLayout = vi.fn()

		const onDragEnd = vi.fn()

		const { container, rerender } = renderUI(
			<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />,
		)

		await lift('Move Revenue', 'ArrowRight', 2)

		rerender(<Controlled editing={false} onLayout={onLayout} onDragEnd={onDragEnd} />)

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: SALES_LAYOUT,
		})

		expect(container.querySelector('[data-dragging]')).toBeNull()

		const passed = fireEvent.keyDown(screen.getByRole('button', { name: 'Inside a' }), {
			code: 'Space',
			key: ' ',
		})

		expect(passed).toBe(true)

		expect(onDragEnd).toHaveBeenCalledTimes(1)

		expect(dragNarration()).toBe(
			'Canceled. Revenue returned to column 1 of 24, row 1, 12 columns wide.',
		)
	})

	// See `pointer gestures` above.
	describe('an edit exit during a drag', () => {
		onFakeClock()

		afterEach(pointerSensorDetached)

		it('drops a keyboard lift when edit mode ends, so a later arrow moves nothing', async () => {
			const onLayout = vi.fn()

			const onDragEnd = vi.fn()

			const { rerender } = renderUI(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

			const grip = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => grip.focus())

			fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

			rerender(<Controlled editing={false} onLayout={onLayout} onDragEnd={onDragEnd} />)

			rerender(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

			const again = screen.getByRole('button', { name: 'Move Revenue' })

			act(() => again.focus())

			fireEvent.keyDown(again, { code: 'ArrowRight', key: 'ArrowRight' })

			expect(onLayout).not.toHaveBeenCalled()

			// The edit exit ended the lift once, and no step moved the tile.
			expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ id: 'a', canceled: true }),
			)
		})

		it('ends a pointer drag with the board when edit mode ends, so the next drag starts', async () => {
			const onLayout = vi.fn()

			const onDragEnd = vi.fn()

			const { rerender } = renderUI(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

			/** Presses the grip of Revenue, and moves past the 3 px that lift it. */
			const press = () => {
				fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Revenue' }), {
					...PRIMARY,
					clientX: 0,
					clientY: 0,
				})

				fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })
			}

			press()

			rerender(<Controlled editing={false} onLayout={onLayout} onDragEnd={onDragEnd} />)

			expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
				id: 'a',
				canceled: true,
				layout: SALES_LAYOUT,
			})

			await pointerSensorDetached()

			rerender(<Controlled onLayout={onLayout} onDragEnd={onDragEnd} />)

			press()

			expect(screen.getByRole('group', { name: 'Revenue' })).toHaveAttribute('data-dragging')

			fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })

			expect(onDragEnd).toHaveBeenCalledTimes(2)
		})
	})

	it('narrates a drop that changes nothing, and ends it once as canceled', async () => {
		const { onLayout, onDragStart, onDragEnd } = renderGrid()

		// One column to the right, Revenue covers Traffic, and the nearest free origin is its start.
		const grip = await lift('Move Revenue', 'ArrowRight', 1)

		expect(dragNarration()).toBe('Revenue cannot go here. A drop now changes nothing.')

		await drop(grip)

		expect(dragNarration()).toBe('Dropped Revenue. The board did not change.')

		expect(onLayout).not.toHaveBeenCalled()

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: GRID })

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: GRID })
	})

	it('narrates a return to the start cell as the start, not as a place it cannot go', async () => {
		renderUI(<Grid />)

		// Eight columns to the right, Orders fills its row.
		const grip = await lift('Move Orders', 'ArrowRight', 8)

		expect(dragNarration()).toBe('Orders moves to column 1 of 24, row 11, 24 columns wide.')

		for (let index = 0; index < 8; index++) step('ArrowLeft')

		expect(dragNarration()).toBe(
			'Orders is over its start place, column 1 of 24, row 11, 8 columns wide. A drop now changes nothing.',
		)

		await drop(grip)
	})

	it('narrates the place when a drag in the re-pack lifts a tile', async () => {
		// A minimum width wider than the canvas puts the board in the re-pack.
		renderUI(
			<Dashboard aria-label="Sales" editing layout={{ defaultValue: GRID }}>
				<DashboardTile id="a" title="Revenue" minWidth={2000} />
				<DashboardTile id="b" title="Traffic" />
				<DashboardTile id="c" title="Orders" />
			</Dashboard>,
		)

		const grip = await lift('Move Revenue')

		expect(dragNarration()).toBe('Picked up Revenue, position 1 of 3.')

		await drop(grip)
	})

	it('narrates Escape after a preview, and ends the drag once as canceled', async () => {
		const { onLayout, onDragStart, onDragEnd } = renderGrid()

		// Eight columns to the right, Revenue covers Traffic in its own row, so the two change places.
		const grip = await lift('Move Revenue', 'ArrowRight', 8)

		expect(dragNarration()).toBe('Revenue moves to column 9 of 24, row 1, 8 columns wide.')

		fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' })

		expect(dragNarration()).toBe(
			'Canceled. Revenue returned to column 1 of 24, row 1, 8 columns wide.',
		)

		expect(readArea(grip)).toBe('1 / 1 / span 10 / span 8')

		expect(onLayout).not.toHaveBeenCalled()

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: GRID })

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a', canceled: true, layout: GRID })
	})

	it('narrates a move into another row, and ends the drop once', async () => {
		const { onLayout, onDragStart, onDragEnd } = renderGrid()

		// Ten rows down, Revenue takes the place of Orders, and Orders moves aside. Traffic takes the width
		// that Revenue leaves, and the saved gap stays.
		const grip = await lift('Move Revenue', 'ArrowDown', 10)

		expect(dragNarration()).toBe('Revenue moves to column 1 of 24, row 11, 8 columns wide.')

		await drop(grip)

		expect(dragNarration()).toBe(
			'Dropped Revenue at column 1 of 24, row 11, 8 columns wide. 2 other tiles changed.',
		)

		expect(onLayout).toHaveBeenCalledTimes(1)

		const next = onLayout.mock.lastCall?.[0] as DashboardLayoutItem[]

		expect(next).toContainEqual({ id: 'a', x: 0, y: 10, w: 8, h: 10 })

		expect(next).toContainEqual({ id: 'c', x: 8, y: 10, w: 8, h: 10 })

		expect(next).toContainEqual({ id: 'b', x: 0, y: 0, w: 16, h: 10 })

		expect(readArea(grip)).toBe('11 / 1 / span 10 / span 8')

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: GRID })

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'a', canceled: false }),
		)
	})
})

describe('Dashboard tile native props', () => {
	it('puts the native props and the ref of the consumer on the tile', () => {
		const ref = createRef<HTMLDivElement>()

		const { container } = renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: [{ id: 'a', x: 0, y: 0, w: 12 }] }}>
				<DashboardTile
					id="a"
					title="Revenue"
					ref={ref}
					data-testid="revenue"
					aria-describedby="note"
					style={{ gridArea: '9 / 9', outline: '1px solid red' }}
				/>
			</Dashboard>,
		)

		const tile = bySlot(container, 'dashboard-tile')

		expect(ref.current).toBe(tile)

		expect(tile).toHaveAttribute('data-testid', 'revenue')

		expect(tile).toHaveAttribute('aria-describedby', 'note')

		// The consumer style stays, and the paint of the cell goes over it.
		expect(tile?.style.outline).toBe('1px solid red')

		expect(tile?.style.gridArea).toBe('1 / 1 / span 18 / span 12')
	})
})

describe('Dashboard tile ids', () => {
	/** The development error for a repeated id `a`. */
	const repeated = expect.stringContaining('Dashboard: two tiles share the id "a"')

	/** A tile that the board does not key by its id, so a change of the id keeps the instance. */
	function Tile({ id }: { id: string }) {
		return <DashboardTile id={id} title={id} />
	}

	/** Two wrapped tiles, with the ids and the keys that a test gives. */
	function Pair({ ids, keys = ['1', '2'] }: { ids: [string, string]; keys?: [string, string] }) {
		return (
			<Dashboard aria-label="Sales">
				<Tile key={keys[0]} id={ids[0]} />

				<Tile key={keys[1]} id={ids[1]} />
			</Dashboard>
		)
	}

	it('logs an error in development that names the id of two mounted tiles', () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(<Pair ids={['a', 'a']} />)

		expect(error).toHaveBeenCalledWith(repeated)
	})

	it('stays silent under StrictMode, which runs each effect a second time', () => {
		const error = vi.spyOn(console, 'error')

		renderUI(
			<StrictMode>
				<SalesBoard />
			</StrictMode>,
		)

		expect(error).not.toHaveBeenCalled()
	})

	it('stays silent when two tiles swap their ids, or a tile replaces another, in one commit', () => {
		expectHiddenTiles()

		const { rerender } = renderUI(<Pair ids={['a', 'b']} />)

		// The cleanup of each old registration runs before each new one.
		rerender(<Pair ids={['b', 'a']} />)

		rerender(<Pair ids={['b', 'a']} keys={['3', '2']} />)

		// A tile with no entry paints only while it is registered, so both tiles stay registered.
		expect(screen.getByRole('group', { name: 'a' })).toBeInTheDocument()

		expect(screen.getByRole('group', { name: 'b' })).toBeInTheDocument()
	})
})

describe('Dashboard registration', () => {
	it('registers each tile once on mount', () => {
		let register: MockInstance<DashboardStore['register']> | undefined

		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<StoreProbe
					onStore={(store) => {
						register = vi.spyOn(store, 'register')
					}}
				/>

				<DashboardTile id="a" title="Revenue" />

				<DashboardTile id="b" title="Traffic" />
			</Dashboard>,
		)

		expect(register?.mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
	})

	it('writes a commit into the store once, and ends the settle phase with that write', () => {
		let setState: MockInstance<DashboardStore['setState']> | undefined

		renderUI(
			<ControlledDashboard
				aria-label="Sales"
				editing
				initial={[{ id: 'a', x: 0, y: 0, w: 8, h: 10 }]}
			>
				<StoreProbe
					onStore={(store) => {
						setState = vi.spyOn(store, 'setState')
					}}
				/>

				<DashboardTile id="a" title="Revenue" minWidth={0} />
			</ControlledDashboard>,
		)

		setState?.mockClear()

		pressSplitter('Revenue', 0, 'ArrowRight')

		const writes = setState?.mock.calls.filter(([patch]) => 'layout' in patch) ?? []

		expect(writes).toHaveLength(1)

		expect(writes[0]?.[0]).toMatchObject({ gesture: null })
	})

	it('wakes no reader of the store while the board unmounts', () => {
		let board: DashboardStore | undefined

		const { unmount } = renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: SALES_LAYOUT }}>
				<StoreProbe
					onStore={(store) => {
						board = store
					}}
				/>

				<DashboardTile id="a" title="Revenue" />

				<DashboardTile id="b" title="Traffic" />

				<DashboardTile id="c" title="Orders" />
			</Dashboard>,
		)

		const listener = vi.fn()

		if (!board) throw new Error('StoreProbe gave no store')

		board.subscribe(listener)

		unmount()

		expect(listener).not.toHaveBeenCalled()
	})
})

describe('Dashboard scope', () => {
	type Sale = { region: string; amount: number }

	const sales: Sale[] = [
		{ region: 'North', amount: 10 },
		{ region: 'South', amount: 20 },
		{ region: 'West', amount: 30 },
	]

	function Regions() {
		const scope = useDashboardScope()

		const rows = useDashboardRows(sales)

		return (
			<div>
				{rows.map((row) => (
					<button key={row.region} type="button" onClick={() => scope.select('region', row.region)}>
						{row.region}
					</button>
				))}

				<output data-testid="selected">{scope.selected('region').join(' ')}</output>

				<button type="button" onClick={() => scope.clear('region')}>
					Release region
				</button>
			</div>
		)
	}

	function Total({ testId }: { testId: string }) {
		const rows = useDashboardRows(sales)

		return <output data-testid={testId}>{rows.reduce((sum, row) => sum + row.amount, 0)}</output>
	}

	/** A board of a `regions` tile that selects and a `total` tile that reads. */
	function ScopeBoard({
		selection,
		expandable,
	}: {
		selection?: DashboardProps['selection']
		expandable?: boolean
	}) {
		return (
			<Dashboard aria-label="Sales" selection={selection}>
				<DashboardTile id="regions" title="Regions" expandable={expandable}>
					<Regions />
				</DashboardTile>

				<DashboardTile id="total" title="Total">
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>
		)
	}

	it('cross-filters the other tiles, and leaves the source tile whole', () => {
		const onValueChange = vi.fn()

		renderUI(<ScopeBoard selection={{ onValueChange }} />)

		expect(screen.getByTestId('total')).toHaveTextContent('60')

		fireEvent.click(screen.getByRole('button', { name: 'South' }))

		expect(screen.getByTestId('total')).toHaveTextContent('20')

		// The source keeps each region, so the user can change the selection.
		expect(screen.getAllByRole('button', { name: /North|South|West/ })).toHaveLength(3)

		expect(screen.getByTestId('selected')).toHaveTextContent('South')

		expect(onValueChange).toHaveBeenLastCalledWith([
			{ source: 'regions', field: 'region', values: ['South'] },
		])

		fireEvent.click(screen.getByRole('button', { name: 'South' }))

		expect(screen.getByTestId('total')).toHaveTextContent('60')

		expect(screen.getByTestId('selected')).toBeEmptyDOMElement()

		fireEvent.click(screen.getByRole('button', { name: 'West' }))

		expect(screen.getByTestId('selected')).toHaveTextContent('West')

		fireEvent.click(screen.getByRole('button', { name: 'Release region' }))

		expect(screen.getByTestId('selected')).toBeEmptyDOMElement()

		expect(screen.getByTestId('total')).toHaveTextContent('60')

		expect(onValueChange).toHaveBeenLastCalledWith([])
	})

	it('keeps the rows of the source tile when it selects, so a chart that takes them sees no change', () => {
		const onRows = vi.fn()

		function Source() {
			const scope = useDashboardScope()

			const rows = useDashboardRows(sales)

			useEffect(() => {
				onRows(rows)
			}, [rows])

			return (
				<button type="button" onClick={() => scope.select('region', 'West')}>
					Select West
				</button>
			)
		}

		renderUI(
			<Dashboard aria-label="Sales">
				<DashboardTile id="regions" title="Regions">
					<Source />
				</DashboardTile>

				<DashboardTile id="total" title="Total">
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>,
		)

		onRows.mockClear()

		fireEvent.click(screen.getByRole('button', { name: 'Select West' }))

		expect(screen.getByTestId('total')).toHaveTextContent('30')

		// The query of the source leaves out its own selection, so its rows keep their identity.
		expect(onRows).not.toHaveBeenCalled()
	})

	it('picks the selections of the other tiles once while the selection list keeps its identity', () => {
		const selections: DashboardSelection[] = [
			{ source: 'regions', field: 'region', values: ['West'] },
		]

		// Each reader picks the selections of the other tiles with a filter of this list.
		const filter = vi.spyOn(selections, 'filter')

		let board: DashboardStore | undefined

		renderUI(
			<Dashboard aria-label="Sales" selection={{ value: selections }}>
				<StoreProbe
					onStore={(store) => {
						board = store
					}}
				/>

				<DashboardTile id="regions" title="Regions" />

				<DashboardTile id="total" title="Total">
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>,
		)

		expect(screen.getByTestId('total')).toHaveTextContent('30')

		if (!board) throw new Error('StoreProbe gave no store')

		const store = board

		filter.mockClear()

		// Each drag or resize frame notifies the readers, and the selections keep their identity.
		act(() => {
			for (const width of [900, 1000, 1100]) store.setState({ width })
		})

		expect(filter).not.toHaveBeenCalled()
	})

	it('records a selection in the expand dialog as the tile, and filters the board', () => {
		const onValueChange = vi.fn()

		renderUI(<ScopeBoard selection={{ onValueChange }} expandable />)

		fireEvent.click(screen.getByRole('button', { name: 'Expand Regions' }))

		const dialog = within(screen.getByRole('dialog', { name: 'Regions' }))

		fireEvent.click(dialog.getByRole('button', { name: 'West' }))

		expect(onValueChange).toHaveBeenLastCalledWith([
			{ source: 'regions', field: 'region', values: ['West'] },
		])

		expect(screen.getByTestId('total')).toHaveTextContent('30')

		// The dialog reads the scope of its tile, so it keeps each region too.
		expect(dialog.getAllByRole('button', { name: /North|South|West/ })).toHaveLength(3)

		expect(dialog.getByTestId('selected')).toHaveTextContent('West')
	})

	it('replaces the filter from a tile, and filters each tile with it', () => {
		const onValueChange = vi.fn()

		const filter: QueryGroup = {
			id: 'f',
			type: 'group',
			children: [{ id: 'r', type: 'rule', field: 'amount', operator: 'gte', value: 20 }],
		}

		function Narrow() {
			const scope = useDashboardScope()

			return (
				<button type="button" onClick={() => scope.setFilter(filter)}>
					{scope.active ? 'Narrowed' : 'Narrow'}
				</button>
			)
		}

		renderUI(
			<Dashboard aria-label="Sales" filter={{ onValueChange }}>
				<DashboardTile id="narrow" title="Narrow">
					<Narrow />
				</DashboardTile>

				<DashboardTile id="total" title="Total">
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Narrow' }))

		expect(onValueChange).toHaveBeenLastCalledWith(filter)

		expect(screen.getByTestId('total')).toHaveTextContent('50')

		// Unlike a selection, the filter applies to the tile that set it.
		expect(screen.getByRole('button', { name: 'Narrowed' })).toBeInTheDocument()
	})

	it('clears a filter that a tile set when the app binds an absent filter as null', () => {
		const filter: QueryGroup = {
			id: 'f',
			type: 'group',
			children: [{ id: 'r', type: 'rule', field: 'amount', operator: 'gte', value: 20 }],
		}

		function Narrow() {
			const scope = useDashboardScope()

			return (
				<button type="button" onClick={() => scope.setFilter(filter)}>
					Narrow
				</button>
			)
		}

		// The filter of a spec is optional, so the app holds it as a value or undefined.
		function App() {
			const [saved, setSaved] = useState<QueryGroup | undefined>(undefined)

			return (
				<>
					<button type="button" onClick={() => setSaved(undefined)}>
						Reset
					</button>

					<Dashboard aria-label="Sales" filter={{ value: saved ?? null, onValueChange: setSaved }}>
						<DashboardTile id="narrow" title="Narrow">
							<Narrow />
						</DashboardTile>

						<DashboardTile id="total" title="Total">
							<Total testId="total" />
						</DashboardTile>
					</Dashboard>
				</>
			)
		}

		renderUI(<App />)

		fireEvent.click(screen.getByRole('button', { name: 'Narrow' }))

		expect(screen.getByTestId('total')).toHaveTextContent('50')

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(screen.getByTestId('total')).toHaveTextContent('60')
	})

	it('offers a clear control on the tile that holds a selection', () => {
		renderUI(<ScopeBoard />)

		expect(screen.queryByRole('button', { name: /Clear the selection/ })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'West' }))

		expect(screen.getByTestId('total')).toHaveTextContent('30')

		// `Button` sets no `type`, so without one Clear would submit an enclosing form.
		expect(screen.getByRole('button', { name: 'Clear the selection in Regions' })).toHaveAttribute(
			'type',
			'button',
		)

		fireEvent.click(screen.getByRole('button', { name: 'Clear the selection in Regions' }))

		expect(screen.getByTestId('total')).toHaveTextContent('60')

		expect(screen.queryByRole('button', { name: /Clear the selection/ })).not.toBeInTheDocument()
	})

	it('offers the clear control for a selection that the app holds, and sends no cross-filter change', () => {
		const onValueChange = vi.fn()

		// The app holds a mark for the tile, such as an active chat citation.
		function App() {
			const [marked, setMarked] = useState(true)

			const clear = useCallback(() => setMarked(false), [])

			return (
				<Dashboard aria-label="Sales" selection={{ value: [], onValueChange }}>
					<DashboardTile id="days" title="Days" onClear={marked ? clear : undefined}>
						<Total testId="total" />
					</DashboardTile>
				</Dashboard>
			)
		}

		renderUI(<App />)

		fireEvent.click(screen.getByRole('button', { name: 'Clear the selection in Days' }))

		expect(screen.queryByRole('button', { name: /Clear the selection/ })).not.toBeInTheDocument()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('gives the focus to the board when Clear unmounts with it', async () => {
		function App() {
			const [marked, setMarked] = useState(true)

			const clear = useCallback(() => setMarked(false), [])

			return (
				<Dashboard aria-label="Sales">
					<DashboardTile id="days" title="Days" onClear={marked ? clear : undefined}>
						<Total testId="total" />
					</DashboardTile>
				</Dashboard>
			)
		}

		const { container } = renderUI(<App />)

		const clear = screen.getByRole('button', { name: 'Clear the selection in Days' })

		act(() => clear.focus())

		fireEvent.click(clear)

		await act(async () => {})

		expect(container.querySelector('[data-slot="dashboard"]')).toHaveFocus()
	})

	it('calls onClear and clears the cross-filter selection of a tile that holds both', () => {
		const onClear = vi.fn()

		const onValueChange = vi.fn()

		const board: DashboardSelection = { source: '', field: 'region', values: ['East'] }

		const own: DashboardSelection = { source: 'days', field: 'day', values: ['Tue'] }

		renderUI(
			<Dashboard aria-label="Sales" selection={{ value: [board, own], onValueChange }}>
				<DashboardTile id="days" title="Days" onClear={onClear}>
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Clear the selection in Days' }))

		expect(onClear).toHaveBeenCalledTimes(1)

		expect(onValueChange).toHaveBeenCalledTimes(1)

		expect(onValueChange).toHaveBeenCalledWith([board])
	})

	it('stops applying the selection of a tile that leaves the board, and applies it again on return', () => {
		function Board({ regions }: { regions: boolean }) {
			return (
				<Dashboard aria-label="Sales">
					{regions && (
						<DashboardTile id="regions" title="Regions">
							<Regions />
						</DashboardTile>
					)}

					<DashboardTile id="total" title="Total">
						<Total testId="total" />
					</DashboardTile>
				</Dashboard>
			)
		}

		const { rerender } = renderUI(<Board regions />)

		fireEvent.click(screen.getByRole('button', { name: 'West' }))

		expect(screen.getByTestId('total')).toHaveTextContent('30')

		// No Clear control is left for the selection, so it must stop applying.
		rerender(<Board regions={false} />)

		expect(screen.getByTestId('total')).toHaveTextContent('60')

		// The selection value keeps it, so a tile that returns gets it back.
		rerender(<Board regions />)

		expect(screen.getByTestId('total')).toHaveTextContent('30')
	})

	it('applies no selection of a tile to a board reader once the last tile leaves', () => {
		function Summary() {
			return <p>{useDashboardScope().active ? 'Filtered' : 'Whole'}</p>
		}

		function Board({ tiles }: { tiles: string[] }) {
			return (
				<Dashboard
					aria-label="Sales"
					selection={{ defaultValue: [{ source: 'regions', field: 'region', values: ['West'] }] }}
				>
					<Summary />

					{tiles.map((id) => (
						<DashboardTile key={id} id={id} title={id} />
					))}
				</Dashboard>
			)
		}

		const { rerender } = renderUI(<Board tiles={['regions', 'total']} />)

		expect(screen.getByText('Filtered')).toBeInTheDocument()

		rerender(<Board tiles={['total']} />)

		expect(screen.getByText('Whole')).toBeInTheDocument()

		// An empty board is no reason to apply the selection of a tile that left.
		rerender(<Board tiles={[]} />)

		expect(screen.getByText('Whole')).toBeInTheDocument()
	})

	it('applies the filter that the app owns to each tile', () => {
		renderUI(
			<Dashboard
				aria-label="Sales"
				filter={{
					value: {
						id: 'f',
						type: 'group',
						children: [{ id: 'r', type: 'rule', field: 'amount', operator: 'gte', value: 20 }],
					},
				}}
			>
				<DashboardTile id="total" title="Total">
					<Total testId="total" />
				</DashboardTile>
			</Dashboard>,
		)

		expect(screen.getByTestId('total')).toHaveTextContent('50')
	})
})
