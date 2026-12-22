'use client'

import { animate } from 'motion'
import type { CSSProperties, MouseEvent, PointerEvent } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '../../../core/cn'
import { useHoverAcrossScroll } from '../../../hooks/use-hover-across-scroll'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import type { PlotPaint } from '../../../plot/color/paint'
import { fillClass, labelInk, rawColor } from '../../../plot/color/paint'
import type { ChartPress } from '../../../plot/press'
import { clickPress, tapPress } from '../../../plot/press'
import * as m from '../../../primitives/motion/motion-elements'
import { useTouchTap } from '../../../primitives/touch/use-touch-tap'
import { k } from '../../../recipes/kata/chart'
import { MARK_GAP, TICK_CHAR_WIDTH } from '../engine/chart-constants'
import type { PieSlice, PieSlicesOptions } from '../engine/chart-geometry/pie'
import { pieCentroidRadius, pieSliceMorph, segmentLabelFits } from '../engine/chart-geometry/pie'
import {
	SLICE_FADE,
	SLICE_MORPH,
	SLICE_SWEEP,
	SLICE_UNFADE,
	SLICE_UNSWEEP,
} from '../engine/chart-motion'
import { seriesGroupClass } from '../engine/chart-series'
import { textureClass, textureStyle } from '../engine/chart-texture-defs'
import type { ChartTooltipTrigger } from '../engine/chart-tooltip'
import { useChartActions, useChartHoverStore, useChartSeriesEmphasis } from '../engine/context'
import type { ChartMarkEntry } from '../engine/use-chart-entry'
import { handOffExit, mountsAtRest, useChartMarkEntry } from '../engine/use-chart-entry'
import { useChartHoverWriter } from '../engine/use-chart-hover-writer'
import { toFrame } from '../engine/use-chart-pointer'
import { useSliceReflowed } from './use-sector-chart-slice-reflowed'

/** One placed segment label: its slice and resolved text. @internal */
export type SectorSegmentLabel = {
	slice: PieSlice
	text: string
}

/**
 * A slice group's recede classes, from {@link seriesGroupClass}: on the
 * wrapper, so motion's inline opacity composes. A held selection wins: it
 * lights only its own slices, and a hover never re-lights them. Else the
 * emphasized slice lights alone. @internal
 */
export function sliceGroupClass(
	emphasis: number | null,
	index: number,
	selected: ReadonlySet<number> | null = null,
): string {
	const dimmed =
		selected !== null && selected.size > 0
			? !selected.has(index)
			: emphasis !== null && emphasis !== index

	return seriesGroupClass(dimmed)
}

/**
 * The fill of a slice: the color of its paint, and its texture tile where the
 * tile paints ({@link textureClass}). The measured slice and the prepaint read
 * the same fill.
 *
 * @param fill - The tile fill URL of the slice, or `undefined` for a flat fill.
 * @param textureActive - Whether the tile paints in every mode.
 * @internal
 */
export function sliceFill(
	paint: PlotPaint | undefined,
	fill: string | undefined,
	textureActive: boolean,
) {
	return {
		fill: paint && rawColor(paint),
		style: textureStyle(fill),
		className: cn(paint && fillClass(paint), textureClass(textureActive, fill)),
	}
}

/**
 * When the sweep reveal reaches `mid` degrees: the moment a label's slice is
 * half uncovered. Text fades in just as its slice appears under it.
 *
 * @internal
 */
export function sweepDelay(mid: number): number {
	return (mid / 360) * SLICE_SWEEP.duration
}

/**
 * The angular layout of a set of slices: the rows that draw a slice, and the
 * share of each. A legend toggle changes it. A resize does not. @internal
 */
export function sliceLayout(slices: PieSlice[]): string {
	return slices.map((slice) => `${slice.index}:${slice.share}`).join(' ')
}

/** The fade-out of a label of a slice. @internal */
export const LABEL_EXIT = { opacity: 0, transition: SLICE_UNFADE }

