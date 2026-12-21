'use client'

import type { RefObject } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import type { TouchAxisStart } from '../../primitives/touch/use-touch-axis'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import type { Orientation } from '../../types/orientation'
import { clamp } from '../../utilities/clamp'
import type { PanelConfig, ResizableDrag } from './types'

type DragState = {
	handleIndex: number
	startPos: number
	startSizes: number[]
	/** The panel set at the start. The start sizes agree only with this set. */
	panelSet: string
	availableSize: number
	/** Whether the group lays out right to left. A horizontal drag then mirrors. */
	rtl: boolean
	/** The axis that `startPos` and `availableSize` are measured on. */
	orientation: Orientation
}

// The draggable size of a group is the length that its panels share. The handles,
// and a gap, a padding, or a border of the group, are not in it. Only the group's
// own panels count: the panels of a nested group sit inside a panel, whose size
// already holds them.
function measureDragRoom(group: HTMLElement, orientation: Orientation): number {
	let room = 0

	for (const panel of group.querySelectorAll(':scope > [data-slot="resizable-panel"]')) {
		const box = panel.getBoundingClientRect()

		room += orientation === 'horizontal' ? box.width : box.height
	}

	return room
}

/**
 * How far a drag has moved the handle, as a percentage of the group: positive
 * grows the panel before the handle. In a right-to-left row that panel is on
 * the right, so a move to the right shrinks it.
 *
 * @internal
 */
function dragDeltaPercent(drag: DragState, pos: number): number {
	const sign = drag.orientation === 'horizontal' && drag.rtl ? -1 : 1

	return ((pos - drag.startPos) / drag.availableSize) * 100 * sign
}

/**
 * The sizes at a move of a drag, before the clamp: the panel before the handle
 * takes the travel of the drag from the panel after it.
 *
 * @internal
 */
function dragSizes(drag: DragState, pos: number): number[] {
	const delta = dragDeltaPercent(drag, pos)

	const left = drag.handleIndex

	const next = [...drag.startSizes]

	next[left] = (drag.startSizes[left] ?? 0) + delta

	next[left + 1] = (drag.startSizes[left + 1] ?? 0) - delta

	return next
}

/**
 * The interval where the left panel of a pair can go while both panels keep
 * their min/max and the pair keeps its sum. An over-constrained pair has no
 * such interval, so the left panel's own bounds apply.
 *
 * @returns The `min` and `max` of the left panel, and the `total` of the pair.
 * @internal
 */
export function pairRange(
	sizes: number[],
	leftIndex: number,
	constraints: PanelConfig[],
): { min: number; max: number; total: number } {
	const rightIndex = leftIndex + 1

	const total = (sizes[leftIndex] ?? 0) + (sizes[rightIndex] ?? 0)

	const left = constraints[leftIndex]
	const right = constraints[rightIndex]

	// The left panel's own bounds, intersected with the complement of the
	// bounds of the right panel.
	const leftMin = left?.minSize ?? 0
	const leftMax = left?.maxSize ?? Number.POSITIVE_INFINITY
	const rightMin = right?.minSize ?? 0
	const rightMax = right?.maxSize ?? Number.POSITIVE_INFINITY

	const feasibleMin = Math.max(leftMin, total - rightMax)
	const feasibleMax = Math.min(leftMax, total - rightMin)

	return feasibleMin <= feasibleMax
		? { min: feasibleMin, max: feasibleMax, total }
		: { min: leftMin, max: leftMax, total }
}

/**
 * Redistributes a pair of adjacent panel sizes so both stay within their
 * min/max while their sum is preserved. Falls back to the left panel's own
 * bounds when the pair is over-constrained.
 *
 * @internal
 */
function clampPair(sizes: number[], leftIndex: number, constraints: PanelConfig[]): number[] {
	const { min, max, total } = pairRange(sizes, leftIndex, constraints)

	const left = clamp(sizes[leftIndex] ?? 0, min, max)

	const result = [...sizes]

	result[leftIndex] = left
	result[leftIndex + 1] = total - left

	return result
}

/** The tolerance, in percent, for a seed size that is in its bounds or fills the group. */
const SEED_EPSILON = 1e-9

/** Whether each size is in the min/max of its panel, in the tolerance. */
function meetsBounds(sizes: number[], configs: PanelConfig[]): boolean {
	return sizes.every((size, index) => {
		const config = configs[index]

		return (
			size >= (config?.minSize ?? 0) - SEED_EPSILON &&
			size <= (config?.maxSize ?? Number.POSITIVE_INFINITY) + SEED_EPSILON
		)
	})
}

function sum(values: number[]): number {
	return values.reduce((acc, value) => acc + value, 0)
}

/**
 * A global fill of 100% against the min/max of each panel. The free panels
 * share the remainder in proportion to their weights. When a share breaks a
 * bound, the side with the larger break (the minSizes or the maxSizes) goes to
 * its bounds, and the fill repeats. A panel with no weight stays at its
 * minSize.
 *
 * @param base - The normalized weights, as percentages summing to 100.
 * @returns The filled sizes, or `null` when no fill gives a sum of 100.
 * @internal
 */
