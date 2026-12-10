import { hydrateRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardLayoutItem } from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import type { Mount } from '../../primitives/mount'
import { act, attach, frames, getSlot, unmountAtCleanup } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

// The tiles of the docs playground: three stats on one row, two charts under them. The board
// also holds a notes tile with no entry, which takes a new row under them.
const layout: DashboardLayoutItem[] = [
	{ id: 'revenue', x: 0, y: 0, w: 8, h: 20 },
	{ id: 'units', x: 8, y: 0, w: 8, h: 20 },
	{ id: 'sold', x: 16, y: 0, w: 8, h: 20 },
	{ id: 'regions', x: 0, y: 20, w: 12 },
	{ id: 'mix', x: 12, y: 20, w: 12 },
]

// A stat sets the height of its content. With `fitContent`, the tile takes that height.
const stat = (text: string) => <div style={{ height: 120 }}>{text}</div>

function board(fit: boolean) {
	return (
		<Dashboard aria-label="Sales" layout={{ defaultValue: layout }}>
			<DashboardTile id="revenue" title="Revenue" minWidth={200} fitContent={fit}>
				{fit ? stat('Revenue') : 'Revenue'}
			</DashboardTile>
			<DashboardTile id="units" title="Units" minWidth={200} fitContent={fit}>
				{fit ? stat('Units') : 'Units'}
			</DashboardTile>
			<DashboardTile id="sold" title="Sold" minWidth={160} fitContent={fit}>
				{fit ? stat('Sold') : 'Sold'}
			</DashboardTile>
			<DashboardTile id="regions" title="Regions" ratio={16 / 9}>
				Regions
			</DashboardTile>
			<DashboardTile id="mix" title="Mix" ratio={16 / 9}>
				Mix
			</DashboardTile>
			<DashboardTile id="notes" title="Notes" minWidth={200} defaultSize={{ w: 16, h: 12 }}>
				Notes
			</DashboardTile>
		</Dashboard>
	)
}

/** Parses the server markup of the board in a box `width` px wide, with no script run. */
function parseServerMarkup(width: number, fit: boolean): HTMLElement {
	const container = attach(serverMarkup(board(fit)))

	container.style.width = `${width}px`

	return container
}

/** The box of each tile, by its id, relative to the canvas. */
function tileBoxes(container: HTMLElement): Record<string, [number, number, number, number]> {
	const canvas = getSlot(container, 'dashboard-canvas').getBoundingClientRect()

	const boxes: Record<string, [number, number, number, number]> = {}

	for (const tile of container.querySelectorAll<HTMLElement>('[data-slot="dashboard-tile"]')) {
		const box = tile.getBoundingClientRect()

		boxes[tile.dataset.tileId ?? ''] = [
			box.left - canvas.left,
			box.top - canvas.top,
			box.width,
			box.height,
		]
	}

	return boxes
}

/**
 * The server knows no width, so the inline grid area of each tile is its saved
 * cell. The style sheet of the board puts each tile at the cell of the re-pack
 * with a container query. The first paint therefore draws the final layout: a
 * stack in a phone-wide box, shared shelves between, and the saved layout when
 * each tile fits. The hydrated board keeps that layout when its measurement lands.
 * A tile with `fitContent` takes the height of its content in the re-pack, on
 * the server and after hydration alike. A tile with no entry paints at its new
 * row from the first paint too.
 */
describe('dashboard first paint (real browser)', () => {
	it.each([
		{ width: 340, stack: true, fit: false },
		{ width: 480, stack: false, fit: false },
		{ width: 600, stack: false, fit: false },
		// This box is less than one gutter under the width at which the saved layout fits.
		{ width: 630, stack: false, fit: false },
		{ width: 960, stack: false, fit: false },
		{ width: 340, stack: true, fit: true },
		{ width: 480, stack: false, fit: true },
		{ width: 600, stack: false, fit: true },
		{ width: 630, stack: false, fit: true },
		{ width: 960, stack: false, fit: true },
	])(
		'paints the tiles of a $width px box before and after hydration (fitContent: $fit)',
		async ({ width, stack, fit }) => {
			const container = parseServerMarkup(width, fit)

			const before = tileBoxes(container)

			const canvasWidth = getSlot(container, 'dashboard-canvas').getBoundingClientRect().width

			if (stack) {
				for (const [, , w] of Object.values(before)) expect(w).toBeNear(canvasWidth, 1)
			}

			const error = vi.spyOn(console, 'error')

			act(() => {
				unmountAtCleanup(hydrateRoot(container, board(fit)))
			})

			// The measurement lands after hydration. Let the observer report.
			await frames()

			expect(error).not.toHaveBeenCalled()

			const after = tileBoxes(container)

			expect(Object.keys(after)).toEqual(Object.keys(before))

			for (const [id, box] of Object.entries(after)) {
				box.forEach((value, index) => {
					expect(value, `${id} [${index}]`).toBeNear(before[id]?.[index] ?? Number.NaN, 1)
				})
			}

			// The rules of the first paint stand down, and the inline cells of the store hold.
			expect(getSlot(container, 'dashboard-canvas')).toHaveAttribute('data-measured')
		},
	)
})

