'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ComponentProps, ReactNode, RefObject } from 'react'
import { memo, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../../../components/button'
import { IconButton } from '../../../../components/icon-button'
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/popover'
import { Text } from '../../../../components/text'
import { ariaAttr } from '../../../../core/aria-attr'
import { cn } from '../../../../core/cn'
import { dataAttr } from '../../../../core/data-attr'
import { useReportedChange } from '../../../../hooks/use-reported-change'
import { useScrollRegion } from '../../../../hooks/use-scroll-region'
import { useStableEvent } from '../../../../hooks/use-stable-event'
import { LEGEND_TOUCH_ROWS, LegendSwitch } from '../../../../plot/legend/legend-switch'
import type { ChartLegendPlacement } from '../../../../plot/legend/schema'
import type { LegendEmphasis } from '../../../../plot/legend/use-legend-emphasis'
import { useLegendEmphasis } from '../../../../plot/legend/use-legend-emphasis'
import { useLegendToolbar } from '../../../../plot/legend/use-legend-toolbar'
import { plotMessages } from '../../../../plot/messages'
import type { FloatingPlacement } from '../../../../primitives/floating/floating-middleware'
import { focusDropped } from '../../../../primitives/focus/focus-dropped'
import { focusFromInput } from '../../../../primitives/focus/focus-from-input'
import { useIntl } from '../../../../primitives/intl/context'
import { k } from '../../../../recipes/kata/chart'
import type { Orientation } from '../../../../types/orientation'
import { observeResizeBeforePaint } from '../../../../utilities/observe-resize-before-paint'
import { chartMessages } from '../chart-messages'
import { useChartActions, useChartLegendWidth, useChartPlotReserve } from '../context'
import type { LegendColumns } from './fit'
import {
	LEGEND_MAX_COLUMNS,
	legendColumns,
	packLegendRow,
	sameColumns,
	visibleLegendCount,
} from './fit'
import type { LegendBeforeFit } from './fit-rules'
import {
	NAME_MAX_WIDTH,
	PANEL_MAX_WIDTH,
	contentBodyRules,
	legendBeforeFit,
	twoColumnsFrom,
} from './fit-rules'
import type { ChartLegendSwatchKey } from './legend-swatch'
import { ChartLegendSwatch } from './legend-swatch'

/** Entries per page once a side panel's switches would clip vertically. @internal */
const PAGE_SIZE = 5

/**
 * The cap of a legend. `rows` caps a wrapping row, and `column` fits a column
 * to the height of its panel while CSS lays the column out as a grid. A
 * `beside` panel has both, because it wraps under the plot below `@sm`. A
 * legend with neither has no cap. @internal
 */
type LegendCap = { rows?: number; column: boolean }

/**
 * The rows of a `beside` panel below `@sm`, where it wraps under the plot. The
 * row adds its height to the chart, and takes none from the plot, so it takes
 * the most rows that a stacked band takes, at each tier. @internal
 */
const BESIDE_WRAP_ROWS = 2

/**
 * Whether CSS lays out the controls of `ghost` as the grid of a column, and not
 * as a wrapping row. The fit reads the layout that the container query gives,
 * so the breakpoint has one home, in the classes. @internal
 */
function isColumnGrid(ghost: HTMLElement): boolean {
	return getComputedStyle(ghost).display === 'grid'
}

/**
 * The width of a switch with its whole name, also where the panel truncates
 * the name, with its fraction ({@link layoutWidth}). A range reads the extent
 * of the whole name, and the scale of an ancestor, such as of a dialog that
 * opens, divides out.
 *
 * @internal
 */
function fullSwitchWidth(control: HTMLElement): number {
	const width = layoutWidth(control)

	const label = control.querySelector<HTMLElement>('.truncate')

	if (!label) return width

	const range = document.createRange()

	range.selectNodeContents(label)

	const scale = control.getBoundingClientRect().width / width || 1

	return width - layoutWidth(label) + range.getBoundingClientRect().width / scale
}

/**
 * The grid of the column controls in `ghost` in the height of the panel that
 * holds it ({@link legendColumns}). Each control has the height of the first,
 * and the gap of the ghost sets the pitch of the rows. A second column opens
 * only where two columns of the widest switch fit the panel
 * ({@link twoColumnsFrom}), so a column never truncates a name that one column
 * shows whole. The fit reads each size with its fraction, as the rules of the
 * server read the table of text widths (`fit-rules.ts`). The two
 * grids thus agree.
 *
 * @internal
 */
function columnFit(ghost: HTMLElement): LegendColumns {
	const controls = [...ghost.querySelectorAll<HTMLElement>('button')]

	const details = [...ghost.querySelectorAll<HTMLElement>('[data-slot="chart-legend-detail"]')]

	const style = getComputedStyle(ghost)

	const rowGap = Number.parseFloat(style.rowGap) || 0

	const columnGap = Number.parseFloat(style.columnGap) || 0

	// The body has the width of the content box of the chart, which the query of
	// the server reads (`fit-rules.ts`). The chart can have padding.
	const body = ghost.closest<HTMLElement>('[data-slot="chart-body"]')

	const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

	const widest = Math.max(0, ...controls.map(fullSwitchWidth))

	const share = Math.max(0, ...details.map(layoutWidth))

	const maxColumns =
		body && layoutWidth(body) >= twoColumnsFrom(widest, share, columnGap, rem)
			? LEGEND_MAX_COLUMNS
			: 1

	const panel = ghost.parentElement

	return legendColumns(
		controls.length,
		panel ? layoutHeight(panel) : 0,
		controls[0] ? layoutHeight(controls[0]) : 0,
		rowGap,
		maxColumns,
	)
}

/**
 * The width of the layout box of `el`, in px, with its fraction, and before a
 * transform. `offsetWidth` rounds to whole px, and `getBoundingClientRect`
 * reads the transform of an ancestor, such as the scale of a dialog that opens.
 * The computed width keeps six digits, so it rounds to the 1/64 px of the
 * layout again. Below 10000 px, that gives the width of the layout exactly.
 *
 * @internal
 */
function layoutWidth(el: HTMLElement): number {
	return Math.round((Number.parseFloat(getComputedStyle(el).width) || 0) * 64) / 64
}

/** The height of the layout box of `el`, as {@link layoutWidth} reads the width. @internal */
function layoutHeight(el: HTMLElement): number {
	return Math.round((Number.parseFloat(getComputedStyle(el).height) || 0) * 64) / 64
}

/**
 * How many of the controls in the ghost row fit within `maxRows` rows. It
 * reads the width of each control and of the row, and packs the controls as
 * the row wraps them ({@link packLegendRow}). The server cuts the row before
 * the measure from the same packing, so the two cuts agree.
 *
 * @internal
 */
function rowFit(ghost: HTMLElement, maxRows: number): number {
	const widths = [...ghost.querySelectorAll<HTMLElement>('button')].map(layoutWidth)

	const containerWidth = layoutWidth(ghost)

	return visibleLegendCount(packLegendRow(widths, containerWidth), maxRows, containerWidth)
}

/**
 * The layout that a fit gives: the grid of the switches that show, and whether
 * CSS lays them out as the grid of a column (`grid`) or as a wrapping row.
 * @internal
 */
type LegendLayout = LegendColumns & { grid: boolean; fitted: boolean }

/** Whether two fits give the same layout. @internal */
function sameLayout(a: LegendLayout, b: LegendLayout): boolean {
	return sameColumns(a, b) && a.grid === b.grid && a.fitted === b.fitted
}

/**
 * How many of a stacked band's controls fit within `maxRows` rows, or how many
 * of a column's controls fit the height of its panel, before the rest collapse
 * into a `+N` chip. Measures an invisible ghost that always holds every control. The cut is therefore exact, and never flashes on resize
 * the way a measure-then-cut of the visible row would. It reads the width of
 * each control, packs them as the row wraps them ({@link packLegendRow}), and
 * cuts them through {@link visibleLegendCount}.
 * A column reads the height of a control and the height of its panel, and
 * fills one or more columns through {@link legendColumns}. A resize of the panel fits again,
 * because the plot beside it sets that height. Below `@sm`, CSS lays the
 * column out as a wrapping row, and the fit packs it as a band. Returns the full `count` when
 * nothing caps (no ghost, no measurement), so an uncapped or paged legend pays
 * nothing.
 *
 * A new cut can unmount the control that holds the focus: a switch folds into
 * the `+N` chip, or the chip goes when every control fits. The focus would then
 * fall to the document body. The hook keeps the focused control of the row
 * before each cut. After the commit, when that control is gone, it moves the
 * focus back into the row ({@link findReseatTarget}) and calls `onFocusLost`.
 * An inert legend whose entries all fit has no control, so there the focus of
 * the chip goes with the chip.
 *
 * @param list - The series switches in render order. A change of their labels
 * measures again.
 * @param row - The visible row, whose focus a cut can drop.
 * @param onFocusLost - Runs after the focus moves back into the row.
 * @returns The ref of the ghost, the switches that show, the switches that
 * the `+N` chip holds, the rows of each column of a column legend, and
 * whether CSS lays the controls out as the grid of a column.
 * @internal
 */
function useLegendFit(
	list: ChartLegendItem[],
	{ rows, column }: LegendCap,
	row: RefObject<HTMLDivElement | null>,
	onFocusLost: () => void,
) {
	const ghostRef = useRef<HTMLDivElement>(null)

	const labels = list.map((item) => item.label).join('\u0000')

	const count = list.length

	const capped = rows !== undefined || column

	const [visible, setVisible] = useState<LegendLayout>({
		rows: count,
		columns: 1,
		shown: count,
		grid: column,
		fitted: false,
	})

	const reseat = useStableEvent(() => {
		focusFromInput(findReseatTarget(row.current))

		onFocusLost()
	})

	// The control of the row that held the focus when the last cut was set, and
	// that cut.
	const held = useRef<{ control: Element; cut: number } | null>(null)

	// The cut commits before this effect runs, so a control that it unmounted is
	// disconnected here, and the focus is on the body.
	useLayoutEffect(() => {
		if (held.current?.cut !== visible.shown) return

		const { control } = held.current

		held.current = null

		if (control.isConnected) return

		if (focusDropped()) reseat()
	}, [visible, reseat])

	// A layout effect, so the first cut lands before paint: the visible row never
	// flashes its full height then collapses. The ghost holds every control at all
	// times, so the observer refits on resize from a stable measurement rather than
	// the already-cut visible row, which could never reveal that a widened box now
	// fits more. A resize alone can miss an added entry that lands on an existing
	// row without growing the ghost, or a relabel that keeps the ghost's box but
	// moves the wraps. Either one changes `labels`, and the fit measures again.
	useLayoutEffect(() => {
		const ghost = ghostRef.current

		// No labels means no controls, so there is nothing to measure.
		if (!ghost || !capped || labels === '') return

		const holdFocus = (cut: number) => {
			const active = document.activeElement

			held.current =
				active !== null && row.current?.contains(active) ? { control: active, cut } : null
		}

		const fit = (): LegendLayout => {
			if (column && isColumnGrid(ghost)) return { ...columnFit(ghost), grid: true, fitted: true }

			const shown = rows === undefined ? count : rowFit(ghost, rows)

			return { rows: shown, columns: 1, shown, grid: false, fitted: true }
		}

		let layout = fit()

		holdFocus(layout.shown)

		setVisible((prev) => (sameLayout(prev, layout) ? prev : layout))

		// A resize commits the cut before the paint, so the frame that narrows the box does
		// not wrap the row past `maxRows`. A column watches its panel, whose height
		// the plot sets. The panel also changes its size when the container query
		// moves the column between the grid and the row.
		const observed = column ? ghost.parentElement : ghost

		if (!observed) return

		return observeResizeBeforePaint(observed, () => {
			const next = fit()

			if (sameLayout(next, layout)) return

			layout = next

			return () => {
				holdFocus(next.shown)

				setVisible(next)
			}
		})
	}, [labels, count, capped, rows, column, row])

	// Never exceed the real count: a stale larger measurement (a control removed
	// between renders) can't over-slice the list.
	const cut = capped ? Math.min(visible.shown, count) : count

	return {
		ghostRef,
		shown: list.slice(0, cut),
		overflow: list.slice(cut),
		rows: visible.rows,
		columns: visible.columns,
		grid: visible.grid,
		fitted: visible.fitted,
	}
}

/** The series switches of a row, in render order. @internal */
const ROW_CONTROLS = 'button[data-slot="chart-legend-item"]'

/** The controls that show more entries, which an inert legend keeps live. @internal */
const REVEAL_CONTROLS =
	'button[data-slot="chart-legend-page"], button[data-slot="chart-legend-more"]'

/** Each control of a legend, which the arrow keys move between. @internal */
const LEGEND_CONTROLS = `${ROW_CONTROLS}, button[data-slot="chart-legend-reference"], ${REVEAL_CONTROLS}`

/**
 * The side that the tooltip of a truncated name opens on, by the placement of
 * the legend. A row opens it above the entry. A side panel lists its entries
 * in a column, so it opens the tooltip to the side, clear of the entries above
 * and below. Beside the plot, that side faces the plot. Where a narrow chart
 * puts the panel under the plot, the tooltip flips if the side has no room.
 * @internal
 */
const REVEAL_PLACEMENT: Record<ChartLegendPlacement, FloatingPlacement> = {
	top: 'top',
	bottom: 'top',
	left: 'right',
	right: 'left',
}

/** The stable empty set a legend without a reference toggle reads for its off chips. @internal */
const EMPTY_HIDDEN: ReadonlySet<number> = new Set()

/** Props for {@link ChartLegendEntry}. @internal */
type ChartLegendEntryProps = ChartLegendItem & {
	/** The series is toggled off: strike the label and dim the swatch. */
	off: boolean
	/** Panel layout: the entry stretches full-width and left-justifies its content. */
	panel: boolean
	/**
	 * The panel and the plot are one group, as the panel of a pie is
	 * ({@link ChartLegendProps.beside}). The entry takes the panel layout only
	 * from `@sm`. Its names take the cap of {@link NAME_MAX_WIDTH}.
	 */
	beside: boolean
	/** The `texture` prop is on, so the square swatch hatches in every mode. */
	texture: boolean
	/** The texts whose width the readout holds ({@link ChartLegendProps.detailRoom}). */
	detailRoom?: string[]
	/** The side that the tooltip of a truncated name opens on. */
	revealPlacement: FloatingPlacement
	/** Toggles this entry's series on or off. */
	onToggle: (index: number) => void
	/** The legend's shared pointer and focus emphasis. */
	emphasis: LegendEmphasis<number>
	/**
	 * Renders for measurement only. It is the invisible ghost row a capped band
	 * packs against. It carries a distinct `chart-legend-ghost` slot, so it never
	 * double-counts with the interactive row. It has no reveal tooltip, but the same
	 * box, so its width is the entry's own.
	 * @defaultValue false
	 */
	ghost?: boolean
	/** The entry is a static key: it takes no press, no emphasis, and no focus. */
	inert: boolean
}

/**
 * One legend entry: a series {@link LegendSwitch} keyed by the swatch that
 * mirrors its marks. A panel entry stretches to the rail, so every row aligns
 * its swatch to the same edge.
 *
 * @remarks
 * Every entry is a switch, a lone series included. Toggling the only one off
 * empties the chart by design. The legend is forced on for a lone series, so it
 * holds the switch that brings the series back. Emphasis then has no sibling marks to
 * dim, so it does nothing.
 *
 * The entry takes the fields of its item as props. Each body run of a chart
 * makes new items, so a new item with the same content renders nothing.
 * @internal
 */
const ChartLegendEntry = memo(function ChartLegendEntry({
	off,
	panel,
	beside,
	texture,
	detailRoom,
	revealPlacement,
	onToggle,
	emphasis,
	ghost = false,
	inert,
	...item
}: ChartLegendEntryProps) {
	return (
		<LegendSwitch
			slot={ghost ? 'chart-legend-ghost' : 'chart-legend-item'}
			off={off}
			label={item.label}
			ghost={ghost}
			inert={inert}
			className={cn(
				panel && 'min-w-0',
				panel && (beside ? '@sm:w-full @sm:justify-start' : 'w-full justify-start'),
			)}
			// A panel entry stretches to the column, and the name takes the room that
			// the readout leaves. The names thus share one start edge and the
			// readouts one end edge. A long name truncates, and the readout stays.
			labelClassName={cn(k.legend.exact, panel && 'flex-1', beside && NAME_MAX_WIDTH)}
			revealPlacement={revealPlacement}
			keys={<ChartLegendSwatch {...item} active={texture} />}
			detail={item.detail && <ChartLegendDetail text={item.detail} room={detailRoom} />}
			onToggle={() => onToggle(item.index)}
			emphasis={emphasis.bind(item.index)}
		/>
	)
})

/** Props for {@link ChartLegendDetail}. @internal */
type ChartLegendDetailProps = {
	/** The readout to show. */
	text: string
	/** The texts whose width the readout holds. */
	room?: string[]
}

/**
 * The readout of an entry. Each text of `room` sits in the same grid cell as
 * the readout, hidden. The box thus holds the widest text, and a new readout
 * does not change the width of the entry. The readout aligns to the end of the
 * box, so the readouts of a column share one end edge. The width comes from the
 * markup, so the server render paints the same box. The readout draws at the
 * precision of the font, so the table of text widths gives its width.
 * @internal
 */
function ChartLegendDetail({ text, room = [] }: ChartLegendDetailProps) {
	return (
		<Text
			as="span"
			tone="muted"
			size="sm"
			data-slot="chart-legend-detail"
			className={cn(
				'inline-grid shrink-0 justify-items-end text-end leading-tight tabular-nums',
				k.legend.exact,
			)}
		>
			<span className="col-start-1 row-start-1">{text}</span>

			{room.map((fit) => (
				<span key={fit} aria-hidden className="invisible col-start-1 row-start-1">
					{fit}
				</span>
			))}
		</Text>
	)
}

/** Props for {@link ChartLegendOverflowSwitch}. @internal */
type ChartLegendOverflowSwitchProps = Omit<
	ChartLegendEntryProps,
	'panel' | 'beside' | 'ghost' | 'inert' | 'detailRoom' | 'revealPlacement'
>

/**
 * One switch in the `+N` overflow popover: the same series toggle, and the same
 * pointer and focus emphasis, as a row entry. It carries the full label, and none of the row's
 * reveal-tooltip machinery. A slice of a pie also shows its share after the
 * label, as in the side panel. The popover is a roomy surface with no width
 * pressure, so nothing needs clipping. The row's per-commit
 * {@link useTruncation} layout read would also thrash against the floating
 * surface's own resize and reposition observers. That is a measure-perturbs-layout
 * cycle that never settles. A plain switch sidesteps it: the label wraps if long,
 * and a deep overflow scrolls rather than paginating.
 *
 * @internal
 */
function ChartLegendOverflowSwitch({
	off,
	texture,
	onToggle,
	emphasis,
	...item
}: ChartLegendOverflowSwitchProps) {
	return (
		<Button
			type="button"
			size="sm"
			variant="plain"
			data-slot="chart-legend-item"
			className="w-full min-w-0 justify-start"
			aria-pressed={!off}
			onClick={() => onToggle(item.index)}
			{...emphasis.bind(item.index)}
		>
			<ChartLegendOverflowEntry {...item} texture={texture} />
		</Button>
	)
}

/**
 * The swatch, the label, and the readout of one entry in the `+N` popover. A
 * switch and a key of an inert legend show the same parts.
 *
 * @internal
 */
function ChartLegendOverflowEntry({ texture, ...item }: ChartLegendItem & { texture: boolean }) {
	return (
		<>
			<ChartLegendSwatch {...item} active={texture} />

			<Text
				as="span"
				tone="muted"
				size="sm"
				className={cn('min-w-0 text-start leading-tight', k.legend.off.label)}
			>
				{item.label}
			</Text>

			{item.detail && (
				<Text as="span" tone="muted" size="sm" className="ms-auto leading-tight tabular-nums">
					{item.detail}
				</Text>
			)}
		</>
	)
}

/** Props for {@link ChartLegendOverflowList}. @internal */
type ChartLegendOverflowListProps = {
	/** The entries that do not fit. */
	items: ChartLegendItem[]
	/** The entries are keys, with no switches. */
	inert: boolean
	/** The indexes of the entries that are toggled off. */
	hidden: ReadonlySet<number>
	texture: boolean
	onToggle: (index: number) => void
	emphasis: LegendEmphasis<number>
}

/**
 * The entries in the `+N` popover: a switch for each, or a list of keys in an
 * inert legend. An `inert` switch is not in the accessibility tree, so the keys
 * are plain list items, which a screen reader reads.
 *
 * @internal
 */
function ChartLegendOverflowList({
	items,
	inert,
	hidden,
	texture,
	onToggle,
	emphasis,
}: ChartLegendOverflowListProps) {
	if (inert) {
		return (
			<ul className="flex flex-col gap-2 px-2 py-1">
				{items.map((item) => (
					<li
						key={item.index}
						data-slot="chart-legend-key"
						data-off={dataAttr(hidden.has(item.index))}
						className="flex min-w-0 items-center gap-2"
					>
						<ChartLegendOverflowEntry {...item} texture={texture} />
					</li>
				))}
			</ul>
		)
	}

	return items.map((item) => (
		<ChartLegendOverflowSwitch
			key={item.index}
			{...item}
			off={hidden.has(item.index)}
			texture={texture}
			onToggle={onToggle}
			emphasis={emphasis}
		/>
	))
}

/** Props for {@link ChartLegendReferenceSwitch}. @internal */
type ChartLegendReferenceSwitchProps = ChartLegendReference & {
	/** The rule is toggled off: the label strikes through and the swatch dims. */
	off: boolean
	/** Toggles the rule on or off by its index. */
	onToggle: (index: number) => void
	/** The legend's shared pointer and focus emphasis of the rules. */
	emphasis: LegendEmphasis<number>
}

/**
 * One reference chip in a row: a {@link LegendSwitch} keyed to its rule, as a
 * series entry is keyed to its marks. It shows the label of the rule beside a
 * line swatch in the color of the rule, and the value of the rule after the
 * label. It has the box of a series switch, so a row of chips has the height
 * of a row of series switches.
 *
 * @remarks
 * A click toggles the rule. A pointer or a keyboard focus on a chip that is on
 * recedes the marks to its rule, through the shared reference emphasis. A chip
 * that is off strikes its label and dims its swatch, as a series entry does.
 * Its value keeps its ink. Its rule is gone, so it recedes nothing.
 *
 * The chip takes the fields of its rule as props, so a new rule with the same
 * content renders nothing, as a series entry does.
 * @internal
 */
const ChartLegendReferenceSwitch = memo(function ChartLegendReferenceSwitch({
	off,
	onToggle,
	emphasis,
	...reference
}: ChartLegendReferenceSwitchProps) {
	return (
		<LegendSwitch
			slot="chart-legend-reference"
			off={off}
			label={reference.label}
			keys={<ChartLegendReferenceSwatch reference={reference} />}
			detail={<ChartLegendReferenceValue value={reference.value} />}
			onToggle={() => onToggle(reference.index)}
			emphasis={emphasis.bind(reference.index)}
		/>
	)
})

/**
 * The value or the category of a rule after its label, one weight lighter
 * than the label. It keeps its ink when the rule is off, and does not strike
 * through.
 *
 * @internal
 */
function ChartLegendReferenceValue({ value }: { value?: string }) {
	if (value === undefined) return null

	return (
		<Text
			as="span"
			tone="muted"
			size="sm"
			data-slot="chart-legend-reference-value"
			className="leading-tight font-normal tabular-nums"
		>
			{value}
		</Text>
	)
}

/**
 * The key of a reference entry: a line {@link ChartLegendSwatch} that runs in the
 * direction of its rule, dashed unless the rule is solid. A vertical line takes
 * the width of a horizontal one, so the labels of a column of entries start at
 * one edge.
 *
 * @internal
 */
function ChartLegendReferenceSwatch({ reference }: { reference: ChartLegendReference }) {
	return (
		<ChartLegendSwatch
			swatch="line"
			dashed={reference.dashed !== false}
			swatchClass={reference.swatchClass}
			swatchColor={reference.color}
			orientation={reference.orientation}
			active={false}
		/>
	)
}

/** One legend entry: the series name keyed by its mark-mirroring swatch. @internal */
export type ChartLegendItem = ChartLegendSwatchKey & {
	/**
	 * The series' own index. The toggle, emphasis, and `hidden` set key off it, not
	 * the entry's position. The legend can therefore list its switches in a
	 * different order than the series, without misrouting a click or a color.
	 */
	index: number
	label: string
	/** A trailing readout: the side panel carries each slice's live share. */
	detail?: string
}

/**
 * One legend entry for a reference line, a switch keyed to the rule the way a
 * series entry keys to its marks. It is the rule's label (or its value,
 * unlabeled) beside a line swatch in the rule's color. Clicking it toggles the
 * rule off, pulling it from the plot, the domain, and the keyboard roving.
 * Pointing or keyboard-focusing a still-shown chip recedes the marks to its rule,
 * the same emphasis as pointing the rule itself. {@link ChartReferenceList}
 * carries the value parity beside the data table.
 *
 * @internal
 */
export type ChartLegendReference = {
	/**
	 * The rule's own index in the chart's `references` array. The emphasis keys off
	 * it, not the chip's position. A non-finite rule dropped from the chips
	 * therefore still lines the emphasis up with the rule the plot draws under that
	 * index.
	 */
	index: number
	label: string
	/** currentColor class carrying a palette slot's color; empty when {@link color} is set. */
	swatchClass: string
	/** A raw CSS color applied inline as currentColor; absent for a palette slot. */
	color?: string
	/**
	 * Whether the rule is dashed, so the chip's line swatch mirrors it: dashed by
	 * default, `false` only for a rule drawn solid.
	 * @defaultValue true
	 */
	dashed?: boolean
	/**
	 * Whether the plot draws the rule. A rule outside a pinned domain draws
	 * nothing, so its chip recedes nothing, as a chip that is off does.
	 * @defaultValue true
	 */
	drawn?: boolean
	/**
	 * The value of a labeled value rule, or the category of a labeled category
	 * rule, as text. The entry shows it after the label, one weight lighter.
	 * Absent where the label is the value, or where the legend shows no value.
	 */
	value?: string
	/** The description of the rule, which a note shows under its label. */
	description?: string
	/** The direction the rule runs on the plot, so the swatch runs the same way. */
	orientation: Orientation
}

/** Props for {@link ChartLegend}. @internal */
export type ChartLegendProps = {
	items: ChartLegendItem[]
	/**
	 * The reference-line entries of a side panel, in a References section under
	 * the series. A stacked legend draws none: the frame puts them under the
	 * figure ({@link ChartLegendReferences}). Empty (the default) draws none.
	 */
	references?: ChartLegendReference[]
	/**
	 * How the References section shows the entries: a chip for each rule
	 * (`'chips'`), or a note with the description of each rule (`'notes'`). Each
	 * entry is a switch that toggles its rule.
	 * @defaultValue 'chips'
	 */
	referenceVariant?: 'chips' | 'notes'

	/** Item indexes toggled off; their marks are hidden and their text struck through. */
	hidden: ReadonlySet<number>
	/**
	 * Reference indexes toggled off: struck through the way a hidden series
	 * entry is, and gated so an off chip's hover recedes nothing. Empty by default.
	 */
	referenceHidden?: ReadonlySet<number>
	/** Toggles an item's series on or off. */
	onToggle: (index: number) => void
	/** Toggles a reference rule on or off by its index; omitted, the chips are static. */
	onToggleReference?: (index: number) => void
	/**
	 * The side of the plot that the legend takes. A legend beside the plot opens
	 * the tooltip of a truncated name toward the plot, so the tooltip does not
	 * cover the entry above or below.
	 * @defaultValue 'bottom'
	 */
	placement?: ChartLegendPlacement
	/**
	 * Lay the entries out as a single column rather than the centered wrap
	 * row: the side rail beside the plot. Reserves a rail that scales with
	 * the chart's container (`min(16rem, 40cqw)`, once it has room for it at
	 * `@sm`). The legend therefore never dominates the plot. It centers the
	 * left-aligned entry block within it. Past five switches it paginates them,
	 * instead of clipping the column. A `beside` panel does not page, and takes
	 * its own width.
	 */
	panel?: boolean
	/**
	 * With `panel`, the panel and the plot are one group (`legendBeside` of
	 * the frame). From `@sm`, the panel sits beside the plot. It takes the width
	 * of its columns. A name is no wider than `min(16rem, 40cqw)`, and a longer
	 * name truncates. The spark tier reads the box that the panel and the plot
	 * share, so the legend cannot strip the plot to a sparkline. It takes the
	 * height of the plot and adds none. The switches fill a column, then a second
	 * column.
	 * Below `@sm`, the panel is a centered row under the plot that wraps to two
	 * rows. Either way, the switches that do not fit fold into a `+N` chip,
	 * which opens the rest in a popover. It holds the series alone,
	 * with no References section.
	 * @defaultValue false
	 */
	beside?: boolean
	/** The `texture` prop is on, so square swatches hatch in every mode, mirroring the marks. */
	texture?: boolean
	/**
	 * The texts that the readout of an entry can show as the series toggle. Each
	 * readout holds the width of the widest, so a toggle that changes a readout
	 * does not change the width of the legend or move the chart beside it.
	 */
	detailRoom?: string[]
	/**
	 * The stacked (wrap-row) band's row cap from the frame's tier. Past it the
	 * overflow controls collapse into a `+N` chip, opening the rest in a
	 * popover. The band therefore never takes unbounded height from the aspect
	 * box. Until the first fit, a container query gives the band its rows and
	 * its cut at the width of the chart (`fit-rules.ts`), so the server
	 * paint shows the switches and the chip that the fit keeps. After the fit, it
	 * never clips a control. A side panel paginates or fits its height instead.
	 * Unset or `0` applies no cap, and the row grows freely. A spark frame passes
	 * `0`, its chrome dropped elsewhere.
	 */
	maxRows?: number
	/**
	 * Renders as a static key: the swatches and labels, but no series toggle or
	 * emphasis. It is the identity channel without the switchboard. The controls
	 * that show more entries stay live: the `+N` chip, whose popover lists keys,
	 * and the page buttons of a side panel. A legend with neither has no tab stop.
	 * @defaultValue false
	 */
	inert?: boolean
}

/**
 * The control that takes the focus when a new cut unmounts the focused control
 * of a row: the `+N` chip of the row, else the last control that stays. A new
 * cut folds the focused control into the chip, or removes the chip when every
 * control fits.
 *
 * @param row - The row, or null before it mounts.
 * @returns The control, or undefined when the row holds none.
 * @internal
 */
export function findReseatTarget(row: ParentNode | null): HTMLElement | undefined {
	return (
		row?.querySelector<HTMLElement>('[data-slot="chart-legend-more"]') ??
		[...(row?.querySelectorAll<HTMLElement>(ROW_CONTROLS) ?? [])].at(-1)
	)
}

/**
 * The invisible ghost of a capped row, which always holds every control
 * of the row. The cut measures it, so the cut is exact and never flashes on
 * resize the way a measure-then-cut of the visible row would. It overlays the
 * legend from the top of a relative wrapper the width of the legend, and sits
 * out of flow (`absolute`), so it adds no height. `inert` and `invisible` keep it unpainted and out of the
 * a11y tree while it still lays out for measurement. A box of zero height clips
 * it, so it adds no scroll range below the chart. The row inside keeps its full
 * height, which the fit observes. It packs to the inline start
 * (`justify-start`), as {@link packLegendRow} does.
 *
 * @internal
 */
function LegendGhost({
	ghostRef,
	children,
}: {
	ghostRef: RefObject<HTMLDivElement | null>
	children: ReactNode
}) {
	return (
		<div
			aria-hidden
			inert
			className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
		>
			<div ref={ghostRef} className="flex flex-wrap items-center justify-start">
				{children}
			</div>
		</div>
	)
}

/**
 * The `+N` chip of a stacked legend before its first fit. It has the box of the
 * chip of {@link LegendOverflow}, and its text comes from the rule of the width
 * of the chart (`fit-rules.ts`). The fit then puts the real chip in
 * its place. It takes no input and no focus (`inert`).
 *
 * @param className - Classes of the chip, such as a width from which it hides
 *   until a rule cuts the legend.
 * @internal
 */
function LegendMoreBeforeFit({ className }: { className?: string }) {
	return (
		<Button
			type="button"
			size="sm"
			variant="plain"
			inert
			className={cn('pointer-coarse:min-w-11', className)}
			data-slot="chart-legend-more"
		>
			<Text
				as="span"
				tone="muted"
				size="sm"
				className="tabular-nums before:content-(--legend-more)"
			/>
		</Button>
	)
}

/** Props for {@link LegendOverflow}. @internal */
type LegendOverflowProps = {
	/** The count of the controls that the chip holds. */
	count: number
	/** The list of the popover, which the emphasis of the legend reads. */
	listRef: RefObject<HTMLDivElement | null>
	/** Clears the emphasis when the popover closes. */
	onClose: () => void
	/** The overflow controls. */
	children: ReactNode
}

/**
 * The `+N` chip of a capped row, opening the controls that do not fit as a
 * popover: a switch for each, or a list of keys in an inert legend. The popover
 * is a roomy surface, so a long label wraps, and a deep overflow scrolls rather than paginating.
 *
 * @internal
 */
function LegendOverflow({ count, listRef, onClose, children }: LegendOverflowProps) {
	const intl = useIntl()

	// The keys of an inert legend hold no control, so a long list of them is a
	// Tab stop while it scrolls.
	const scrollRegionRef = useScrollRegion({ onlyWithoutControls: true })

	const setList = useComposedRefs(listRef, scrollRegionRef)

	return (
		<Popover
			placement="bottom"
			onOpenChange={(open) => {
				if (!open) onClose()
			}}
		>
			<PopoverTrigger>
				<Button
					type="button"
					size="sm"
					variant="plain"
					className="pointer-coarse:min-w-11"
					data-slot="chart-legend-more"
					aria-label={intl.formatMessage(chartMessages.showMore, { count })}
				>
					<Text as="span" tone="muted" size="sm" className="tabular-nums">
						{intl.formatNumber(count, { signDisplay: 'always' })}
					</Text>
				</Button>
			</PopoverTrigger>

			<PopoverContent initialFocus aria-label={intl.formatMessage(chartMessages.moreEntries)}>
				<div
					ref={setList}
					data-slot="chart-legend-overflow"
					className={cn(k.legend.overflow, LEGEND_TOUCH_ROWS)}
				>
					{children}
				</div>
			</PopoverContent>
		</Popover>
	)
}

/** Props for {@link ChartLegendNote}. @internal */
type ChartLegendNoteProps = ChartLegendReference & {
	/** The rule is toggled off: the label strikes through and the swatch dims. */
	off: boolean
	/** Toggles the rule on or off by its index. */
	onToggle: (index: number) => void
	/** The shared pointer and focus emphasis of the rules. */
	emphasis: LegendEmphasis<number>
}

/**
 * One note of a reference rule (`legend.references.variant: 'notes'`): a switch
 * with the swatch, the label, and the value of the rule on one line, and the
 * description of the rule under them, one text step smaller. It is a switch,
 * as a chip is. A click toggles the rule, and a pointer or a keyboard focus on
 * a note that is on recedes the marks to its rule. The whole text of the note
 * names the switch, so its name holds the text that shows (WCAG 2.5.3).
 *
 * @internal
 */
const ChartLegendNote = memo(function ChartLegendNote({
	off,
	onToggle,
	emphasis,
	...reference
}: ChartLegendNoteProps) {
	return (
		<li data-slot="chart-legend-note" className="min-w-0">
			<Button
				type="button"
				size="sm"
				variant="plain"
				data-slot="chart-legend-reference"
				className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start justify-items-start gap-x-2 gap-y-0 text-start text-sm leading-5 font-normal"
				aria-pressed={!off}
				onClick={() => onToggle(reference.index)}
				{...emphasis.bind(reference.index)}
			>
				<span className="flex h-5 items-center">
					<ChartLegendReferenceSwatch reference={reference} />
				</span>

				<span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
					<Text as="span" tone="muted" className={cn('font-medium', k.legend.off.label)}>
						{reference.label}
					</Text>

					<ChartLegendReferenceValue value={reference.value} />
				</span>

				{reference.description && (
					<Text as="span" tone="muted" size="xs" className="col-start-2 min-w-0">
						{reference.description}
					</Text>
				)}
			</Button>
		</li>
	)
})

/** Props for {@link ReferenceEntries}. @internal */
type ReferenceEntriesProps = {
	references: ChartLegendReference[]
	/** How the entries show the rules: a chip for each rule, or a list of notes. */
	variant: 'chips' | 'notes'
	/** The indexes of the rules toggled off. */
	hidden: ReadonlySet<number>
	/** Toggles a rule on or off by its index. */
	onToggle: (index: number) => void
	/** The shared pointer and focus emphasis of the rules. */
	emphasis: LegendEmphasis<number>
	/** Panel layout: the notes fill the rail. Off, the block of notes centers under the figure. */
	panel?: boolean
}

/**
 * The entries of the reference rules: a chip for each rule
 * ({@link ChartLegendReferenceSwitch}), or a list of the notes of the rules
 * ({@link ChartLegendNote}).
 *
 * @internal
 */
function ReferenceEntries({
	references,
	variant,
	hidden,
	onToggle,
	emphasis,
	panel = false,
}: ReferenceEntriesProps) {
	if (variant === 'chips') {
		return references.map((reference) => (
			<ChartLegendReferenceSwitch
				key={`reference:${reference.index}`}
				{...reference}
				off={hidden.has(reference.index)}
				onToggle={onToggle}
				emphasis={emphasis}
			/>
		))
	}

	return (
		<ul
			data-slot="chart-legend-notes"
			className={cn(
				'grid [--touch-target-gap-y:0px]',
				LEGEND_TOUCH_ROWS,
				panel ? 'w-full min-w-0' : 'mx-auto w-fit max-w-full min-w-0',
			)}
		>
			{references.map((reference) => (
				<ChartLegendNote
					key={reference.index}
					{...reference}
					off={hidden.has(reference.index)}
					onToggle={onToggle}
					emphasis={emphasis}
				/>
			))}
		</ul>
	)
}

/**
 * The emphasis and the toggle of a set of reference chips: the References
 * section of a side panel, or the row of chips under the figure. Pointing or
 * focusing a chip that is on recedes the marks to its rule. A chip that is off,
 * or whose rule draws nothing, recedes nothing. A click toggles the rule, and
 * a toggle off clears the emphasis of the rule that leaves.
 *
 * @param containers - The boxes that hold the chips.
 * @internal
 */
function useReferenceChips(
	containers: readonly RefObject<HTMLElement | null>[],
	references: readonly ChartLegendReference[],
	hidden: ReadonlySet<number>,
	onToggle: ((index: number) => void) | undefined,
) {
	const { pointReference } = useChartActions()

	const emphasis = useLegendEmphasis(
		containers,
		'button[data-slot="chart-legend-reference"]',
		(position) => references[position]?.index,
		pointReference,
		(index) =>
			!hidden.has(index) &&
			references.find((reference) => reference.index === index)?.drawn !== false,
	)

	const toggle = useStableEvent((index: number) => {
		const off = hidden.has(index)

		onToggle?.(index)

		if (!off) pointReference(null)
	})

	useReportedChange(hidden, emphasis.sync)

	return { emphasis, toggle }
}

/** Props for {@link ChartLegendReferences}. @internal */
type ChartLegendReferencesProps = {
	references: ChartLegendReference[]
	/**
	 * How the rules show: a row of chips (`'chips'`), or a column of notes with
	 * the description of each rule (`'notes'`).
	 */
	variant: 'chips' | 'notes'
	/** The indexes of the rules toggled off. */
	hidden: ReadonlySet<number>
	/** Toggles a rule on or off by its index. */
	onToggle: (index: number) => void
	/**
	 * The legend is a static key, so the entries take no toggle, emphasis, or tab
	 * stop, as in the inert legend. The entries sit outside the legend, so they
	 * take the flag themselves.
	 * @defaultValue false
	 */
	inert?: boolean
}

/**
 * The reference rules of a stacked legend under the figure, out of the aspect
 * box: a centered row of chips, or a column of notes
 * (`legend.references.variant`). Each entry is a switch that toggles its rule.
 * The row takes no cap: it wraps to as many lines as its chips need, and it
 * takes no height from the plot. The entries are a toolbar of their own, one
 * Tab stop with the arrow keys roving between them. A side panel puts the
 * rules in its References section.
 *
 * @internal
 */
export function ChartLegendReferences({
	references,
	variant,
	hidden,
	onToggle,
	inert = false,
}: ChartLegendReferencesProps) {
	const ref = useRef<HTMLDivElement>(null)

	const intl = useIntl()

	const notes = variant === 'notes'

	const { emphasis, toggle } = useReferenceChips([ref], references, hidden, onToggle)

	const toolbarProps = useLegendToolbar(ref, {
		itemSelector: 'button[data-slot="chart-legend-reference"]',
		orientation: notes ? 'vertical' : 'horizontal',
		label: intl.formatMessage(chartMessages.references),
		interactive: !inert,
	})

	return (
		<div
			ref={ref}
			data-slot={notes ? undefined : 'chart-legend-references'}
			inert={inert}
			{...toolbarProps}
			className={
				notes
					? 'w-full min-w-0'
					: cn(
							'flex flex-wrap items-center justify-center',
							'[--touch-target-gap-x:0px] [--touch-target-gap-y:0px]',
							LEGEND_TOUCH_ROWS,
						)
			}
		>
			<ReferenceEntries
				references={references}
				variant={variant}
				hidden={hidden}
				onToggle={toggle}
				emphasis={emphasis}
			/>
		</div>
	)
}

/**
 * The legend: the dependable identity channel for the series, and the chart's
 * series switchboard. Pointing (or keyboard-focusing) an entry dims every other
 * series, and clicking toggles its series off. The switches are plain HTML
 * buttons outside the `role="img"` region, so assistive tech reads and operates
 * them. Swatches carry the color, and the text stays in ink. Every entry
 * switches, a lone series included. Toggling the only one off empties the chart
 * by design, with the forced-on legend holding the switch that brings it back.
 * Emphasis is a no-op with no sibling marks to dim.
 *
 * @remarks The legend is one Tab stop. The arrow keys rove between its
 * controls: the switches, the page buttons, and the `+N` chip (Home / End
 * jump to the ends). Escape drops focus, clearing the emphasis.
 * Pointer and keyboard share the one emphasis slot: the pointed-at entry wins,
 * and leaving it reverts to a still-held keyboard focus rather than clearing.
 * That focus side rides `:focus-visible`, the same gate as the ring. A pointer
 * click's lingering focus therefore dims nothing without a visible ring to
 * explain it. So does the focus a backgrounded tab re-fires on return.
 *
 * In an `inert` legend, each entry is a key and takes no input. The page
 * buttons and the `+N` chip stay live, because they are the only way to the
 * entries that do not fit.
 *
 * A side panel puts the reference lines in a References section under the
 * series, with a heading on each section. As chips or as notes
 * ({@link ChartLegendNote}), the entries are switches ({@link useReferenceChips}). A stacked legend holds the series alone, and the
 * frame puts the rules under the figure ({@link ChartLegendReferences}).
 * {@link ChartReferenceList} still carries the value parity. A panel past five
 * series switches pages instead of clipping, and a `beside` panel opens a
 * second column, then folds the switches that do not fit into a `+N` chip. The visible page still renders in
 * `items` order, so the roving and emphasis wiring key off its position there
 * rather than the full list.
 * @internal
 */
export function ChartLegend({
	items,
	references = [],
	referenceVariant = 'chips',
	hidden,
	referenceHidden = EMPTY_HIDDEN,
	onToggle,
	onToggleReference,
	placement = 'bottom',
	panel = false,
	beside = false,
	texture = false,
	detailRoom,
	maxRows,
	inert = false,
}: ChartLegendProps) {
	const ref = useRef<HTMLDivElement>(null)

	const intl = useIntl()

	const overflowRef = useRef<HTMLDivElement>(null)

	const column = panel && beside

	const pages = useLegendPages(items, panel && !beside)

	const pageItems = pages.items

	const cap = legendCap(panel, beside, maxRows)

	const legendWidth = useChartLegendWidth()

	const reserve = useChartPlotReserve()

	const rangeId = useId()

	const { focusSeries: setSeriesFocus } = useChartActions()

	const emphasis = useLegendEmphasis(
		[ref, overflowRef],
		'button[data-slot="chart-legend-item"]',
		(position) => pageItems[position]?.index ?? null,
		setSeriesFocus,
	)

	const series = useLegendFit(pageItems, cap, ref, emphasis.sync)

	const chips = useReferenceChips([ref], references, referenceHidden, onToggleReference)

	const closeOverflow = () => {
		emphasis.point(null)

		setSeriesFocus(null)
	}

	const toolbarProps = useLegendToolbar(ref, {
		...legendControls({
			inert,
			entries: items.length + references.length,
			folded: series.overflow.length > 0 || pages.count > 1,
		}),
		// A `beside` panel is a row under the plot below `@sm`, so it roves on the
		// axis of the layout that the fit reads.
		orientation: panel && (!beside || series.grid) ? 'vertical' : 'horizontal',
		label: intl.formatMessage(plotMessages.legend),
	})

	const renderEntry = (item: ChartLegendItem, ghost: boolean) => (
		<ChartLegendEntry
			key={item.index}
			{...item}
			off={hidden.has(item.index)}
			panel={panel}
			beside={column}
			texture={texture}
			detailRoom={detailRoom}
			revealPlacement={REVEAL_PLACEMENT[placement]}
			ghost={ghost}
			inert={inert}
			onToggle={onToggle}
			emphasis={emphasis}
		/>
	)

	const seriesControls = (
		<>
			{series.shown.map((item) => renderEntry(item, false))}

			{series.overflow.length > 0 && (
				<LegendOverflow
					count={series.overflow.length}
					listRef={overflowRef}
					onClose={closeOverflow}
				>
					<ChartLegendOverflowList
						items={series.overflow}
						inert={inert}
						hidden={hidden}
						texture={texture}
						onToggle={onToggle}
						emphasis={emphasis}
					/>
				</LegendOverflow>
			)}
		</>
	)

	const rootProps = { ref, 'data-slot': 'chart-legend', ...toolbarProps }

	const beforeFit = legendBeforeFit({
		id: rangeId,
		items: pageItems,
		detailRoom,
		rows: cap.rows,
		legendWidth,
		beside: column,
		fitted: series.fitted,
		more: (hidden) => intl.formatNumber(hidden, { signDisplay: 'always' }),
	})

	if (column) {
		return (
			<ChartLegendColumn
				id={rangeId}
				bodyRules={contentBodyRules(rangeId, pageItems, reserve, detailRoom)}
				rootProps={rootProps}
				ghostRef={series.ghostRef}
				ghost={items.map((item) => renderEntry(item, true))}
				count={items.length}
				rows={series.rows}
				columns={series.columns}
				beforeFit={beforeFit}
			>
				{seriesControls}
			</ChartLegendColumn>
		)
	}

	if (panel) {
		return (
			<ChartLegendPanel
				rootProps={rootProps}
				pagination={
					pages.count > 1 && (
						<LegendPagination page={pages.page} pageCount={pages.count} onPage={pages.setPage} />
					)
				}
				seriesControls={seriesControls}
				inertReferences={inert}
				referenceControls={
					references.length > 0 && (
						<ReferenceEntries
							references={references}
							variant={referenceVariant}
							hidden={referenceHidden}
							onToggle={chips.toggle}
							emphasis={chips.emphasis}
							panel
						/>
					)
				}
			/>
		)
	}

	const legend = (
		<div
			{...rootProps}
			data-legend-range={beforeFit?.id}
			className={cn(
				'flex flex-wrap items-center justify-center',
				'[--touch-target-gap-x:0px] [--touch-target-gap-y:0px]',
				LEGEND_TOUCH_ROWS,
				beforeFit && 'max-h-(--legend-wrap-height) overflow-clip',
			)}
			style={beforeFit?.style}
		>
			{seriesControls}

			{beforeFit?.cut && <LegendMoreBeforeFit />}
		</div>
	)

	if (cap.rows === undefined) return legend

	// The capped row measures its ghost. The ghost sits outside the legend, so it
	// never counts as its controls.
	return (
		<div className="relative w-full">
			<LegendGhost ghostRef={series.ghostRef}>
				{items.map((item) => renderEntry(item, true))}
			</LegendGhost>

			{beforeFit && <style>{beforeFit.rules}</style>}

			{legend}
		</div>
	)
}

/**
 * The controls of a legend that take the focus, as a selector, and whether it
 * holds one. Each entry is a control, except in an inert legend, where only the
 * controls that show more entries are.
 *
 * @param folded - The legend has a `+N` chip or page buttons.
 * @internal
 */
function legendControls({
	inert,
	entries,
	folded,
}: {
	inert: boolean
	entries: number
	folded: boolean
}): { itemSelector: string; interactive: boolean } {
	return inert
		? { itemSelector: REVEAL_CONTROLS, interactive: folded }
		: { itemSelector: LEGEND_CONTROLS, interactive: entries > 0 }
}

/**
 * The cap of a legend. A `beside` panel fits the height of its column from
 * `@sm`, and {@link BESIDE_WRAP_ROWS} below it. A stacked band takes
 * `maxRows`. A paged panel and an uncapped band take none.
 *
 * @internal
 */
function legendCap(panel: boolean, beside: boolean, maxRows: number | undefined): LegendCap {
	if (panel) return beside ? { rows: BESIDE_WRAP_ROWS, column: true } : { column: false }

	return { rows: maxRows !== undefined && maxRows > 0 ? maxRows : undefined, column: false }
}

/** Props for {@link ChartLegendColumn}. @internal */
type ChartLegendColumnProps = {
	/** The value of the `data-legend-panel` attribute of the panel, which {@link contentBodyRules} find. */
	id: string
	/** The rules that give the chart body its height, or `null` for a body that has one ({@link contentBodyRules}). */
	bodyRules: string | null
	/** The ref, the slot, and the toolbar props of the legend. */
	rootProps: ComponentProps<'div'>
	/** The ref of the ghost, which the fit measures. */
	ghostRef: RefObject<HTMLDivElement | null>
	/** The ghost of each series switch. */
	ghost: ReactNode
	/** The count of the series switches. */
	count: number
	/** The rows of each column, from the fit. */
	rows: number
	/** The count of the columns that show, from the fit. */
	columns: number
	/** The look of the row below `@sm` before the first fit, or `null` after it. */
	beforeFit: LegendBeforeFit | null
	/** The series switches that fit, and the `+N` chip. */
	children: ReactNode
}

/**
 * The panel of a `beside` legend. The ghost is in the flow with no height, so
 * the panel takes the width of the columns of the switches, up to its maximum,
 * and no height of its own. The maximum always leaves the plot wide enough to
 * keep its chrome. The row stretches the panel to the height of the plot.
 * The switches that fit sit over the panel, out of the flow, centered on the
 * block axis. They fill a column, then a second column, and the fit cuts the
 * rest into the `+N` chip ({@link legendColumns}). Thus the legend never makes
 * the chart taller. The ghost holds every switch in the columns that show,
 * and the columns share one width. The panel therefore takes the
 * width of the widest switch in each column, and no column truncates a name.
 * The rows of the switches and of the ghost are custom properties of the panel.
 * Until the first fit, the rules of the server set them on the switches and on
 * the ghost at the size of the chart (`fit-rules.ts`), so the server
 * paint has the grid and the width that the fit keeps.
 * A pie with callouts fits the height of its plot to its width. Beside that
 * plot, the rules of the body give the panel its width, not the ghost
 * ({@link contentBodyRules}). The panel can then be wider than its switches.
 *
 * Below `@sm`, the panel is under the plot, at the full width. The switches are
 * a centered row in the flow, which wraps, and the panel takes their height.
 * The ghost is a row that packs from the inline start, as the ghost of a band
 * is, and the fit cuts the row to two rows. Thus the chart gets taller by the
 * height of the row, and the plot keeps its size. Until the first fit, the row
 * clips to two rows and takes the cut of a band ({@link legendBeforeFit}), so the
 * server paint has the switches and the height that the fit keeps. The clip
 * then goes, so it cuts no hit area.
 *
 * @internal
 */
function ChartLegendColumn({
	id,
	bodyRules,
	rootProps,
	ghostRef,
	ghost,
	count,
	rows,
	columns,
	beforeFit,
	children,
}: ChartLegendColumnProps) {
	// The ghost holds every switch, in the columns that the fit shows.
	const ghostRows = Math.ceil(count / columns)

	// The grid of the columns from `@sm`, and the wrapping row below it.
	const grid = '@sm:grid @sm:grid-flow-col @sm:auto-cols-fr @sm:gap-x-3'

	const row = '@max-sm:flex @max-sm:flex-wrap @max-sm:items-center'

	return (
		<div
			data-slot="chart-legend-panel"
			data-legend-panel={bodyRules === null ? undefined : id}
			className={cn(
				'relative min-w-0 shrink-0 self-stretch @sm:max-w-(--legend-panel-max)',
				'[--touch-target-gap-x:0px] [--touch-target-gap-y:0px]',
			)}
			style={
				{
					'--legend-panel-max': PANEL_MAX_WIDTH,
					'--legend-ghost-rows': ghostRows,
					'--legend-column-rows': Math.max(1, rows),
				} as CSSProperties
			}
		>
			<div
				ref={ghostRef}
				aria-hidden
				inert
				data-legend-ghost={beforeFit?.id}
				className={cn(
					'pointer-events-none invisible relative h-0 overflow-hidden',
					'grid-rows-[repeat(var(--legend-ghost-rows),auto)]',
					grid,
					row,
					'@max-sm:justify-start',
					LEGEND_TOUCH_ROWS,
				)}
			>
				{ghost}
			</div>

			{bodyRules && <style>{bodyRules}</style>}

			{beforeFit && <style>{beforeFit.rules}</style>}

			<div
				{...rootProps}
				data-legend-range={beforeFit?.id}
				className={cn(
					'@sm:absolute @sm:inset-0 @sm:content-center @sm:justify-start @sm:overflow-hidden',
					'grid-rows-[repeat(var(--legend-column-rows),auto)]',
					grid,
					row,
					'@max-sm:justify-center',
					beforeFit && '@max-sm:max-h-(--legend-wrap-height) @max-sm:overflow-clip',
					LEGEND_TOUCH_ROWS,
				)}
				style={beforeFit?.style}
			>
				{children}

				{beforeFit?.cut && <LegendMoreBeforeFit className="@sm:hidden" />}
			</div>
		</div>
	)
}

/** The page of series switches that a side panel shows. @internal */
type LegendPages = {
	/** The series switches of the page that shows: every switch when the legend does not page. */
	items: ChartLegendItem[]
	/** The page that shows, from `0`. */
	page: number
	/** The count of pages: `1` when the legend does not page. */
	count: number
	/** Shows a page. */
	setPage: (page: number) => void
}

/**
 * The pages of a side panel past five series switches. A stacked legend does
 * not page: it caps its rows instead.
 *
 * @internal
 */
function useLegendPages(items: ChartLegendItem[], panel: boolean): LegendPages {
	const [page, setPage] = useState(0)

	const count = panel ? Math.max(1, Math.ceil(items.length / PAGE_SIZE)) : 1

	const current = Math.min(page, count - 1)

	return {
		items: count > 1 ? items.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE) : items,
		page: current,
		count,
		setPage,
	}
}