function fillBounds(base: number[], configs: PanelConfig[]): number[] | null {
	const fixed = configs.map((config, index) => ((base[index] ?? 0) > 0 ? null : config.minSize))

	for (let round = 0; round <= configs.length; round++) {
		let freeWeight = 0
		let remainder = 100

		fixed.forEach((size, index) => {
			if (size === null) freeWeight += base[index] ?? 0
			else remainder -= size
		})

		if (freeWeight <= 0) {
			return Math.abs(remainder) <= SEED_EPSILON ? fixed.map((size) => size ?? 0) : null
		}

		const sizes = fixed.map((size, index) => size ?? (remainder * (base[index] ?? 0)) / freeWeight)

		let under = 0
		let over = 0

		configs.forEach(({ minSize, maxSize }, index) => {
			const size = sizes[index] ?? 0

			if (fixed[index] !== null) return

			under += Math.max(0, minSize - size)
			over += Math.max(0, size - maxSize)
		})

		if (under <= SEED_EPSILON && over <= SEED_EPSILON) return sizes

		configs.forEach(({ minSize, maxSize }, index) => {
			const size = sizes[index] ?? 0

			if (fixed[index] !== null) return

			if (under > over && size < minSize) fixed[index] = minSize
			else if (under <= over && size > maxSize) fixed[index] = maxSize
		})
	}

	return null
}

/**
 * The first sizes of the panels, as percentages summing to 100; identity is
 * not preserved. Each `defaultSize` is a weight, so the sizes keep the ratio
 * of the weights. Then each adjacent pair clamps in order from the start of
 * the group. Thus each panel goes into its min/max, and the next panel takes
 * the difference. The last panel gives the difference to the panel before it.
 *
 * The pairwise pass cannot move slack past a panel at a bound. When its
 * result still breaks a bound, a global fill replaces it: each panel
 * goes into its min/max, and the panels with slack share the remainder in
 * proportion to their weights. When no layout meets every bound, the seed
 * keeps the result of the pairwise pass. That result sums to 100, and one
 * or more panels are not in their min/max.
 *
 * @internal
 */
function seedSizes(configs: PanelConfig[]): number[] {
	const weights = configs.map((config) => config.defaultSize)

	const total = sum(weights)

	const base = total > 0 ? weights.map((weight) => (weight / total) * 100) : weights

	let sizes = base

	for (let leftIndex = 0; leftIndex < sizes.length - 1; leftIndex++) {
		sizes = clampPair(sizes, leftIndex, configs)
	}

	if (meetsBounds(sizes, configs)) return sizes

	const filled = fillBounds(base, configs)

	return filled && meetsBounds(filled, configs) ? filled : sizes
}

type PanelResize = {
	groupRef: RefObject<HTMLDivElement | null>
	orientation: Orientation
	panelConfigs: PanelConfig[]
	onSizesChange?: (sizes: number[]) => void
	onResizeStart?: (handleIndex: number) => void
	onResizeEnd?: (handleIndex: number) => void
}

/**
 * Resize engine for {@link ResizableGroup}: normalized panel sizes, the active
 * drag index, `startDrag` for the press of a handle, and the keyboard
 * `resize`/`reset` actions. Sizes are percentages summing to 100. A drag
 * redistributes adjacent panels within their min/max via `clampPair`. The
 * handle owns the press (`useTouchAxis`), and the group owns the math: the
 * steps that `startDrag` returns move, end, or cancel the drag, and a cancel
 * puts back the sizes of the start.
 *
 * @internal
 */
