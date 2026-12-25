import { act } from '@testing-library/react'
import { animate } from 'motion'
import type { Mock } from 'vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardLayoutItem } from '../../modules/dashboard'
import { DashboardTile } from '../../modules/dashboard'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { fireEvent, nonEmpty, present, renderUI, screen, stubMatchMedia, tick } from '../helpers'
import {
	ControlledDashboard,
	pressSplitter,
	settlePointerDrags,
	stubCanvasWidth,
} from '../helpers/dashboard-board'
import { pointerSensorDetached } from '../helpers/dnd-kit'

// A canvas of 1200 px gives a pitch of 50 px at 24 columns.
stubCanvasWidth()

settlePointerDrags()

/** Two free-form tiles of one span, side by side. */
const PAIR: DashboardLayoutItem[] = [
	{ id: 'a', x: 0, y: 0, w: 8, h: 10 },
	{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
]

/** A controlled board in edit mode with the {@link PAIR} layout, in `dir`. */
function Board({ dir = 'ltr' }: { dir?: 'ltr' | 'rtl' }) {
	return (
		<div dir={dir}>
			<ControlledDashboard aria-label="Board" editing initial={PAIR}>
				<DashboardTile id="a" title="Revenue" minWidth={0} />

				<DashboardTile id="b" title="Traffic" minWidth={0} />
			</ControlledDashboard>
		</div>
	)
}

/** One glide that a tile plays: its transform keyframes, and the spy of its cancel. */
type Glide = { transform: unknown; cancel: Mock<() => void> }

/** The spy of the stop of each change of size. */
const sizeStops: Mock<() => void>[] = []

/** The glides of each watched shell, which the stub of `animate` records. */
const watched = new Map<Element, Glide[]>()

// `animate` is the shared module spy (setup/module-mocks.ts). The stub records
// each glide and runs none, and a glide that never finishes holds its layer.
beforeEach(() => {
	vi.mocked(animate).mockImplementation(((
		element: Element | number,
		keyframes: { transform: unknown },
	) => {
		const glide: Glide = { transform: keyframes.transform, cancel: vi.fn() }

		if (typeof element !== 'number') watched.get(element)?.push(glide)

		const stop = vi.fn()

		// The change of size animates a number, and not the element.
		if (typeof element === 'number') sizeStops.push(stop)

		return { cancel: glide.cancel, stop, finished: new Promise(() => {}) }
	}) as unknown as typeof animate)
})

afterEach(() => {
	// Restore the call-through default of animate.
	vi.mocked(animate).mockRestore()

	watched.clear()

	sizeStops.length = 0
})

/**
 * Watches the shell of the tile `name`. The stub of `animate` records each glide of
 * the shell.
 *
 * @returns The shell, and each glide of the tile.
 */
function watchGlides(name: string): {
	shell: HTMLElement
	glides: Glide[]
} {
	const card = screen.getByRole('group', { name })

	const shell = present(
		card.closest<HTMLElement>('[data-slot="dashboard-tile"]'),
		`the shell of ${name}`,
	)

	const glides: Glide[] = []

	watched.set(shell, glides)

	return { shell, glides }
}

/** The press of the main mouse button, which the pointer sensor needs. */
const PRIMARY = { isPrimary: true, button: 0 }

/** Lets the board settle after a drop. */
const settle = () => act(tick)

/** Lifts Revenue with the keyboard, and steps it past Traffic with `key`. The step commits. */
async function carryRevenue(key: 'ArrowLeft' | 'ArrowRight'): Promise<HTMLElement> {
	const grip = screen.getByRole('button', { name: 'Move Revenue' })

	act(() => grip.focus())

	fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

	fireEvent.keyDown(grip, { code: key, key })

	return grip
}

describe('the glide of a dashboard tile', () => {
	it.each([
		['ltr', 'ArrowRight', 'translate(400px, 0px)'],
		['rtl', 'ArrowLeft', 'translate(-400px, 0px)'],
	] as const)('glides the partner of a %s move from its old cell', async (dir, key, from) => {
		renderUI(<Board dir={dir} />)

		const traffic = watchGlides('Traffic')

		await carryRevenue(key)

		// Revenue covers the cell of Traffic, and Traffic takes the cell that Revenue left.
		expect(traffic.glides.at(-1)?.transform).toEqual([from, 'translate(0px, 0px)'])
	})

	it('glides the sizes of both tiles when the edge between them moves', () => {
		renderUI(<Board />)

		const [revenue, traffic] = [watchGlides('Revenue'), watchGlides('Traffic')]

		pressSplitter('Revenue', 0, 'ArrowLeft')

		// Each tile starts at its old size.
		expect(revenue.shell.style).toMatchObject({ width: '400px', height: '125px' })

		expect(traffic.shell.style).toMatchObject({ width: '400px', height: '125px' })

		// Traffic grows from its start edge, so it also moves one column.
		expect(traffic.glides).toMatchObject([
			{ transform: ['translate(50px, 0px)', 'translate(0px, 0px)'] },
		])
	})

	it('gives a tile the size of its cell when a pickup ends its change of size', async () => {
		renderUI(<Board />)

		const traffic = watchGlides('Traffic')

		pressSplitter('Revenue', 0, 'ArrowLeft')

		fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Traffic' }), {
			...PRIMARY,
			clientX: 0,
			clientY: 0,
		})

		fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

		const { width, height } = traffic.shell.style

		const stopped = sizeStops.filter((stop) => stop.mock.calls.length > 0)

		fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })

		await pointerSensorDetached()

		expect([width, height]).toEqual(['', ''])

		expect(stopped).toHaveLength(1)
	})

	it('snaps each move under reduced motion', async () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		renderUI(<Board />)

		const traffic = watchGlides('Traffic')

		await carryRevenue('ArrowRight')

		// Traffic takes the cell that Revenue left, so the move happened.
		expect(traffic.shell.style.gridArea).toBe('1 / 1 / span 10 / span 8')

		expect(traffic.glides).toEqual([])
	})

	it('raises a glide over the chrome of the later tiles, and under the lifted tile', async () => {
		renderUI(<Board />)

		const traffic = watchGlides('Traffic')

		await carryRevenue('ArrowRight')

		expect(traffic.glides).not.toEqual([])

		expect(traffic.shell).toHaveAttribute('data-gliding')
	})

	it('ends a glide that runs when a pickup lifts the tile, so the tile follows at once', async () => {
		renderUI(<Board />)

		const traffic = watchGlides('Traffic')

		const grip = await carryRevenue('ArrowRight')

		fireEvent.keyDown(grip, { code: 'Space', key: ' ' })

		await settle()

		// The swap moves Traffic once, so it plays one glide, and the drop leaves it alone.
		expect(traffic.glides).toHaveLength(1)

		const [glide] = nonEmpty(traffic.glides, 'glide of Traffic')

		expect(glide.cancel).not.toHaveBeenCalled()

		fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Traffic' }), {
			...PRIMARY,
			clientX: 0,
			clientY: 0,
		})

		// The pointer sensor lifts the tile after 3 px of travel.
		fireEvent.pointerMove(document, { ...PRIMARY, clientX: 10, clientY: 0 })

		// Read before the drop, because the glide of a drop ends each glide too.
		const cancels = glide.cancel.mock.calls.length

		fireEvent.pointerUp(document, { ...PRIMARY, clientX: 10, clientY: 0 })

		await pointerSensorDetached()

		expect(cancels).toBe(1)
	})
})
