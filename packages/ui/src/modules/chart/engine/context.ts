'use client'

import { useSyncExternalStore } from 'react'
import { createContext } from '../../../core/create-context'
import type { Vec } from '../../../plot/coords'
import type { ChartPress } from '../../../plot/press'
import type { FrameReserve } from '../../../plot/use-plot-frame'
import type { ValueStore } from '../../../utilities/emitter'
import type { ChartTier } from './chart-tier'

/**
 * The hover a chart's hit layer writes and the frame's overlays read. It holds
 * the pointed category (or slice) index for snapping. It also holds the precise
 * pointer point the tooltip tracks.
 *
 * @internal
 */
export type ChartHoverState = {
	/** The hovered category index, or `null` when the pointer is away. */
	index: number | null
	/** The pointer's exact frame coordinates while hovering, `null` at rest. */
	point: Vec | null
	/** Whether the pointer sits on a data mark: the tooltip's gate; the crosshair ignores it. */
	onData: boolean
	/**
	 * The mark that the pointer reads. It is `null` for a readout that the keyboard
	 * cursor holds, and at rest.
	 */
	mark: ChartMarkRef | null
}

/**
 * Moves the hover, or clears it with `null`s; `onData` defaults to on-mark. A
 * pointer also gives the `mark` that it reads.
 *
 * @internal
 */
type ChartHoverSet = (
	index: number | null,
	point: Vec | null,
	onData?: boolean,
	mark?: ChartMarkRef | null,
) => void

/**
 * The store that holds a chart's hover. The frame makes one for its mount and
 * never renders again for a pointer move. Only the readers that subscribe
 * through {@link useChartHover} render again, and the store identity stays the
 * same for the life of the frame.
 *
 * @internal
 */
export type ChartHoverStore = Omit<ValueStore<ChartHoverState>, 'set'> & { set: ChartHoverSet }

export const [ChartHoverContext, useChartHoverStore] = createContext<ChartHoverStore>('ChartHover')

/**
 * Reads the chart hover. The reader renders again on each hover change, and the
 * frame around it does not. A writer reads the store instead
 * ({@link useChartHoverStore}), so a pointer move does not render it.
 *
 * @internal
 */
export function useChartHover(): ChartHoverState {
	const store = useChartHoverStore()

	return useSyncExternalStore(store.subscribe, store.get, store.get)
}

/**
 * A reference to one drawn mark: its series index, and the datum within that
 * series. A bar's or point's position is the datum. `null` names the whole series, which is what a
 * line, an area, and legend or keyboard emphasis all point at.
 *
 * @internal
 */
export type ChartMarkRef = { series: number; datum: number | null }

/**
 * What the pointer emphasizes in the plot: a set of marks and reference rules,
 * by the index of each rule in the `references` prop. One bar, disc, or wash is
 * a set of one mark. Each line and each rule in reach joins the set, and a line
 * joins as its whole series. Every mark and every rule outside the set
 * recedes. `null`, never an empty set, stands for no emphasis.
 *
 * @internal
 */
export type ChartTarget = {
	marks: readonly ChartMarkRef[]
	rules: readonly number[]
	/**
	 * Whether the set reads the data: it holds a mark or a category rule, so
	 * the readout of the category shows. A set of value rules alone shows their
	 * own tooltip instead.
	 */
	data: boolean
}

/** The target of one mark, or `null` for no mark. @internal */
export function markTarget(mark: ChartMarkRef | null): ChartTarget | null {
	return mark === null ? null : { marks: [mark], rules: [], data: true }
}

/**
 * The one mark that a target holds alone, or `null` for any other target. The
 * hit test of a chart keeps a held disc sticky with it, and a click reports it.
 *
 * @internal
 */
export function targetMark(target: ChartTarget | null): ChartMarkRef | null {
	return target !== null && target.marks.length === 1 && target.rules.length === 0
		? (target.marks[0] as ChartMarkRef)
		: null
}

/** Whether two targets hold the same marks and rules, in the same order. @internal */
export function sameTarget(a: ChartTarget | null, b: ChartTarget | null): boolean {
	if (a === b) return true

	if (a === null || b === null) return false

	return (
		a.data === b.data &&
		a.marks.length === b.marks.length &&
		a.rules.length === b.rules.length &&
		a.marks.every((mark, i) => sameMark(mark, b.marks[i] ?? null)) &&
		a.rules.every((rule, i) => rule === b.rules[i])
	)
}