/**
 * The fade-in of a label of a slice. The label fades in as the sweep uncovers
 * its slice at mount, and as the morph ends after a legend toggle (`reflowed`).
 * A first label mounts at rest, and the CSS of its entry window fades it in.
 * Motion fades each other label ({@link ChartMarkEntry}). With `still`, it
 * renders at rest.
 * Its exit is {@link LABEL_EXIT}.
 *
 * @internal
 */
export function labelFade(entry: ChartMarkEntry, still: boolean, reflowed: boolean, mid: number) {
	// A label that mounts again after a toggle waits for the morph.
	const mounts = reflowed ? 'motion' : entry

	return {
		className: cn(mounts === 'css' && k.entry.slice.fade),
		style:
			mounts === 'css' ? ({ '--mark-delay': `${sweepDelay(mid)}s` } as CSSProperties) : undefined,
		initial: mountsAtRest(mounts, still) ? false : { opacity: 0 },
		animate: { opacity: 1 },
		transition: { ...SLICE_FADE, delay: reflowed ? SLICE_MORPH.duration : sweepDelay(mid) },
	} as const
}

/** The un-sweep of the mask of a pie on a data change. @internal */
const SWEEP_EXIT = { pathLength: 0, transition: SLICE_UNSWEEP }

/** One morph in flight: the drawn slices it leaves, its target, and its progress. @internal */
type SliceMorph = {
	layout: string
	/** The slices at the last layout change. */
	target: PieSlice[]
	/** The slices on screen when the morph began, or `null` at rest. */
	from: PieSlice[] | null
	/** The eased progress, `0..1`. */
	t: number
}

/**
 * The slices to draw. At rest they are `slices`. After a legend toggle they
 * turn from the slices on screen to `slices` over {@link SLICE_MORPH}. A toggle
 * in the middle of a morph starts the next one from where the pie is. Each
 * frame draws through `options`, so a resize during a morph draws at the new
 * size. Under reduced motion, or with `enabled` off, a toggle snaps.
 *
 * @remarks Each frame renders the marks, not the chart. The pie draws few
 * slices, and the hit wedges and the readout anchors must follow the drawn
 * slices, so a frame re-renders them rather than writing the paths outside
 * React.
 * @internal
 */
function useSliceMorph(
	slices: PieSlice[],
	options: PieSlicesOptions,
	enabled: boolean,
): PieSlice[] {
	const still = usePrefersReducedMotion()

	const layout = sliceLayout(slices)

	const [morph, setMorph] = useState<SliceMorph>(() => ({
		layout,
		target: slices,
		from: null,
		t: 1,
	}))

	const moving = enabled && !still

	// The layout changed since the last render: start a morph from the slices on
	// screen. A set during render replaces this render at once. A static pie
	// tracks nothing: a change of `animate` mounts the marks again (see
	// `ChartGeneration`), so the state starts from the layout of that mount.
	if (enabled && morph.layout !== layout) {
		const drawn =
			morph.from === null ? morph.target : pieSliceMorph(morph.from, morph.target, morph.t, options)

		setMorph({ layout, target: slices, from: moving ? drawn : null, t: moving ? 0 : 1 })
	}

	const from = morph.from

	useEffect(() => {
		if (from === null) return

		const settle = (current: SliceMorph) =>
			current.from === from ? { ...current, from: null, t: 1 } : current

		// Reduced motion turned on during a morph: the pie stands at its target.
		if (!moving) {
			setMorph(settle)

			return
		}

		const controls = animate(0, 1, {
			...SLICE_MORPH,
			onUpdate: (t) => setMorph((current) => (current.from === from ? { ...current, t } : current)),
			onComplete: () => setMorph(settle),
		})

		return () => controls.stop()
	}, [from, moving])

	return from === null || !moving ? slices : pieSliceMorph(from, slices, morph.t, options)
}