/** The column guides of the canvas, and the splitters of the tiles, that show. */
function editChrome(container: HTMLElement) {
	const canvas = getSlot(container, 'dashboard-canvas')

	const splitters = [
		...container.querySelectorAll<HTMLElement>('[data-slot="dashboard-resize-handle"]'),
	]

	// A canvas outside edit mode has no guides, so its `::before` has no content.
	const guides = getComputedStyle(canvas, '::before')

	return {
		guides: guides.content !== 'none' && guides.display !== 'none',
		splitters: splitters.filter((splitter) => splitter.checkVisibility()).length,
	}
}

/**
 * A board in edit mode shows the column guides and the splitters of the saved
 * layout. The re-pack has no span to resize, so in a phone-wide box the first
 * paint hides them, and the hydrated board does not render them.
 */
describe('dashboard first paint in edit mode (real browser)', () => {
	it.each([
		{ width: 340, shown: false },
		{ width: 960, shown: true },
	])(
		'shows the edit chrome of a $width px box only in the saved layout',
		async ({ width, shown }) => {
			const editing = <Dashboard {...board(false).props} editing />

			const container = attach(serverMarkup(editing))

			container.style.width = `${width}px`

			const before = editChrome(container)

			expect(before.guides).toBe(shown)

			expect(before.splitters > 0).toBe(shown)

			act(() => {
				unmountAtCleanup(hydrateRoot(container, editing))
			})

			await frames()

			expect(editChrome(container)).toEqual(before)
		},
	)
})

// A widget that claims the height of its content, as a `Grid` with `maxHeight="fill"` does.
function Claim() {
	return (
		<div data-content-height="" style={{ height: 300 }}>
			Claim
		</div>
	)
}

function heldBoard(mount: Mount) {
	return (
		<Dashboard aria-label="Sales" layout={{ defaultValue: layout }}>
			<DashboardTile id="revenue" title="Revenue" minWidth={200} fitContent mount={mount}>
				{stat('Revenue')}
			</DashboardTile>
			<DashboardTile id="units" title="Units" minWidth={200} mount={mount}>
				<Claim />
			</DashboardTile>
		</Dashboard>
	)
}

/**
 * A held tile paints its fallback on the server, and its content mounts after
 * hydration. The size of the content is unknown until then, so a held tile keeps
 * the size of its cell in the re-pack too. The content then does not move the
 * board when it mounts. Under `always`, the content is in the server markup, and
 * the tiles take its height from the first paint.
 */
describe('dashboard first paint of held tiles (real browser)', () => {
	it.each([
		{ mount: 'lazy', grows: false },
		{ mount: 'active', grows: false },
		{ mount: 'always', grows: true },
	] as const)(
		'keeps each tile box when the content mounts under $mount',
		async ({ mount, grows }) => {
			const container = attach(serverMarkup(heldBoard(mount)))

			container.style.width = '340px'

			const before = tileBoxes(container)

			act(() => {
				unmountAtCleanup(hydrateRoot(container, heldBoard(mount)))
			})

			// The hold opens after hydration, when the observer reports the tiles in view.
			await expect.poll(() => container.textContent).toContain('Claim')

			await frames()

			const after = tileBoxes(container)

			expect(Object.keys(after)).toEqual(Object.keys(before))

			for (const [id, box] of Object.entries(after)) {
				box.forEach((value, index) => {
					expect(value, `${id} [${index}]`).toBeNear(before[id]?.[index] ?? Number.NaN, 1)
				})
			}

			// Under `always`, the claim tile takes the 300 px of its content.
			expect(Math.max(...Object.values(after).map(([, , , height]) => height)) > 300).toBe(grows)
		},
	)
})