/**
 * Whether `mark` lights the given series, and datum, when one is checked. A
 * whole-series emphasis (`datum: null`) lights every datum in its series, while
 * a datum emphasis lights only its own. A group-level query passes no `datum`
 * and reads the series alone. @internal
 */
function markLights(mark: ChartMarkRef, series: number, datum: number | null | undefined): boolean {
	if (mark.series !== series) return false

	return datum === undefined || mark.datum === null || mark.datum === datum
}

/**
 * The one mark emphasis every cartesian and point chart shares: the marks the
 * pointer emphasizes (a bar, a disc, or each line in reach). Else it is the
 * series the legend or keyboard picks, receding all the others behind it. Its
 * own context, so the marks re-render only when the emphasized marks change: a
 * discrete crossing. They never re-render on the per-pixel pointer movement the
 * hover context carries. The frame holds the marks as children, so its own
 * hover state never reaches them.
 *
 * The pointed marks win over a still-held legend / keyboard one, the way the
 * reference emphasis resolves the pointer over the keyboard. A datum reference
 * (`datum` set) lights one mark; a series reference (`datum: null`, such as a
 * line or the coarse legend emphasis) lights the whole series.
 *
 * @internal
 */
export type ChartMarkEmphasis = {
	/**
	 * The emphasized marks (the pointer's, else the legend / keyboard series),
	 * or `null` when no mark is emphasized.
	 */
	marks: readonly ChartMarkRef[] | null
	/**
	 * Whether a mark reads at full strength: nothing emphasized, or this is the
	 * emphasized series (and datum, when one is checked). A renderer dims a mark
	 * where this returns `false`. Omit `datum` for a whole-series group.
	 */
	lit: (series: number, datum?: number | null) => boolean
}

export const [ChartMarkEmphasisContext, useChartMarkEmphasis] =
	createContext<ChartMarkEmphasis>('ChartMarkEmphasis')

/**
 * The {@link ChartMarkEmphasis} as a store, for a reader of one mark. The frame
 * publishes each new emphasis to it after the commit that makes it. A mark that
 * reads its own lit state through {@link useChartMarkLit} renders again only
 * when that state flips, not on each emphasis change. The context value keeps
 * its identity, so the context renders no reader.
 *
 * @internal
 */
export type ChartMarkEmphasisStore = ValueStore<ChartMarkEmphasis>

export const [ChartMarkEmphasisStoreContext, useChartMarkEmphasisStore] =
	createContext<ChartMarkEmphasisStore>('ChartMarkEmphasisStore')

/**
 * Whether one mark reads at full strength ({@link ChartMarkEmphasis.lit}). The
 * reader renders again only when the answer flips. A chart of many marks reads
 * this in each mark, so an emphasis change renders only the marks that dim or
 * light up.
 *
 * @param series - The own index of the series of the mark.
 * @param datum - The index of the mark in its series.
 * @internal
 */
export function useChartMarkLit(series: number, datum: number): boolean {
	const store = useChartMarkEmphasisStore()

	const read = () => store.get().lit(series, datum)

	return useSyncExternalStore(store.subscribe, read, read)
}

/**
 * The keys of a held selection, for a chart whose selection does not key on the
 * hover index. An example is a scatter, whose points share an x column. A key
 * names one data point. Absent, a mark keys on its datum, and a keyboard stop on
 * its hover index.
 *
 * @internal
 */
export type ChartSelectionKey = {
	/** The key of the mark at `datum` of `series`, or `null` for a mark that no selection holds. */
	mark: (series: number, datum: number) => number | null
	/** The key of the point at a keyboard stop, or `null` for a stop on no point. */
	stop: (index: number, series: number | null, stop: number) => number | null
}

/**
 * The mark that a context menu targets: its hover index, or on a scatter its row
 * in `data` and its series.
 *
 * @internal
 */
export type ChartMenuMark = { index: number; series: number | null }

/**
 * Whether a datum sits in the held selection. A group-level query passes no
 * `datum`, and a selection never dims a whole series. An empty selection holds
 * nothing, so each datum reads lit. @internal
 */
function selectionLights(
	selected: ReadonlySet<number> | null,
	series: number,
	datum: number | null | undefined,
	key: ChartSelectionKey['mark'] | undefined,
): boolean {
	if (selected === null || selected.size === 0 || datum == null) return true

	const at = key ? key(series, datum) : datum

	return at !== null && selected.has(at)
}

