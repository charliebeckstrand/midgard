import type { Announcements, DragEndEvent, DragMoveEvent, DragStartEvent } from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardState, DashboardStore } from '../../modules/dashboard/engine/dashboard-store'
import { createDashboardStore } from '../../modules/dashboard/engine/dashboard-store'
import { useDashboardDrag } from '../../modules/dashboard/use-dashboard-drag'

// dnd-kit runs the sensors and calls these handlers. The cases call the
// handlers directly, which is the synchronous seam of the hook. A start that
// begins a gesture renders the hook again, so it runs in `act`.

/** Three unlabeled tiles on a 24-column board, in edit mode. */
function makeStore(patch: Partial<DashboardState> = {}): DashboardStore {
	return createDashboardStore({
		columns: 24,
		gap: 8,
		editing: true,
		layout: [
			{ id: 'alpha', x: 0, y: 0, w: 8, h: 10 },
			{ id: 'beta', x: 8, y: 0, w: 8, h: 10 },
			{ id: 'gamma', x: 0, y: 10, w: 8, h: 10 },
		],
		demands: new Map([
			['alpha', {}],
			['beta', {}],
			['gamma', {}],
		]),
		declared: new Map(),
		width: 1200,
		gesture: null,
		filter: undefined,
		selections: [],
		...patch,
	})
}

/** A canvas 1200 px wide, so one column is 50 px. */
function makeCanvas(): RefObject<HTMLElement | null> {
	const canvas = document.createElement('div')

	Object.defineProperty(canvas, 'clientWidth', { value: 1200 })

	const ref = createRef<HTMLElement | null>()

	;(ref as { current: HTMLElement | null }).current = canvas

	return ref
}

const active = (id: string) => ({ active: { id } })

const start = (id: string) => active(id) as unknown as DragStartEvent

const move = (id: string, x: number, y = 0) =>
	({ ...active(id), delta: { x, y } }) as unknown as DragMoveEvent

type AnnounceArgs = Parameters<Announcements['onDragEnd']>[0]

const announce = (id: string) => ({ ...active(id), over: null }) as unknown as AnnounceArgs

function renderDrag(store: DashboardStore, canvasRef = makeCanvas()) {
	const onDragStart = vi.fn()
	const onDragEnd = vi.fn()

	const hook = renderHook(() =>
		useDashboardDrag({
			store,
			canvasRef,
			commit: (cells) => ({ layout: cells, kept: true }),
			onDragStart,
			onDragEnd,
			endLift: () => {},
		}),
	)

	const { context } = hook.result.current

	const announcements = context.accessibility?.announcements as Announcements

	return { ...hook, context, announcements, onDragStart, onDragEnd }
}

describe('useDashboardDrag', () => {
	it('clears the preview when the tile travels back to its start cell', () => {
		const store = makeStore()

		const { context } = renderDrag(store)

		act(() => context.onDragStart?.(start('alpha')))

		// Eight columns to the right lands past beta.
		context.onDragMove?.(move('alpha', 400))

		expect(store.getState().gesture).toMatchObject({ change: 'move' })

		context.onDragMove?.(move('alpha', 0))

		expect(store.getState().gesture).toMatchObject({ preview: null, change: null, partner: null })
	})

	it('starts no gesture and says nothing for a drag with no canvas', () => {
		const store = makeStore()

		const { context, announcements, onDragStart } = renderDrag(store, createRef<HTMLElement>())

		context.onDragStart?.(start('alpha'))

		expect(store.getState().gesture).toBeNull()

		expect(onDragStart).not.toHaveBeenCalled()

		expect(announcements.onDragStart(announce('alpha'))).toBeUndefined()

		context.onDragEnd?.(announce('alpha') as DragEndEvent)

		expect(announcements.onDragEnd(announce('alpha'))).toBeUndefined()
	})

	it('names an unlabeled tile by its id in the announcements', () => {
		const store = makeStore()

		const { context, announcements } = renderDrag(store)

		act(() => context.onDragStart?.(start('alpha')))

		expect(announcements.onDragStart(announce('alpha'))).toMatch(/^Picked up alpha at /)
	})

	// dnd-kit takes each move of the box out of the pointer offset, and the tile does too.
	it('gives dnd-kit the box of the start for the full drag, and a new box for the next one', () => {
		const { context } = renderDrag(makeStore())

		const node = document.createElement('div')

		let top = 200

		node.getBoundingClientRect = () => new DOMRect(0, top, 100, 40)

		const measure = () => context.measuring?.draggable?.measure?.(node).top

		act(() => context.onDragStart?.(start('alpha')))

		expect(measure()).toBe(200)

		top = 80

		expect(measure()).toBe(200)

		act(() => context.onDragEnd?.(announce('alpha') as DragEndEvent))

		act(() => context.onDragStart?.(start('alpha')))

		expect(measure()).toBe(80)
	})

	it('arms only the pointer sensor, because each grip takes the keyboard lift', () => {
		const { context } = renderDrag(makeStore())

		expect(context.sensors).toHaveLength(1)
	})
})