/** Props for {@link ChartLegendPanel}. @internal */
type ChartLegendPanelProps = {
	/** The ref, the slot, and the toolbar props of the legend. */
	rootProps: ComponentProps<'div'>
	/** The page buttons, if the series page. */
	pagination: ReactNode
	seriesControls: ReactNode
	/** The entries of the References section. Absent, the panel shows no headings. */
	referenceControls: ReactNode
	/** The legend is a static key, so the reference entries take no input. */
	inertReferences: boolean
}

/**
 * The side panel of a legend: a column of the series switches, and a column of
 * the reference entries under it, each under its heading.
 *
 * @internal
 */
function ChartLegendPanel({
	rootProps,
	pagination,
	seriesControls,
	referenceControls,
	inertReferences,
}: ChartLegendPanelProps) {
	const intl = useIntl()

	const sectioned = Boolean(referenceControls)

	return (
		<div
			{...rootProps}
			className={cn(
				'flex flex-col items-center justify-center @sm:w-[min(16rem,40cqw)] @sm:shrink-0',
				'[--touch-target-gap-x:0px] [--touch-target-gap-y:0px]',
			)}
		>
			<div
				data-slot="chart-legend-items"
				className={cn('flex w-fit min-w-0 max-w-full flex-col items-start', LEGEND_TOUCH_ROWS)}
			>
				<LegendSection
					heading={sectioned ? intl.formatMessage(chartMessages.series) : undefined}
					slot="chart-legend-series"
				>
					{seriesControls}

					{pagination}
				</LegendSection>

				{sectioned && (
					<LegendSection
						heading={intl.formatMessage(chartMessages.references)}
						slot="chart-legend-references"
						inert={inertReferences}
					>
						{referenceControls}
					</LegendSection>
				)}
			</div>
		</div>
	)
}