/** Shared shape for the static and animated segment-label renderers. @internal */
type SectorSegmentLabelsProps = {
	items: SectorSegmentLabel[]
	paints: PlotPaint[]
	animate: boolean
	/** The held selection, or `null`; unselected labels dim with their slices. */
	selected?: ReadonlySet<number> | null
	/** The {@link sliceLayout} of the drawn slices: a change fades the labels in again. */
	layout?: string
}

/**
 * The fit-gated labels set inside the slices. Text on a mark's own fill is
 * the one place ink follows the series color. Each hue's `label` pick is
 * white-first, dropping to near-black only where white can't clear the 3:1
 * graphical floor against that fill (see `kata/chart`). Under `animate` a label
 * fades in as the sweep uncovers its slice. After a legend toggle the labels
 * leave, and they fade in at their new places when the slices stop. A label dims
 * with its slice under the series emphasis of the frame.
 *
 * @internal
 */
export function SectorSegmentLabels({
	items,
	paints,
	animate,
	selected = null,
	layout = '',
}: SectorSegmentLabelsProps) {
	const emphasis = useChartSeriesEmphasis()

	const still = usePrefersReducedMotion()

	const entry = useChartMarkEntry()

	const reflowed = useSliceReflowed(layout)

	// The element of each label, which its exit reads (`handOffExit`).
	const nodes = useRef(new Map<number, SVGTextElement>())

	const register = (index: number) => (element: SVGTextElement | null) => {
		if (element) nodes.current.set(index, element)
		else nodes.current.delete(index)
	}

	return (
		<g data-slot="chart-segment-labels" pointerEvents="none">
			{items.map(({ slice, text }) => {
				const paint = paints[slice.index]

				const ink = paint ? labelInk(paint) : {}

				const shared = {
					'data-slot': 'chart-segment-label',
					x: slice.centroid.x,
					y: slice.centroid.y,
					textAnchor: 'middle' as const,
					dominantBaseline: 'central' as const,
					fill: ink.fill,
					className: cn('font-semibold text-sm tabular-nums', ink.className, k.segment),
				}

				const fade = labelFade(entry, still, reflowed, slice.mid)

				return (
					<g key={slice.index} className={sliceGroupClass(emphasis, slice.index, selected)}>
						{animate ? (
							<m.text
								// A new layout mounts the label again, so it fades in at its new place.
								key={layout}
								ref={register(slice.index)}
								{...shared}
								{...fade}
								className={cn(shared.className, fade.className)}
								variants={{ exit: () => handOffExit(nodes.current.get(slice.index), LABEL_EXIT) }}
								exit="exit"
							>
								{text}
							</m.text>
						) : (
							<text {...shared}>{text}</text>
						)}
					</g>
				)
			})}
		</g>
	)
}

/** Options for {@link segmentLabelItems}. @internal */
type SegmentLabelOptions = {
	show: boolean
	slices: PieSlice[]
	radius: number
	innerRadius: number
	/** Formats a `0..1` share, in the ambient locale. */
	percent: (share: number) => string
}

/** Resolves and fit-gates the segment labels; empty when the switch is off. @internal */
export function segmentLabelItems({
	show,
	slices,
	radius,
	innerRadius,
	percent,
}: SegmentLabelOptions): SectorSegmentLabel[] {
	if (!show || radius <= 0) return []

	const depth = innerRadius > 0 ? radius - innerRadius : radius

	return slices.flatMap((slice) => {
		const text = percent(slice.share)

		const centroidRadius = pieCentroidRadius(radius, innerRadius, slice.share)

		const fits = segmentLabelFits(text.length, slice.share, centroidRadius, depth, TICK_CHAR_WIDTH)

		return fits ? [{ slice, text }] : []
	})
}