export function useResizablePanel({
	groupRef,
	orientation,
	panelConfigs,
	onSizesChange,
	onResizeStart,
	onResizeEnd,
}: PanelResize) {
	// Whether the last press moved past a tap. The second press of a double-click
	// can drag, and the drag must stay, so a double-click after it resets nothing.
	const draggedRef = useRef(false)

	// Seed the sizes from the panel defaults: normalized to 100%, then clamped.
	const [sizes, setSizes] = useState(() => seedSizes(panelConfigs))

	// Re-derives sizes when the panel set changes: a panel added, removed, or
	// replaced by another at the same count. The panel keys name the set, so a
	// conditional panel that swaps for another needs a key of its own. State
	// adjusts during render, not in an effect; an effect shows one frame of
	// misaligned layout.
	const panelSet = panelConfigs.map((config) => config.key).join('\u0000')

	const [prevPanelSet, setPrevPanelSet] = useState(panelSet)

	if (prevPanelSet !== panelSet) {
		setPrevPanelSet(panelSet)

		setSizes(seedSizes(panelConfigs))
	}

	const [dragging, setDragging] = useState<number | null>(null)

	const reportSizes = useEffectEvent((next: number[]) => onSizesChange?.(next))

	// The sizes of the last commit. A drag frame can run before React renders the
	// commit before it, so the state of a render can be one commit behind.
	const committed = useRef(sizes)

	// A reseed of the panel set changes the sizes during a render, not through a commit.
	useLayoutEffect(() => {
		committed.current = sizes
	}, [sizes])

	// The one way that a resize, a reset, and a drag commit sizes. Sizes equal to
	// the committed ones change nothing, so they report nothing.
	const commit = useStableEvent((next: number[]) => {
		if (next.every((size, index) => size === committed.current[index])) return

		committed.current = next

		// Side effects run here, not inside the setSizes updater: StrictMode
		// double-invokes the updater, firing onSizesChange twice per keypress.
		setSizes(next)

		reportSizes(next)
	})

	const reportResizeStart = useEffectEvent((handleIndex: number) => onResizeStart?.(handleIndex))

	const reportResizeEnd = useEffectEvent((handleIndex: number) => onResizeEnd?.(handleIndex))

	// A discrete event commits before the next one, so each step reads the sizes
	// that the last step committed.
	const resize = useStableEvent((handleIndex: number, delta: number) => {
		const leftIndex = handleIndex
		const rightIndex = handleIndex + 1

		const prev = sizes

		if (prev[leftIndex] === undefined || prev[rightIndex] === undefined) return

		const next = [...prev]

		next[leftIndex] = prev[leftIndex] + delta
		next[rightIndex] = prev[rightIndex] - delta

		commit(clampPair(next, leftIndex, panelConfigs))
	})

	// The reset moves the handle back to where the defaults of its two panels put
	// it. The pair keeps its sum, so the other panels do not move.
	const reset = useStableEvent((handleIndex: number) => {
		if (draggedRef.current) return

		const seed = seedSizes(panelConfigs)

		const left = sizes[handleIndex]
		const right = sizes[handleIndex + 1]
		const seedLeft = seed[handleIndex]
		const seedRight = seed[handleIndex + 1]

		if (left === undefined || right === undefined) return

		if (seedLeft === undefined || seedRight === undefined) return

		const seedTotal = seedLeft + seedRight

		if (seedTotal <= 0) return

		resize(handleIndex, ((left + right) * seedLeft) / seedTotal - left)
	})

	// The drag that runs, from its start to its end. One drag runs in a group at a
	// time, so a palm that lands on a second handle mid-drag starts nothing.
	const dragRef = useRef<DragState | null>(null)

	// The press of the handle gives at most one move in each frame. Each move would
	// otherwise commit state and report the sizes, a layout for each event.
	const moveDrag = useStableEvent((drag: DragState, point: AxisPoint) => {
		// A coordinate on a new axis does not agree with a start and a length on the
		// old one, so the drag keeps its last sizes until its release.
		if (dragRef.current !== drag || drag.orientation !== orientation) return

		// The start sizes and the handle index are of the old panel set, so the drag
		// moves nothing in a new one.
		if (drag.panelSet !== panelSet) return

		const pos = drag.orientation === 'horizontal' ? point.x : point.y

		if (Math.abs(pos - drag.startPos) > TOUCH_TAP_THRESHOLD) draggedRef.current = true

		commit(clampPair(dragSizes(drag, pos), drag.handleIndex, panelConfigs))
	})

	const endDrag = useStableEvent((drag: DragState) => {
		if (dragRef.current !== drag) return

		dragRef.current = null

		setDragging(null)

		reportResizeEnd(drag.handleIndex)
	})

	// A cancel puts back the sizes of the start. A new panel set has its own sizes,
	// so the sizes of the old set do not come back.
	const cancelDrag = useStableEvent((drag: DragState) => {
		if (dragRef.current === drag && drag.panelSet === panelSet) commit(drag.startSizes)
	})

	/**
	 * Starts the drag of the handle `handleIndex` at `point`, and returns its
	 * steps. It refuses a tap, a drag while another one runs, and a drag in a
	 * group with no room. Each drag holds its own steps, so the end of a refused
	 * press, or of a handle that moved in the group, does not end another drag.
	 */
	const startDrag = useStableEvent(
		(handleIndex: number, point: AxisPoint, kind: TouchAxisStart): ResizableDrag | null => {
			const group = groupRef.current

			if (group === null || dragRef.current !== null) return null

			// Each press of the handle that runs, a tap too, starts with no travel.
			draggedRef.current = false

			const availableSize = kind === 'tap' ? 0 : measureDragRoom(group, orientation)

			if (availableSize <= 0) return null

			const drag: DragState = {
				handleIndex,
				startPos: orientation === 'horizontal' ? point.x : point.y,
				startSizes: [...committed.current],
				panelSet,
				availableSize,
				rtl: isRtl(group),
				orientation,
			}

			dragRef.current = drag

			setDragging(handleIndex)

			reportResizeStart(handleIndex)

			return {
				move: (next) => moveDrag(drag, next),
				end: () => endDrag(drag),
				cancel: () => cancelDrag(drag),
			}
		},
	)

	return { sizes, dragging, startDrag, resize, reset }
}