/** Props for {@link LegendSection}. @internal */
type LegendSectionProps = {
	/** The heading over the section. Absent, the section shows no heading. */
	heading?: string
	/** The `data-slot` of the column. */
	slot: string
	/**
	 * The entries take no input.
	 * @defaultValue false
	 */
	inert?: boolean
	children: ReactNode
}

/**
 * One section of a side panel: a heading over a column of entries. A panel
 * shows the headings only when it holds both the series and the rules.
 *
 * @internal
 */
function LegendSection({ heading, slot, inert = false, children }: LegendSectionProps) {
	return (
		<>
			{heading && (
				<Text
					as="span"
					data-slot="chart-legend-heading"
					tone="muted"
					size="xs"
					className="px-2 pt-2 pb-0.5 font-medium"
				>
					{heading}
				</Text>
			)}

			<div
				data-slot={slot}
				inert={inert}
				className={cn('flex w-full min-w-0 flex-col items-start', LEGEND_TOUCH_ROWS)}
			>
				{children}
			</div>
		</>
	)
}

/** Props for {@link LegendPagination}. @internal */
type LegendPaginationProps = {
	/** The page that shows, from `0`. */
	page: number
	pageCount: number
	/** Shows a page. */
	onPage: (page: number) => void
}

/**
 * The page buttons of a side panel past five series switches, with the page
 * between them.
 *
 * @internal
 */
