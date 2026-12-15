import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PanelConfig, ResizableDrag } from '../../components/resizable/types'
import { useResizablePanel } from '../../components/resizable/use-resizable-panel'

function makeGroup(
	rect: { width: number; height: number },
	handleCount = 0,
	handleRect: { width?: number; height?: number } = {},
): HTMLDivElement {
	const el = document.createElement('div')

	for (let i = 0; i < handleCount; i++) {
		const handle = document.createElement('div')

		handle.setAttribute('data-slot', 'resizable-handle')

		Object.defineProperty(handle, 'getBoundingClientRect', {
			value: () => DOMRect.fromRect(handleRect),
		})

		el.appendChild(handle)
	}

	Object.defineProperty(el, 'getBoundingClientRect', {
		value: () => DOMRect.fromRect({ width: rect.width, height: rect.height }),
	})

	return el
}

function makeRef(el: HTMLDivElement | null): RefObject<HTMLDivElement | null> {
	const ref = createRef<HTMLDivElement | null>()

	;(ref as { current: HTMLDivElement | null }).current = el

	return ref
}

/** Panels with the given default sizes and no bounds, keyed by position. */
function panels(...defaultSizes: number[]): PanelConfig[] {
	return defaultSizes.map((defaultSize, index) => ({
		key: `.${index}`,
		defaultSize,
		minSize: 0,
		maxSize: 100,
	}))
}

const equalPanels = panels(1, 1)

type PanelOptions = Parameters<typeof useResizablePanel>[0]

/** Renders the hook over two equal panels in a detached horizontal group, with `overrides` on top. */
function renderPanel(overrides: Partial<PanelOptions> = {}) {
	return renderHook(() =>
		useResizablePanel({
			groupRef: makeRef(null),
			orientation: 'horizontal',
			panelConfigs: equalPanels,
			...overrides,
		}),
	)
}

/** A 1000 × 100 horizontal group, wide enough for a drag to start. */
const wideGroup = () => makeRef(makeGroup({ width: 1000, height: 100 }))