/**
 * A client point in the units that the pie draws in, which are the units that
 * the readout anchors in. It maps through an ancestor scale or zoom, as the
 * cartesian pointer does. A drawing with no layout size (jsdom) maps by the
 * offset alone.
 *
 * @internal
 */
function drawingPoint(svg: SVGSVGElement, clientX: number, clientY: number) {
	const drawing = { x: 0, y: 0, width: svg.clientWidth, height: svg.clientHeight }

	return toFrame(drawing, svg.getBoundingClientRect(), clientX, clientY)
}

/**
 * The slice that a node under the pointer belongs to, or `null` off the slices.
 * Each child of `wedges` is the group of one slice, in the order of `slices`,
 * and holds its hit wedge and its visible slice.
 *
 * @internal
 */
function sliceAt(
	wedges: SVGGElement | null,
	slices: PieSlice[],
	node: Element | null,
): PieSlice | null {
	const group = node?.closest(
		'[data-slot="chart-slice-hit"], [data-slot="chart-slice"]',
	)?.parentNode

	if (!wedges || !group || group.parentNode !== wedges) return null

	return slices[Array.prototype.indexOf.call(wedges.children, group)] ?? null
}

/** Shared shape for the static and animated slice renderers. @internal */
type SectorChartMarksProps = {
	slices: PieSlice[]
	paints: PlotPaint[]
	animate: boolean
	/** The pie center, which the sweep mask rotates about. */
	center: { x: number; y: number }
	/** The outer radius the sweep mask must cover. */
	radius: number
	/** The hole radius, which the morph of a legend toggle draws each frame with. */
	innerRadius: number
	/** The held selection, or `null`; unselected slices dim until an emphasis wins. */
	selected?: ReadonlySet<number> | null
	/** Per-slice texture-tile fill URLs, indexed like `paints`; a flat mode leaves the slot empty. */
	fills?: (string | undefined)[]
	/** Whether the `texture` prop is on, so tiles paint in every mode, not only forced-colors / print. */
	textureActive?: boolean
	/**
	 * How the tooltip opens: tracked on `'hover'`, pinned by a click on
	 * `'click'`. A pinning click gives each slice a pointer cursor and toggles the
	 * readout off on a second click of the same slice.
	 * @defaultValue 'hover'
	 */
	trigger?: ChartTooltipTrigger
	/**
	 * Reports a click on a slice by data index: the plumbing behind the pie's
	 * public `onCategoryClick`. Rides either trigger (after the `'click'`
	 * trigger's own pin/dismiss) and gives the slices a pointer cursor. A touch
	 * reports from its tap, and pins nothing. The press names the input.
	 */
	onIndexClick?: (index: number, press: ChartPress) => void
}

/**
 * The slice paths: clean fills with no separator stroke. The gap between
 * neighbors is geometric, cut into the arc angles by {@link pieSlices}. The
 * real surface behind the chart thus shows through it, with nothing painted to
 * mismatch a tinted or glass card. A gapless hit wedge behind each slice takes
 * the pointer across that channel, and splits it down the middle between the
 * two neighbors. A sweep across the gap therefore moves the hover index rather
 * than dropping the tooltip. A grouped bar chart holds its readout across the
 * gap between bars the same way. The visible slice, drawn over its wedge, still
 * wins the pointer on its own body and keeps the hover brightness.
 *
 * @remarks Under `animate` the disc wipes clockwise from the top. A mask
 * stroke thick enough to cover the whole disc draws itself (`pathLength`
 * 0 → 1). It is the same self-drawing reveal as the line chart. The pie sweeps
 * in along its angular axis the way a line draws along x. The slices themselves
 * stay static, so hover and dimming behave identically mid-reveal. A legend
 * toggle turns the slices to their new angles ({@link useSliceMorph}).
 * @internal
 */