function LegendPagination({ page, pageCount, onPage }: LegendPaginationProps) {
	const intl = useIntl()

	const firstPage = page === 0

	const lastPage = page === pageCount - 1

	return (
		<div
			data-slot="chart-legend-pagination"
			className="flex w-full items-center justify-between gap-1 pt-1"
		>
			{/* A button at the end of the range announces `aria-disabled` and ignores
			    the press. A native `disabled` drops the focus to the body. */}
			<IconButton
				size="sm"
				variant="plain"
				data-slot="chart-legend-page"
				aria-label={intl.formatMessage(chartMessages.previousEntries)}
				aria-disabled={ariaAttr(firstPage)}
				icon={ChevronLeft}
				mirror
				data-disabled={dataAttr(firstPage)}
				onClick={() => {
					if (!firstPage) onPage(page - 1)
				}}
			/>

			{/* A screen reader reads "Page 2 of 3", not "2 slash 3", in the language of the reader. */}
			<Text as="span" tone="muted" size="sm" className="tabular-nums">
				<span aria-hidden="true">
					{intl.formatNumber(page + 1)} / {intl.formatNumber(pageCount)}
				</span>
				<span className="sr-only">
					{intl.formatMessage(chartMessages.entriesPage, { page: page + 1, count: pageCount })}
				</span>
			</Text>

			<IconButton
				size="sm"
				variant="plain"
				data-slot="chart-legend-page"
				aria-label={intl.formatMessage(chartMessages.nextEntries)}
				aria-disabled={ariaAttr(lastPage)}
				icon={ChevronRight}
				mirror
				data-disabled={dataAttr(lastPage)}
				onClick={() => {
					if (!lastPage) onPage(page + 1)
				}}
			/>
		</div>
	)
}