describe('useResizablePanel', () => {
	describe('initial sizes', () => {
		it.each<[string, PanelConfig[], number[]]>([
			['normalizes defaultSizes to sum to 100', equalPanels, [50, 50]],
			['preserves sizes when defaults already sum to 100', panels(30, 70), [30, 70]],
			['handles a three-panel configuration', panels(1, 2, 1), [25, 50, 25]],
			// `defaultSize` is a weight, not a percentage (B08-C08, B08-Q2).
			['reads defaultSizes as weights', panels(30, 50), [37.5, 62.5]],
			// Seeding clamps each panel into its bounds, and the neighbor takes the
			// difference (B08-C09, B08-Q3).
			[
				'raises a panel to its minSize',
				[
					{ key: '.0', defaultSize: 10, minSize: 30, maxSize: 100 },
					{ key: '.1', defaultSize: 90, minSize: 0, maxSize: 100 },
				],
				[30, 70],
			],
			[
				'lowers a panel to its maxSize',
				[
					{ key: '.0', defaultSize: 90, minSize: 0, maxSize: 60 },
					{ key: '.1', defaultSize: 10, minSize: 0, maxSize: 100 },
				],
				[60, 40],
			],
			[
				'raises the last panel and takes the difference from its neighbor',
				[
					{ key: '.0', defaultSize: 25, minSize: 0, maxSize: 100 },
					{ key: '.1', defaultSize: 50, minSize: 0, maxSize: 100 },
					{ key: '.2', defaultSize: 25, minSize: 40, maxSize: 100 },
				],
				[25, 35, 40],
			],
			// A middle panel at its maxSize stops the pairwise passes, so a
			// global fill gives the slack to the first panel (B01-R3, B01-Q2b).
			[
				'fills past a middle panel at its maxSize',
				[
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 100 },
					{ key: '.1', defaultSize: 1, minSize: 0, maxSize: 20 },
					{ key: '.2', defaultSize: 1, minSize: 60, maxSize: 100 },
				],
				[20, 20, 60],
			],
			// No layout meets every bound, so the pairwise result stays.
			[
				'keeps the pairwise result when no layout meets every bound',
				[
					{ key: '.0', defaultSize: 1, minSize: 60, maxSize: 100 },
					{ key: '.1', defaultSize: 1, minSize: 60, maxSize: 100 },
				],
				[60, 40],
			],
		])('%s', (_name, panelConfigs, expected) => {
			const { result } = renderPanel({ panelConfigs })

			expect(result.current.sizes).toEqual(expected)
		})

		it('clamps the sizes again when the panel set changes', () => {
			const { result, rerender } = renderHook(
				({ panelConfigs }: { panelConfigs: PanelConfig[] }) =>
					useResizablePanel({ groupRef: makeRef(null), orientation: 'horizontal', panelConfigs }),
				{ initialProps: { panelConfigs: equalPanels } },
			)

			rerender({
				panelConfigs: [
					{ key: '.0', defaultSize: 10, minSize: 30, maxSize: 100 },
					{ key: '.$other', defaultSize: 90, minSize: 0, maxSize: 100 },
				],
			})

			expect(result.current.sizes).toEqual([30, 70])
		})
	})

	describe('panel set changes', () => {
		function renderPanelSet(initial: PanelConfig[]) {
			return renderHook(
				({ panelConfigs }: { panelConfigs: PanelConfig[] }) =>
					useResizablePanel({ groupRef: makeRef(null), orientation: 'horizontal', panelConfigs }),
				{ initialProps: { panelConfigs: initial } },
			)
		}

		it('re-derives sizes when a panel is added', () => {
			const { result, rerender } = renderPanelSet(equalPanels)

			expect(result.current.sizes).toEqual([50, 50])

			rerender({ panelConfigs: panels(1, 1, 1) })

			// Stale [50, 50] would leave the third panel un-normalized; resync
			// re-normalizes across the new set.
			expect(result.current.sizes).toHaveLength(3)

			for (const s of result.current.sizes) expect(s).toBeCloseTo(33.333, 2)
		})

		it('re-derives sizes when a panel is removed', () => {
			const { result, rerender } = renderPanelSet(panels(1, 1, 1))

			rerender({ panelConfigs: equalPanels })

			expect(result.current.sizes).toEqual([50, 50])
		})

		it('re-derives sizes when a panel is replaced at the same count', () => {
			const { result, rerender } = renderPanelSet(equalPanels)

			act(() => result.current.resize(0, 20))

			expect(result.current.sizes).toEqual([70, 30])

			rerender({
				panelConfigs: [
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 100 },
					{ key: '.$other', defaultSize: 3, minSize: 0, maxSize: 100 },
				],
			})

			expect(result.current.sizes).toEqual([25, 75])
		})

		it('keeps dragged sizes while the panel set holds', () => {
			const { result, rerender } = renderPanelSet(equalPanels)

			act(() => result.current.resize(0, 20))

			rerender({ panelConfigs: equalPanels.map((config) => ({ ...config })) })

			expect(result.current.sizes).toEqual([70, 30])
		})
	})

	describe('resize (keyboard-style nudge)', () => {
		it('shifts size from the right panel to the left panel', () => {
			const onSizesChange = vi.fn()

			const { result } = renderPanel({ onSizesChange })

			act(() => result.current.resize(0, 10))

			expect(result.current.sizes).toEqual([60, 40])

			expect(onSizesChange).toHaveBeenCalledWith([60, 40])
		})

		it.each<[string, PanelConfig[], number, number[]]>([
			// A huge nudge: right clamps to its min (10); left clamps to its own
			// max of 60 rather than taking the remainder (90).
			[
				'respects the left panel maxSize even when derived from the clamped right',
				[
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 60 },
					{ key: '.1', defaultSize: 1, minSize: 10, maxSize: 100 },
				],
				90,
				[60, 40],
			],
			[
				'clamps to the right panel maxSize',
				[
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 80 },
					{ key: '.1', defaultSize: 1, minSize: 20, maxSize: 100 },
				],
				90,
				[80, 20],
			],
			[
				'clamps to the left panel minSize',
				[
					{ key: '.0', defaultSize: 1, minSize: 20, maxSize: 100 },
					{ key: '.1', defaultSize: 1, minSize: 0, maxSize: 100 },
				],
				-90,
				[20, 80],
			],
			// One split holds both panels, and the clamp keeps it.
			[
				'keeps the one split that both panels allow',
				[
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 100 },
					{ key: '.1', defaultSize: 1, minSize: 60, maxSize: 60 },
				],
				30,
				[40, 60],
			],
			// The two minimums sum past 100, so no split holds both. The left panel
			// keeps its own bounds, and the right panel takes the remainder.
			[
				'keeps the left panel bounds when the pair is over-constrained',
				[
					{ key: '.0', defaultSize: 1, minSize: 40, maxSize: 100 },
					{ key: '.1', defaultSize: 1, minSize: 70, maxSize: 100 },
				],
				-30,
				[40, 60],
			],
		])('%s', (_name, panelConfigs, delta, expected) => {
			const { result } = renderPanel({ panelConfigs })

			act(() => result.current.resize(0, delta))

			expect(result.current.sizes).toEqual(expected)
		})

		it('does nothing when handleIndex is out of range', () => {
			const onSizesChange = vi.fn()

			const { result } = renderPanel({ onSizesChange })

			act(() => result.current.resize(5, 10))

			expect(result.current.sizes).toEqual([50, 50])

			expect(onSizesChange).not.toHaveBeenCalled()
		})

		it('resizes the correct pair when there are more than two panels', () => {
			const { result } = renderPanel({ panelConfigs: panels(1, 1, 1) })

			act(() => result.current.resize(1, 10))

			const [a, b, c] = result.current.sizes

			expect(a).toBeCloseTo(33.333, 2)

			expect(b).toBeCloseTo(43.333, 2)

			expect(c).toBeCloseTo(23.333, 2)
		})
	})

	describe('drag', () => {
		type Panel = { current: ReturnType<typeof useResizablePanel> }

		/** Starts a press of a handle at `x`, `y`, and returns the steps of its drag, or `null`. */
		function start(
			result: Panel,
			x = 500,
			y = 0,
			kind: 'press' | 'tap' = 'press',
			handleIndex = 0,
		) {
			let drag: ResizableDrag | null = null

			act(() => {
				drag = result.current.startDrag(handleIndex, { x, y }, kind)
			})

			return drag as ResizableDrag | null
		}

		/** Runs a step of a drag that started, in `act`. */
		function step(drag: ResizableDrag | null, run: (drag: ResizableDrag) => void) {
			if (drag === null) throw new Error('The drag did not start.')

			act(() => run(drag))
		}

		function move(drag: ResizableDrag | null, x: number, y = 0) {
			step(drag, (live) => live.move({ x, y }))
		}

		it('exposes dragging=null initially', () => {
			const { result } = renderPanel()

			expect(result.current.dragging).toBeNull()
		})

		it.each<[string, () => RefObject<HTMLDivElement | null>]>([
			['when groupRef is null', () => makeRef(null)],
			[
				'when the available size collapses to zero',
				() => makeRef(makeGroup({ width: 0, height: 0 })),
			],
		])('refuses a drag %s', (_name, groupRef) => {
			const { result } = renderPanel({ groupRef: groupRef() })

			expect(start(result)).toBeNull()

			expect(result.current.dragging).toBeNull()
		})

		it('sets dragging=handleIndex at the start and clears it at the end', () => {
			const { result } = renderPanel({ groupRef: wideGroup() })

			const drag = start(result)

			expect(result.current.dragging).toBe(0)

			step(drag, (live) => live.end())

			expect(result.current.dragging).toBeNull()
		})

		it('updates sizes proportionally to the travel along the active axis', () => {
			const onSizesChange = vi.fn()

			const { result } = renderPanel({ groupRef: wideGroup(), onSizesChange })

			move(start(result), 600)

			// 100px delta / 1000px available = 10% shift.
			expect(result.current.sizes).toEqual([60, 40])

			expect(onSizesChange).toHaveBeenLastCalledWith([60, 40])
		})

		it('uses y when orientation is vertical', () => {
			const { result } = renderPanel({
				groupRef: makeRef(makeGroup({ width: 100, height: 1000 })),
				orientation: 'vertical',
			})

			move(start(result, 0, 500), 900, 700)

			expect(result.current.sizes).toEqual([70, 30])
		})

		it('subtracts the handle heights from the available size of a vertical group', () => {
			const group = makeGroup({ width: 100, height: 1000 }, 1, { width: 100, height: 200 })

			const { result } = renderPanel({ groupRef: makeRef(group), orientation: 'vertical' })

			move(start(result, 0, 500), 0, 580)

			// 80px delta / (1000px - 200px of handle) = 10% shift.
			expect(result.current.sizes).toEqual([60, 40])
		})

		// The block axis of a vertical group does not mirror.
		it.each<[PanelOptions['orientation'], number[]]>([
			['horizontal', [40, 60]],
			['vertical', [60, 40]],
		])(
			'mirrors the travel of a %s right-to-left group by the inline axis',
			(orientation, expected) => {
				const group = makeGroup({ width: 1000, height: 1000 })

				group.style.direction = 'rtl'

				document.body.append(group)

				const { result } = renderPanel({ groupRef: makeRef(group), orientation })

				move(start(result, 500, 500), 600, 600)

				expect(result.current.sizes).toEqual(expected)

				group.remove()
			},
		)

		it('reports nothing for a move that changes no size', () => {
			const onSizesChange = vi.fn()

			const { result } = renderPanel({
				groupRef: wideGroup(),
				panelConfigs: [
					{ key: '.0', defaultSize: 50, minSize: 0, maxSize: 60 },
					{ key: '.1', defaultSize: 50, minSize: 0, maxSize: 100 },
				],
				onSizesChange,
			})

			const drag = start(result)

			// Past the maxSize of the first panel, each move clamps to the same pair.
			for (const x of [700, 800, 900]) move(drag, x)

			expect(onSizesChange).toHaveBeenCalledExactlyOnceWith([60, 40])
		})

		it('puts back the sizes of the start at a cancel', () => {
			const onSizesChange = vi.fn()

			const { result } = renderPanel({ groupRef: wideGroup(), onSizesChange })

			const drag = start(result)

			move(drag, 700)

			step(drag, (live) => {
				live.cancel()

				live.end()
			})

			expect(result.current.sizes).toEqual([50, 50])

			expect(onSizesChange).toHaveBeenLastCalledWith([50, 50])
		})

		it('keeps the sizes of a new panel set at a cancel', () => {
			const { result, rerender } = renderHook(
				({ panelConfigs }: { panelConfigs: PanelConfig[] }) =>
					useResizablePanel({ groupRef: wideGroup(), orientation: 'horizontal', panelConfigs }),
				{ initialProps: { panelConfigs: equalPanels } },
			)

			const drag = start(result)

			move(drag, 700)

			rerender({
				panelConfigs: [
					{ key: '.0', defaultSize: 1, minSize: 0, maxSize: 100 },
					{ key: '.$other', defaultSize: 3, minSize: 0, maxSize: 100 },
				],
			})

			step(drag, (live) => live.cancel())

			expect(result.current.sizes).toEqual([25, 75])
		})

		it('keeps the last sizes when the orientation changes mid-drag', () => {
			const { result, rerender } = renderHook(
				({ orientation }: { orientation: 'horizontal' | 'vertical' }) =>
					useResizablePanel({ groupRef: wideGroup(), orientation, panelConfigs: equalPanels }),
				{ initialProps: { orientation: 'horizontal' as 'horizontal' | 'vertical' } },
			)

			const drag = start(result)

			move(drag, 600)

			rerender({ orientation: 'vertical' })

			move(drag, 900, 900)

			expect(result.current.sizes).toEqual([60, 40])
		})

		it('refuses a second drag while one runs, as a palm on another handle does', () => {
			const onResizeStart = vi.fn()

			const { result } = renderPanel({ groupRef: wideGroup(), onResizeStart })

			const drag = start(result)

			expect(start(result, 100, 0, 'press', 1)).toBeNull()

			expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(0)

			expect(result.current.dragging).toBe(0)

			move(drag, 600)

			expect(result.current.sizes).toEqual([60, 40])
		})

		it('ends a drag through its own steps after a change of the panel set moves its handle', () => {
			const onResizeEnd = vi.fn()

			const { result, rerender } = renderHook(
				({ panelConfigs }: { panelConfigs: PanelConfig[] }) =>
					useResizablePanel({
						groupRef: wideGroup(),
						orientation: 'horizontal',
						panelConfigs,
						onResizeEnd,
					}),
				{ initialProps: { panelConfigs: panels(1, 1, 1) } },
			)

			const drag = start(result, 500, 0, 'press', 1)

			rerender({ panelConfigs: panels(1, 1) })

			step(drag, (live) => live.end())

			expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith(1)

			expect(result.current.dragging).toBeNull()

			expect(start(result)).not.toBeNull()
		})

		it('resets on a double tap after a drag, because a tap has no travel', () => {
			const { result } = renderPanel({ groupRef: wideGroup() })

			const drag = start(result)

			move(drag, 700)

			step(drag, (live) => live.end())

			expect(start(result, 700, 0, 'tap')).toBeNull()

			act(() => result.current.reset(0))

			expect(result.current.sizes).toEqual([50, 50])
		})

		it('brackets a drag, reporting the handle index once at each end', () => {
			const onResizeStart = vi.fn()
			const onResizeEnd = vi.fn()

			const { result } = renderPanel({ groupRef: wideGroup(), onResizeStart, onResizeEnd })

			const drag = start(result)

			step(drag, (live) => {
				live.end()

				live.end()
			})

			expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(0)

			expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith(0)
		})

		it('stays silent for a keyboard nudge, which has no drag lifecycle', () => {
			const onResizeStart = vi.fn()
			const onResizeEnd = vi.fn()

			const { result } = renderPanel({ onResizeStart, onResizeEnd })

			act(() => result.current.resize(0, 10))

			expect(onResizeStart).not.toHaveBeenCalled()

			expect(onResizeEnd).not.toHaveBeenCalled()
		})

		it.each([
			[700, [70, 30]],
			[300, [30, 70]],
		])('resets nothing on a double-click whose second press dragged to %i', (x, expected) => {
			const { result } = renderPanel({ groupRef: wideGroup() })

			const drag = start(result)

			move(drag, x)

			step(drag, (live) => live.end())

			act(() => result.current.reset(0))

			expect(result.current.sizes).toEqual(expected)
		})
	})

	describe('degenerate configurations', () => {
		it('preserves panel defaults when their sum is zero', () => {
			const { result } = renderPanel({ panelConfigs: panels(0, 0) })

			// total=0 → the normalization branch returns `raw` untouched.
			expect(result.current.sizes).toEqual([0, 0])
		})
	})
})