/**
 * Resolves the shared {@link ChartMarkEmphasis}. The pointed marks take the
 * emphasis, unless a selection is held. The legend or keyboard series
 * lifts to a whole-series reference, and the held selection lights only its own
 * data. Else nothing is emphasized, and every mark reads lit. The frame builds
 * it from its own pointer state and the emphasis and selection that its chart
 * passes down.
 *
 * @param pointed - The marks that the pointer emphasizes, or `null` where it
 * emphasizes no mark.
 * @param selected - The keys of the held selection, or `null`: the data
 * indices of a category selection, or the keys that `key` gives.
 * @param key - The key of a mark in `selected`. Absent, a mark keys on its datum.
 * @internal
 */
export function chartMarkEmphasis(
	pointed: readonly ChartMarkRef[] | null,
	legendSeries: number | null,
	selected: ReadonlySet<number> | null = null,
	key?: ChartSelectionKey['mark'],
): ChartMarkEmphasis {
	const held = legendSeries !== null ? [{ series: legendSeries, datum: null }] : null

	const marks = pointed ?? held

	// A held selection is the stable picture, so the pointer never re-lights marks
	// while one is held. The tooltip still reads the pointed marks.
	const holding = selected !== null && selected.size > 0

	const lights = (list: readonly ChartMarkRef[], series: number, datum?: number | null) =>
		list.some((mark) => markLights(mark, series, datum))

	const lit = (series: number, datum?: number | null) => {
		if (pointed !== null && !holding) return lights(pointed, series, datum)

		if (held !== null && !lights(held, series, datum)) return false

		return selectionLights(selected, series, datum, key)
	}

	return { marks, lit }
}

/** Whether two mark references coincide, so a redundant pointed write can bail. @internal */
export function sameMark(a: ChartMarkRef | null, b: ChartMarkRef | null): boolean {
	return a === b || (a !== null && b !== null && a.series === b.series && a.datum === b.datum)
}

/**
 * The reference emphasis shared between a chart's reference layer and its
 * marks. The rules that the pointer emphasizes, a rule that its legend chip
 * points at, or the rule that the keyboard cursor roves onto: each recedes the
 * rules outside it. Its own context, so a rule's hover reaches only the marks
 * and the rules that read it.
 *
 * @internal
 */
export type ChartEmphasis = {
	/**
	 * The keyboard-focused reference line's index, or `null`: the rule the arrow
	 * cursor parks on, so it reads as chosen while the marks recede. Its tooltip
	 * opens.
	 */
	activeReference: number | null
	/**
	 * What the pointer emphasizes in the plot, or `null`. The hit layer resolves
	 * it ({@link ChartActions.point}). Where it holds value rules alone, the
	 * tooltip of its first rule opens and reads each of its rules.
	 */
	pointed: ChartTarget | null
	/**
	 * The rules that the emphasis rests on: the rules that the pointer
	 * emphasizes, else the rule of a pointed legend chip, else the rule under
	 * the keyboard cursor. Each rule outside them recedes. `null` when no rule
	 * emphasis holds. The pointer wins over a still-held keyboard focus, and an
	 * empty list, as for a pointer on a line alone, recedes every rule.
	 */
	emphasizedReferences: readonly number[] | null
	/**
	 * Whether the data marks recede as a whole behind the rules: the emphasis
	 * holds rules and no mark. Where the pointer emphasizes marks, each mark
	 * outside them recedes through {@link ChartMarkEmphasis} instead.
	 */
	marksRecede: boolean
}

export const [ChartEmphasisContext, useChartEmphasis] =
	createContext<ChartEmphasis>('ChartEmphasis')

/** The first and the last index of a range of categories. @internal */
export type ChartRangeSpan = { first: number; last: number }

/**
 * The range that the reader draws over the categories, or `null` with none. The
 * band and its label read it, so a drag renders them and the marks that recede.
 *
 * @internal
 */
export const [ChartRangeContext, useChartRangeSpan] = createContext<ChartRangeSpan | null>(
	'ChartRange',
)

/**
 * The stable setters of the range that a drag or the keyboard draws.
 *
 * @internal
 */
export type ChartRangeActions = {
	/** Whether a range runs. The pointer then reads no mark. */
	running: () => boolean
	/** Starts a range at a category. */
	start: (index: number) => void
	/** Moves the free end of the range to a category, and returns the range, or `null` with none. */
	extend: (index: number) => ChartRangeSpan | null
	/** Ends the range, and reports its categories. With no range, it reports nothing. */
	end: (press: ChartPress) => void
	/** Ends the range with no report. */
	drop: () => void
}

