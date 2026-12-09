import { fireEvent, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Mock } from 'vitest'
import { afterEach, beforeEach, expect, onTestFinished, vi } from 'vitest'
import type {
	DashboardLayoutBinding,
	DashboardLayoutItem,
	DashboardProps,
} from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { useDashboardStoreContext } from '../../modules/dashboard/context'
import type { DashboardStore } from '../../modules/dashboard/engine/dashboard-store'
import { pointerSensorDetached } from './dnd-kit'
import { present } from './present'

/**
 * Harnesses for the component suites of the dashboard.
 *
 * Not re-exported from `helpers/index.ts`. Only the dashboard suites use this
 * module, and most test files load that barrel.
 */

/**
 * The layout of {@link SalesBoard}: tiles `a` and `b` side by side in the first
 * row, and tile `c` under them, narrower and with a fixed height.
 */
export const SALES_LAYOUT: DashboardLayoutItem[] = [
	{ id: 'a', x: 0, y: 0, w: 12 },
	{ id: 'b', x: 12, y: 0, w: 12 },
	{ id: 'c', x: 0, y: 27, w: 8, h: 20 },
]

/** The props of {@link SalesBoard}. */
export type SalesBoardProps = {
	editing?: boolean
	/** The layout binding. The default is an uncontrolled {@link SALES_LAYOUT}. */
	layout?: DashboardProps['layout']
	onDragEnd?: DashboardProps['onDragEnd']
	/** More tiles after the three tiles of the board. */
	children?: ReactNode
}

/**
 * A board with the name "Sales" and three tiles: "Revenue" (`a`), which holds
 * the button "Inside a", "Traffic" (`b`), and `c`, which has no title. Tiles `b`
 * and `c` hold an empty element with the test id `content-b` or `content-c`.
 */
export function SalesBoard({
	editing = false,
	layout = { defaultValue: SALES_LAYOUT },
	onDragEnd,
	children,
}: SalesBoardProps) {
	return (
		<Dashboard aria-label="Sales" editing={editing} layout={layout} onDragEnd={onDragEnd}>
			<DashboardTile id="a" title="Revenue" ratio={16 / 9}>
				<button type="button">Inside a</button>
			</DashboardTile>

			<DashboardTile id="b" title="Traffic" ratio={16 / 9}>
				<div data-testid="content-b" />
			</DashboardTile>

			<DashboardTile id="c">
				<div data-testid="content-c" />
			</DashboardTile>

			{children}
		</Dashboard>
	)
}

/**
 * Gives the canvas of each board a width, in each case of the calling suite.
 *
 * @remarks
 * jsdom lays nothing out, so each element reports a `clientWidth` of 0. The
 * board divides the width of its canvas into the column pitch, and a gesture
 * starts only with a pitch. The stub answers for the canvas alone, and gives
 * each other element 0, as jsdom does.
 *
 * Call it once at the top level of a suite. It registers its own `beforeEach`.
 * The setups restore the spy after each case.
 *
 * @param width - The width of the canvas, in px. The default gives a pitch of
 * 50 px at 24 columns.
 */
export function stubCanvasWidth(width = 1200): void {
	beforeEach(() => {
		vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
			return this.getAttribute('data-slot') === 'dashboard-canvas' ? width : 0
		})
	})
}

/**
 * Lets the pointer sensor of dnd-kit remove its document listeners after each
 * case, before the cleanup.
 *
 * @remarks
 * The sensor removes its document listeners 50 ms after a drop or a cancel.
 * Until then, its click guard on the document stops the next click, also in
 * the next case.
 *
 * Call it once at the top level of each suite that drags a tile with the
 * pointer.
 */
export function settlePointerDrags(): void {
	afterEach(pointerSensorDetached)
}

/** The press of the main mouse button, which the pointer sensor needs. */
const PRIMARY = { isPrimary: true, button: 0 }

/** A pointer drag of a tile that {@link carryTile} started. */
export type TileCarry = {
	/** Moves the pointer by the travel of `steps` presses of the arrow `key`: a column across, or a row down. */
	move: (key: string, steps?: number) => void
	/** Releases the pointer where it is. */
	drop: () => void
}

/**
 * Presses `grip` with the main button, and moves the pointer past the 3 px that
 * start a drag. The travel of one arrow is one column of `pitch` px across, or
 * one row (a quarter column) down.
 *
 * @param pitch - The column pitch, in px. The default matches {@link stubCanvasWidth}.
 */