export function SectorChartMarks({
	slices: target,
	paints,
	animate,
	center,
	radius,
	innerRadius,
	selected = null,
	fills,
	textureActive = false,
	trigger = 'hover',
	onIndexClick,
}: SectorChartMarksProps) {
	// The store, not a subscription: the slices write the hover and read the shown
	// index only in a click, so a pointer move does not render them.
	const hoverStore = useChartHoverStore()

	const { write, isTaken, release } = useChartHoverWriter()

	// The frame's series emphasis, the same channel the legend hover drives. A
	// hovered slice isolates itself and recedes the rest, as its legend chip does.
	const emphasis = useChartSeriesEmphasis()

	const { focusSeries: setSeriesFocus, targetMenu } = useChartActions()

	const sweepId = useId()

	const slices = useSliceMorph(
		target,
		{ cx: center.x, cy: center.y, radius, innerRadius, pad: MARK_GAP },
		animate,
	)

	// The sweep (`pathLength`) is no transform, so the reduced-motion config of
	// motion does not skip it. Under reduced motion the mask mounts whole.
	const still = usePrefersReducedMotion()

	// A first pie mounts its mask whole, and the CSS of its entry window sweeps it.
	const entry = useChartMarkEntry()

	const sweep = useRef<SVGCircleElement>(null)

	const click = trigger === 'click'

	const clickable = click || onIndexClick !== undefined

	// Whether the pointer is over the slices.
	const inside = useRef(false)

	// The slice groups, so the scroll rescue can name the slice under the pointer.
	const wedges = useRef<SVGGElement>(null)

	// The slice that the last press landed on, which a tap reports.
	const pressed = useRef<number | null>(null)

	// A touch activates from its tap, and a mouse or a pen from its click. A
	// touch reads nothing from the pie: it opens no readout and isolates no slice.
	const touch = useTouchTap((_x, _y, count) => {
		if (pressed.current !== null) onIndexClick?.(pressed.current, tapPress(count))
	})

	// A scroll slides the pie under a still pointer and fires no pointer event.
	// The rescue hides the readout and the isolation while the page moves. When
	// the page settles, it reads the slice under the pointer off the DOM, as the
	// map does. A pinned readout keeps its place, so the rescue runs under the
	// hover trigger only. A readout that the keyboard took stays.
	useHoverAcrossScroll(
		!click,
		() => {
			if (!inside.current || isTaken()) return

			release()

			setSeriesFocus(null)
		},
		(clientX, clientY) => {
			if (!inside.current || isTaken()) return

			const slice = sliceAt(wedges.current, slices, document.elementFromPoint(clientX, clientY))

			const svg = wedges.current?.ownerSVGElement

			if (slice === null || !svg) return

			write(slice.index, drawingPoint(svg, clientX, clientY))

			setSeriesFocus(slice.index)
		},
	)

	return (
		<g
			data-slot="chart-slices"
			// Leaving the pie clears the isolation whichever way the tooltip opens; the
			// hover-tracked readout clears with it, a click-pinned one stays put. A
			// touch opened neither, so its leave clears nothing.
			onPointerLeave={(event) => {
				if (event.pointerType === 'touch') return

				inside.current = false

				if (!click && isTaken()) return

				setSeriesFocus(null)

				if (!click) release()
			}}
		>
			{animate && (
				<mask id={sweepId}>
					{/* The circle's stroke starts at 3 o'clock; the group turns it to 12. */}
					<g transform={`rotate(-90 ${center.x} ${center.y})`}>
						<m.circle
							ref={sweep}
							data-slot="chart-slice-sweep"
							cx={center.x}
							cy={center.y}
							r={radius / 2}
							fill="none"
							stroke="#fff"
							strokeWidth={radius + 4}
							className={cn(entry === 'css' && k.entry.slice.sweep)}
							initial={mountsAtRest(entry, still) ? false : { pathLength: 0 }}
							animate={{ pathLength: 1 }}
							// The sweep runs backwards on a data change: the disc un-wipes to
							// nothing before the new pie sweeps in.
							variants={{ exit: () => handOffExit(sweep.current, SWEEP_EXIT) }}
							exit="exit"
							transition={SLICE_SWEEP}
						/>
					</g>
				</mask>
			)}

			<g ref={wedges} mask={animate ? `url(#${sweepId})` : undefined}>
				{slices.map((slice) => {
					const look = sliceFill(paints[slice.index], fills?.[slice.index], textureActive)

					// Anchor the readout at the pointer within the SVG; the click branch
					// toggles: a second click of the shown slice clears it. A click also
					// reports through `onIndexClick` on either trigger, after the toggle,
					// so one gesture drives both the readout and the consumer's activation.
					const at = (event: PointerEvent<SVGPathElement> | MouseEvent<SVGPathElement>) => {
						const svg = event.currentTarget.ownerSVGElement

						if (!svg) return

						write(slice.index, drawingPoint(svg, event.clientX, event.clientY))
					}

					const activate = (event: MouseEvent<SVGPathElement>) =>
						onIndexClick?.(slice.index, clickPress(event))

					// A mouse or a pen that points a slice isolates it either way the tooltip
					// opens; the hover trigger also tracks the readout onto it.
					const emphasize = () => setSeriesFocus(slice.index)

					// A right-click or a touch hold on a slice targets the menu at it.
					const onContextMenu = () => targetMenu(slice.index)

					// The slice that a touch press lands on, which its tap reports.
					const press = (event: PointerEvent<SVGPathElement>) => {
						pressed.current = slice.index

						touch.onPointerDown(event)
					}

					const handlers = click
						? {
								onContextMenu,
								onPointerDown: press,
								onPointerUp: touch.onPointerUp,
								onPointerCancel: touch.onPointerCancel,
								onPointerMove: touch.onPointerMove,
								onTouchEnd: touch.onTouchEnd,
								// A tap only activates. Its click is canceled, so it does not pin
								// the readout.
								onClick: (event: MouseEvent<SVGPathElement>) => {
									if (touch.fromTouch(event)) return

									if (hoverStore.get().index === slice.index) write(null, null)
									else at(event)

									activate(event)
								},
								onPointerEnter: (event: PointerEvent<SVGPathElement>) => {
									if (event.pointerType !== 'touch') emphasize()
								},
							}
						: {
								onContextMenu,
								...(onIndexClick && {
									onPointerDown: press,
									onPointerUp: touch.onPointerUp,
									onPointerCancel: touch.onPointerCancel,
									onClick: (event: MouseEvent<SVGPathElement>) => {
										if (!touch.fromTouch(event)) activate(event)
									},
									onTouchEnd: touch.onTouchEnd,
								}),
								onPointerEnter: (event: PointerEvent<SVGPathElement>) => {
									if (event.pointerType === 'touch') return

									inside.current = true

									write(slice.index, slice.centroid)

									emphasize()
								},
								onPointerMove: (event: PointerEvent<SVGPathElement>) => {
									touch.onPointerMove(event)

									if (event.pointerType !== 'touch') at(event)
								},
							}

					return (
						<g key={slice.index} className={sliceGroupClass(emphasis, slice.index, selected)}>
							{/* The gapless wedge sits behind the visible slice and takes the
							    pointer only where the slice recedes: its half of each channel.
							    A sweep across the gap therefore keeps the tooltip instead of
							    dropping it onto the bare surface. The visible slice, drawn over it,
							    wins the pointer on its own body and isolates itself on hover. */}
							<path
								data-slot="chart-slice-hit"
								d={slice.hit}
								fill="none"
								pointerEvents="all"
								className={cn(clickable && 'cursor-pointer')}
								{...handlers}
							/>

							<path
								data-slot="chart-slice"
								d={slice.d}
								{...look}
								className={cn(look.className, clickable && 'cursor-pointer')}
								{...handlers}
							/>
						</g>
					)
				})}
			</g>
		</g>
	)
}