/**
 * The stable setters of the frame. Each keeps its identity, so a writer does
 * not render again when the state it writes changes. A reader of the state
 * renders, not the writer.
 *
 * @internal
 */
export type ChartActions = {
	/**
	 * Sets what the pointer emphasizes in the plot (`null` clears it). The hit
	 * layer writes it from one hit test, so a crossing from target to target
	 * renders the readers of {@link ChartMarkEmphasis} and
	 * {@link ChartEmphasis}, not the hit layer.
	 */
	point: (target: ChartTarget | null) => void
	/**
	 * Sets the pointed reference: the index of the rule that the legend chip of
	 * the rule points at (`null` clears it).
	 */
	pointReference: (index: number | null) => void
	/**
	 * Sets the series emphasis: the series that a legend entry or a keyboard
	 * cursor points at (`null` clears it). The frame owns the
	 * emphasis, so a legend hover renders the frame and the readers of the
	 * emphasis, not the chart body.
	 */
	focusSeries: (index: number | null) => void
	/**
	 * Sets the mark that the context menu targets, from its hover index and its
	 * reference. A hit layer writes it from the point of a `contextmenu` event on a
	 * mark, after the frame dropped the target of the last menu.
	 */
	targetMenu: (index: number | null, mark: ChartMarkRef | null) => void
	/** Takes the emphasis for the pointer. Each event of a mouse or a pen that moves the emphasis calls it. */
	takePointer: () => void
	/**
	 * Whether the keyboard cursor holds the emphasis: a key moved it after the last
	 * event of the pointer. A read with no event, such as after a scroll, then
	 * leaves the emphasis and the readout. The cursor can rest on a rule, where the
	 * hover holds no point, so the hover does not tell it.
	 */
	keyHolds: () => boolean
	/** The setters of the range that the reader draws. */
	range: ChartRangeActions
}

export const [ChartActionsContext, useChartActions] = createContext<ChartActions>('ChartActions')

/**
 * The series emphasis that the frame resolves: the pointed series while the
 * chart can emphasize it, else `null`. A hidden series cannot hold the
 * emphasis. The marks of a chart that does not read {@link ChartMarkEmphasis},
 * such as the pie, read it here.
 *
 * @internal
 */
export const [ChartSeriesEmphasisContext, useChartSeriesEmphasis] = createContext<number | null>(
	'ChartSeriesEmphasis',
)

/**
 * Whether the chart is rendering inside the fullscreen dialog. The chart the
 * menu re-mounts there is a live, interactive copy, so {@link ChartContextMenu}
 * reads this and renders its children bare. The enlarged chart is a child of
 * the menu, never another menu host, which would recurse. Default `false` for a
 * chart in the page.
 *
 * `SectorChart` and `HeatmapChart` read it for a different reason: a chart
 * whose default ratio fits its content takes the ratio of the dialog
 * (`chartAspectRatio`).
 *
 * @internal
 */
export const [ChartFullscreenContext, useChartFullscreen] = createContext<boolean>(
	'ChartFullscreen',
	{ default: false },
)

/**
 * The frame's resolved {@link ChartTier}, published so the interactive layers
 * stand themselves down at spark. The hit areas and crosshair unmount, the
 * value labels drop, and the reference rules shed their hover rendering. No
 * chart gates each of them at its call site. One half of the
 * frame's spark posture; the other is the pointer veto `k.drawing` lays over
 * the drawing itself.
 *
 * @internal
 */
export const [ChartTierContext, useChartTier] = createContext<ChartTier>('ChartTier')

/**
 * The width of the chart, in px, from which a stacked legend takes two rows,
 * while the frame has no width (`ChartFrameBox.legendWidth`). The legend
 * gives its rows and its cut at each width of the chart from it, until its
 * first fit. It is `undefined` once the frame has a width, and outside a
 * frame.
 *
 * @internal
 */
export const [ChartLegendWidthContext, useChartLegendWidth] = createContext<number | undefined>(
	'ChartLegendWidth',
	{ default: undefined },
)

/**
 * How the plot box of the frame reserves its height from its width
 * (`ChartFrameBox.reserve`). A side panel beside a `content` reserve gives the
 * chart body the height of that fit, so the body can be a size container. It
 * is `null` when the box reserves no height from its width, and outside a
 * frame.
 *
 * @internal
 */
export const [ChartPlotReserveContext, useChartPlotReserve] = createContext<FrameReserve | null>(
	'ChartPlotReserve',
	{ default: null },
)