export function carryTile(grip: HTMLElement, pitch = 50): TileCarry {
	let at = { x: 0, y: 0 }

	const travel: Record<string, { x: number; y: number }> = {
		ArrowRight: { x: pitch, y: 0 },
		ArrowLeft: { x: -pitch, y: 0 },
		ArrowDown: { x: 0, y: pitch / 4 },
		ArrowUp: { x: 0, y: -pitch / 4 },
	}

	const moveTo = (next: { x: number; y: number }) => {
		at = next

		fireEvent.pointerMove(document, { ...PRIMARY, clientX: at.x, clientY: at.y })
	}

	fireEvent.pointerDown(grip, { ...PRIMARY, clientX: 0, clientY: 0 })

	// Four px start the drag, and a quarter of a row rounds to no step.
	moveTo({ x: 0, y: 4 })

	moveTo({ x: 0, y: 0 })

	return {
		move: (key, steps = 1) => {
			const step = travel[key]

			if (step === undefined) throw new Error(`No travel for ${key}.`)

			for (let index = 0; index < steps; index++) moveTo({ x: at.x + step.x, y: at.y + step.y })
		},
		drop: () => {
			fireEvent.pointerUp(document, { ...PRIMARY, clientX: at.x, clientY: at.y })
		},
	}
}

/**
 * A layout binding that saves each commit, as an app that holds its layout in
 * state does.
 *
 * @remarks
 * Use it in a board of the suite's own, so that each commit renders the board
 * again. Where the case gives the tiles, {@link ControlledDashboard} is shorter.
 *
 * @param initial - The first layout.
 * @param onLayout - Receives each committed layout before the save.
 * @returns The binding for the `layout` prop of the board.
 */
export function useControlledLayout(
	initial: DashboardLayoutItem[],
	onLayout?: (next: DashboardLayoutItem[]) => void,
): DashboardLayoutBinding {
	const [value, setValue] = useState(initial)

	return {
		value,
		onValueChange: (next) => {
			onLayout?.(next)

			setValue(next)
		},
	}
}

/** Omits `K` from each member of the union `T`, so that each accessible name stays. */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** The props of {@link ControlledDashboard}. */
export type ControlledDashboardProps = OmitEach<DashboardProps, 'layout'> & {
	/** The first layout. */
	initial: DashboardLayoutItem[]
	/** Receives each committed layout before the save. */
	onLayout?: (next: DashboardLayoutItem[]) => void
}

/**
 * A board that saves each commit through {@link useControlledLayout}. Each
 * other prop goes to the board.
 */
export function ControlledDashboard({ initial, onLayout, ...props }: ControlledDashboardProps) {
	return <Dashboard {...props} layout={useControlledLayout(initial, onLayout)} />
}

/**
 * The entry of `id` in the last layout that the board committed.
 *
 * @param onLayout - The spy that receives each committed layout.
 * @param id - The id of the tile.
 * @returns The entry, or `undefined` when no commit holds one.
 */
export function lastEntry(onLayout: Mock, id: string): DashboardLayoutItem | undefined {
	const layout = onLayout.mock.lastCall?.[0] as DashboardLayoutItem[] | undefined

	return layout?.find((item) => item.id === id)
}

/**
 * Presses one key on a splitter of the tile `name`.
 *
 * @param name - The name of the tile, as its splitters read it.
 * @param edge - The splitter. `0` is the east edge, which a right-to-left board
 * draws on the left, and `1` is the south edge.
 * @param key - The key to press.
 */
export function pressSplitter(name: string, edge: 0 | 1, key: string): void {
	const splitter = screen.getAllByRole('separator', { name: `Resize ${name}` })[edge]

	fireEvent.keyDown(present(splitter, `splitter ${edge} of ${name}`), { key })
}

/**
 * Gives the store of the board to `onStore` once, in a layout effect.
 *
 * @remarks
 * Put the probe first among the children of the board. Its effect then runs
 * before the effects of the tiles, so a spy on the store sees each registration.
 */
export function StoreProbe({ onStore }: { onStore: (store: DashboardStore) => void }) {
	const store = useDashboardStoreContext()

	const first = useRef(onStore)

	useLayoutEffect(() => {
		first.current(store)
	}, [store])

	return null
}

/** A widget with its own state, as a grid holds its sort. Each click counts up. */
export function Counter() {
	const [count, setCount] = useState(0)

	return (
		<button type="button" onClick={() => setCount((value) => value + 1)}>
			{`Count ${count}`}
		</button>
	)
}

/**
 * Expects the development error of each tile that a component renders, which
 * the board cannot paint before hydration, and no other error. Call it in a
 * test whose board puts a tile in a component on purpose.
 */
export function expectHiddenTiles(): void {
	const error = vi.spyOn(console, 'error').mockImplementation(() => {})

	onTestFinished(() => {
		expect(error).toHaveBeenCalled()

		for (const [message] of error.mock.calls) {
			expect(message).toMatch(/^Dashboard: a component renders the tile /)
		}
	})
}
