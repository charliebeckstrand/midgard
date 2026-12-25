/**
 * The chart module's shared schema and the internal rendering types the frame
 * derives from it. The schema is the composition root. It holds the data
 * structure every chart reads (field keys and series shapes) and the props they
 * hold in common. Those compose from the per-concept configs that live beside
 * their own modules: axes, legend, tooltip, crosshair, reference lines. One
 * place, so a chart never redeclares the frame's switches. Each chart imports
 * the base, and extends the intersection with its own `series` shape and
 * mark-specific props.
 * The readout types at the foot are internal, derived from the data for the
 * tooltip and data table, and not part of the public schema.
 */

import type { ChartSeriesColor } from '../../../plot/color/palette'
import type {
	ChartCartesianLegendOptions,
	ChartLegendOptions,
	ChartLegendPlacement,
} from '../../../plot/legend/schema'
import type { ChartItemClick, ChartPress } from '../../../plot/press'
import type { AccessibleName } from '../../../types/accessible-name'
import type { Orientation } from '../../../types/orientation'
import type { ChartCartesianAxesOptions, ChartValueAxisId } from './chart-axes/schema'
import type { ChartContextMenuOptions } from './chart-context-menu'
import type { ChartCrosshairOptions } from './chart-crosshair'
import type { ChartAspectRatio } from './chart-frame/sizing'
import type { ChartSelectionOptions } from './chart-range-band'
import type {
	ChartReferenceCallout,
	ChartReferenceCategory,
	ChartReferenceLine,
	ChartReferenceValue,
} from './chart-reference'
import type { ChartTooltipOptions } from './chart-tooltip'

/** A key of `T` naming the field a chart reads from each datum. */
export type DataKey<T> = keyof T & string

/**
 * One plotted series: the fields it reads and how the legend and tooltip
 * name it.
 *
 * @remarks Values are read as numbers. A number passes through and a numeric
 * string parses. A `null`, a blank, or a value that does not parse is a gap. It
 * draws as a break (line) or an omitted mark (bar), and an em-dash tooltip row.
 * It does not collapse the scale.
 */
export type ChartSeries<T> = {
	/**
	 * The field holding each row's category label. Rows align by index on one
	 * shared category axis, so the first series' `xKey` names it; later
	 * entries repeat the key for self-description only.
	 */
	xKey: DataKey<T>
	/** The field holding this series' numeric value. */
	yKey: DataKey<T>
	/**
	 * Legend and tooltip name.
	 * @defaultValue the `yKey` field name.
	 */
	yName?: string
	/**
	 * Mark color override: a named palette slot (rendered through the CVD-safe
	 * slot classes, with its texture tile), or any raw CSS color string applied
	 * inline. That is a hex like `'#e11d48'`, an `'oklch(…)'`, or any value CSS
	 * accepts.
	 * A raw color opts out of the categorical palette, so it carries no texture
	 * tile, the same as a raw-colored reference line. Defaults to the categorical
	 * slot palette in fixed order, so a series keeps its color when siblings
	 * toggle.
	 */
	color?: ChartSeriesColor
	/**
	 * The value axis this series reads against. `'y2'` binds it to the secondary
	 * axis, with its own domain, ticks, and formatter via the chart's `axes.y2`
	 * config. A second measure therefore plots at its natural scale beside the first.
	 * A stacked chart reads every series on one axis: the one they all agree on,
	 * else `y`.
	 * @defaultValue 'y'
	 */
	axis?: ChartValueAxisId
	/**
	 * Dashes the connecting stroke of this series instead of drawing it solid. It is
	 * a second identity channel beside color, so two lines sharing one chart tell
	 * apart beyond hue. They stay tellable apart in print, or under color-vision
	 * deficiency. Reuses the reference-line dash, keeping the two dash idioms one
	 * pattern. Only the stroke changes. The series keeps its point markers, legend
	 * chip, tooltip, crosshair snap, and keyboard behavior. An area series' fill
	 * wash stays solid under its dashed edge. A bar series has no stroke to dash, so
	 * it ignores this. Under `animate` the draw-on reveal still plays.
	 * @defaultValue false
	 */
	dashed?: boolean
}

/**
 * A combo-chart series also names the mark it draws with. On the one shared
 * value axis the bars sit at the back, the translucent area washes ride over
 * them, and the lines draw on top.
 */
export type ComboChartSeries<T> = ChartSeries<T> & {
	/** Draw this series as bars, as a line, or as a filled area. */
	type: 'bar' | 'line' | 'area'
}

/**
 * The one series a pie or donut sweeps: `xKey` names each slice, `yKey` holds
 * its positive share. There is no color override, because slice colors follow
 * the categories rather than the series: the `colors` of the chart maps a
 * category to its color. There is no axis binding, since a pie
 * has none. There is no dashed stroke either, since a slice is a filled wedge
 * with no connecting line.
 */
export type PieChartSeries<T> = Omit<ChartSeries<T>, 'color' | 'axis' | 'dashed'>

/**
 * One scatter series: numeric fields on both axes, each row one point. Unlike
 * the band-axis charts the x field is read as a number and positioned on a
 * linear scale. Rows therefore need no shared category set, arrive in any
 * order, and can repeat an x value. An optional `sizeKey` adds the bubble
 * encoding.
 *
 * @remarks Both fields are read as numbers by the rule the grid sorts by: a
 * number passes through, and a numeric string parses, with grouping, a currency
 * symbol, a percent, or an accounting negative (`$1,200`, `(50)`). A `null`, a
 * blank, or a value that does not parse on either field drops the point, never
 * the scale. Agent-generated or otherwise ragged datasets therefore degrade to
 * the points that parse.
 */
export type ScatterChartSeries<T> = Pick<ChartSeries<T>, 'yKey' | 'yName' | 'color'> & {
	/** The field holding each point's numeric x position. */
	xKey: DataKey<T>
	/**
	 * The field holding the name of each point, such as the state that a disc
	 * stands for. The tooltip, the data table, and the CSV read the name before
	 * the value of its point, as `Ohio: 34`. The keyboard cursor speaks it first.
	 * A point whose name is `null` or blank reads with no name.
	 */
	nameKey?: DataKey<T>
	/**
	 * The field sizing each point: the bubble encoding. The area of a disc is in
	 * proportion to its size. The largest size across every sized series takes
	 * the `maxSize` diameter, so one size draws one area in each series. A small
	 * size takes at least the `size` diameter, so its disc stays visible.
	 * {@link BubbleChartSeries.sizeKey} gives the rule for a size of zero, a
	 * negative size, and a size that is not finite.
	 */
	sizeKey?: DataKey<T>
	/**
	 * Tooltip and data-table name for the size measure.
	 * @defaultValue the `sizeKey` field name.
	 */
	sizeName?: string
	/**
	 * Smallest bubble diameter, in px.
	 * @defaultValue 8
	 */
	size?: number
	/**
	 * Largest bubble diameter, in px. Without it, the largest bubble follows the
	 * frame: a tenth of the shorter side of the frame, and at least 28 px. The
	 * size measure thus gets more range in a large frame.
	 * @defaultValue a tenth of the shorter side of the frame, and at least 28
	 */
	maxSize?: number
}

/**
 * A bubble series is a scatter series whose size encoding is required: every
 * point carries the third measure `sizeKey` reads.
 */
export type BubbleChartSeries<T> = ScatterChartSeries<T> & {
	/**
	 * The field sizing each point; the bubble chart's third measure. A size sets
	 * the disc as follows:
	 *
	 * - A size of zero draws the smallest disc, at the series' `size` diameter.
	 * - A negative size draws no disc. The point takes no part in the largest
	 *   size, the hit test, or the keyboard stops. The tooltip of its x column
	 *   and the data table still read it.
	 * - A size that is not finite (`null`, blank, or text that does not parse)
	 *   draws the smallest disc too. The point stays, and is not dropped.
	 */
	sizeKey: DataKey<T>
}

/**
 * The props every chart shares: the data plus the frame's sizing, legend,
 * tooltip, and animation switches. Each chart type extends this with its own
 * `series` shape and mark-specific switches: intersect more props on to grow
 * the config.
 *
 * Requires an accessible name (`aria-label` or `aria-labelledby`): every plot
 * is `role="img"`, so assistive tech needs a name for it.
 *
 * @internal
 */
export type ChartBaseProps<T> = AccessibleName & {
	/** The rows to plot. An empty array renders an empty frame. */
	data: T[]
	/**
	 * A heading drawn above the plot: the chart's own title, distinct from the
	 * accessible name the `role="img"` region carries for assistive tech. It sits
	 * inside the aspect box, so the drawing fills the height it leaves. A heatmap
	 * keeps the ratio of its grid, so its header adds height above the grid. The
	 * title truncates to one line with a reveal tooltip. At the spark tier the header
	 * leaves the flow, and shows as a centered overlay on hover or focus. A
	 * sparkline therefore stays pure marks until a reader asks what it is.
	 * Escape removes the veil until the chart is neither hovered nor focused.
	 */
	title?: string
	/**
	 * A subheading under the {@link ChartBaseProps.title | title}, muted and
	 * smaller: a unit, a period, a caveat. It truncates the same way and shares
	 * the spark header's hover / focus veil.
	 */
	subtitle?: string
	/**
	 * Frame width in px. Omitted, the chart measures its container and fills
	 * it; pass a width for a fixed frame (and for deterministic SSR output).
	 * @remarks Without `width`, the frame is a query container at the full width
	 * of its parent, so its content gives it no width. Give it a parent with a
	 * definite width. In a parent that sizes to its content, the chart gets only
	 * the width that the other content of that parent gives. A categorical
	 * `legend` at `left` or `right` goes beside the plot only at a frame width of
	 * 24rem (`@sm`) or more. Below that width, the legend stacks under the plot.
	 * The side legend of a pie or a donut does the same, and below `@sm` it is a
	 * row under the pie that wraps, so the chart gets taller and the pie keeps
	 * its size.
	 *
	 * Until the frame measures its width, it paints its shell and the box of
	 * the plot. A vertical bar, line, area, or combo chart, or a heatmap, whose
	 * height follows its width also paints its axes and its marks at rest in
	 * that box, laid out by CSS at the width of the box. A stacked, tracked, or cell bar, a
	 * textured wash, and a chart whose labels change at many widths wait for
	 * the measure, as does a filled line with no axes, such as at the spark
	 * tier. A heatmap paints its cells, and the labels of an axis that change
	 * at many widths wait for the measure. Each other chart paints no SVG and no
	 * placeholder there. After the
	 * measure, the axes and the marks draw at the measured width. The marks
	 * that the server painted do not play the reveal. A parent of definite
	 * height that caps the box can change the ticks at the measure.
	 */
	width?: number
	/** Frame height in px; wins over `aspectRatio` when set (a free-form fixed height). */
	height?: number
	/**
	 * The ratio of the width to the height: a `width / height` number, a `"16/9"`
	 * string, or `false` to fall back to the frame's own height policy. Ignored
	 * when an explicit `height` is given.
	 * @remarks A stacked (top / bottom) legend folds into the ratio, so it
	 * describes the whole chart. A legended chart set to `16/9` fills a 16:9 tile
	 * without the band spilling past it. The plot takes the space the band's
	 * natural height leaves. A side (left / right) legend instead bands beside the
	 * plot at its own width. The ratio then describes the plot alone, and the
	 * drawing holds it regardless of the panel. The side legend of a pie or a
	 * donut is the exception: from `@sm`, the ratio describes the whole chart,
	 * and the pie is a square next to the legend. Below `@sm`, the legend wraps
	 * under the pie, and the chart takes no ratio. It holds through CSS from the width
	 * alone (no container-height measurement) either way. Cartesian charts default to
	 * `'16/9'`; pie and donut default to a square, fitting height to their own
	 * content when callout labels are on, and to `'16/9'` with a side legend.
	 *
	 * The ratio gives the preferred height. A parent of definite height that is
	 * shorter caps the chart: the chart stays in the box, and the drawing takes
	 * the capped height. The header and the legend keep the layout of the
	 * preferred height, so the cap does not change them. A taller parent, or a
	 * parent of auto height, leaves the preferred height. Thus a chart in a box that narrows also gets shorter.
	 * A box that can take the height of its content, such as a dashboard tile in
	 * the re-pack of a narrow board, does not cap the chart. The chart claims the
	 * preferred height there with `data-content-height`.
	 * A taller cell of a grid or a flex row does not stretch the chart.
	 * To fill more room, size the chart itself, such as with `flex-1` in a flex
	 * column of definite height. The drawing then fills that room. This applies to
	 * a ratio with no legend, a legend above or below, or a `beside` panel.
	 * A value axis along the height keeps the ticks of the preferred height in
	 * that room, so its ticks do not change at the measure.
	 * In a column of auto height, the ratio still gives the height. Use
	 * a ratio, not `false`, for a chart in a box of fixed height, such as a
	 * dashboard tile.
	 *
	 * With `false` and no `height`, the chart fills the height of its container,
	 * also where that height is more than the width gives.
	 * It then clips at the edges of that box. A touch target that reaches past a
	 * legend control thus adds no scroll range to a box that scrolls, such as the
	 * content box of a dashboard tile.
	 *
	 * The container must have a definite height, such as a fixed height or a grid
	 * area. The chart has no height of its own, so it draws nothing in a box of
	 * auto height. A flex item that grows in a column of auto height is not a
	 * definite height either. WebKit can give the chart a height of 0 there after
	 * a resize, so put the chart in a box with `grid`.
	 */
	aspectRatio?: ChartAspectRatio
	/**
	 * Shows the legend. Defaults to on for two or more series (or slices) and off
	 * for one: a single series is already named by the chart's accessible name.
	 * Forced on for a lone series (or slice), its single entry is still a live
	 * switch. Toggling it off empties the chart, and the forced-on legend holds the
	 * switch that brings it back. An entry that the reader switched off holds the
	 * default legend open, so the switch that brings its marks back stays when the
	 * other entries go. A placement moves it:
	 *
	 * - A row under the plot (`'bottom'`, the default) or above it (`'top'`),
	 *   centered at all widths.
	 * - A column panel beside it (`'left'` / `'right'`). It sits side by side once
	 *   the chart's own container is wide enough for both, and stacks under the
	 *   plot below that width.
	 *
	 * The object form ({@link ChartLegendOptions}) names a
	 * `placement` and an `inert` flag together: an inert legend is a static key,
	 * its switches shed.
	 */
	legend?: boolean | ChartLegendPlacement | ChartLegendOptions
	/**
	 * The controlled set of the legend items that are switched off, by the key
	 * of each item. Pair it with {@link ChartBaseProps.onHiddenItemsChange}.
	 * Omitted, the legend owns the set.
	 *
	 * The key of a series is its `yKey`. On a scatter chart, it is
	 * `` `${xKey}:${yKey}` ``. On a pie or a donut, the key of a slice is its
	 * category label, `String(datum[xKey])`. When two items have the same key,
	 * the first item keeps the key. Each next item takes
	 * `` `\u0000${n}\u0000${key}` ``, where `n` counts the earlier items with
	 * that key. A key that names no item hides nothing.
	 *
	 * A switch stays with its item, not with its position. When a change to
	 * `series` or `data` moves an item, the item stays on or off. Use the set to
	 * mirror the legend of one chart onto another, or to keep what a reader
	 * switched off. It sits beside `legend` and not in the object form of
	 * `legend`, so `legend={true}` keeps working. A chart with no legend, or
	 * with an `inert` legend, has no switches, but the set still hides its
	 * items.
	 */
	hiddenItems?: ReadonlySet<string>
	/**
	 * The set of hidden item keys at mount, when
	 * {@link ChartBaseProps.hiddenItems} is omitted.
	 * @defaultValue an empty set
	 */
	defaultHiddenItems?: ReadonlySet<string>
	/**
	 * Fires when the legend switches an item on or off, with the next set of
	 * hidden item keys ({@link ChartBaseProps.hiddenItems}). It fires whether
	 * or not the set is controlled. An `inert` legend has no switches and never
	 * fires it.
	 */
	onHiddenItemsChange?: (hiddenItems: ReadonlySet<string>) => void
	/**
	 * The tooltip naming the pointed series or slice. `true` (the default) tracks
	 * the pointer; `false` drops it. The object form keeps it on and sets how it
	 * opens. `{ trigger: 'hover' }` tracks the pointer. `{ trigger: 'click' }` pins
	 * the readout to a click and gives the plot a pointer cursor, dismissing on a
	 * second click of the same mark.
	 *
	 * The tooltip also gates keyboard navigation of the plot. Two charts keep the
	 * navigation with the tooltip off. A chart with a click callback keeps it, so
	 * Enter and Space can fire the callback. A chart with a function for
	 * `contextMenu.items` keeps it, so a menu key can open on a mark. Each arrow key that moves the cursor onto a point
	 * speaks the readout of that point through a polite live region, because
	 * the tooltip is `aria-hidden`. A key that moves the cursor onto a
	 * reference line speaks the label and the value of that line. A pointer
	 * hover speaks nothing.
	 *
	 * The pointer reads each line of the data and each reference line within
	 * 16 px of it. A line stays in reach 2 px farther out, so a pointer that
	 * shakes on the edge does not flip the readout. The lines in reach stay lit,
	 * and the other marks recede. The tooltip reads the category, with a row
	 * for each reference line in reach. With only lines at a value in reach,
	 * the tooltip of the first line reads each of them.
	 *
	 * Escape closes the pointer readout wherever the focus is (WCAG 1.4.13).
	 * The readout stays closed until the pointer leaves or reads another
	 * category, or another cell on a heatmap. Under the click trigger, a click
	 * on another band opens the readout there.
	 * @defaultValue true
	 */
	tooltip?: boolean | ChartTooltipOptions
	/**
	 * Animates the marks in on mount, honoring `prefers-reduced-motion`. In a
	 * chart that the client mounts, the first marks of a bar, line, area, combo,
	 * pie, or donut chart enter through CSS `@starting-style`. Such a chart that
	 * the server painted keeps its first marks at rest. Motion plays each later
	 * reveal, through the `MotionRoot` primitive. Where present, the reference rules
	 * rise along the value axis to their values. Off by default: a static
	 * dashboard of charts stays a plain-SVG tree with no motion runtime work.
	 *
	 * A change to the underlying data replays that reveal out-then-in. The outgoing
	 * marks run it in reverse: bars shrink to the baseline, lines un-draw, points
	 * pop out, the pie un-sweeps, value labels fade. The new data then reveals
	 * normally, so a re-query (say a dashboard filter change) transitions rather
	 * than snapping. A resize or a legend toggle is not a data
	 * change and updates in place; a reduced-motion preference skips straight to
	 * the new data. Scatter and bubble charts do not replay on a data change. On a
	 * pie or a donut, a legend toggle turns the slices to their new shares: a
	 * hidden slice shrinks to nothing, and a shown slice grows from its place.
	 * On the other charts, a series that a legend toggle hides runs its reveal in
	 * reverse, and the rest of the chart holds its place until the series leaves.
	 * Then the layout closes the gap. A series that a toggle shows reveals in the
	 * room that the layout makes for it. A reference rule that its legend chip
	 * hides falls back to the baseline and fades, and the value axis keeps its
	 * scale until the rule leaves.
	 * @defaultValue false
	 */
	animate?: boolean
	/**
	 * Hatches the filled marks of each series with a slot-keyed texture. It is a
	 * second identity channel beside color. Bars, areas, and slices therefore stay
	 * tellable apart in print, under severe color-vision deficiency, or wherever
	 * color is unreliable. The texture also engages automatically under
	 * `forced-colors` (Windows High Contrast) and print even when this is off, where
	 * the color channel is already gone. On-screen color rendering is never changed
	 * by that fallback. Line strokes carry no fill, so a pure-line series is
	 * unaffected.
	 * @defaultValue false
	 */
	texture?: boolean
	/** Formats tick and tooltip values; defaults to integer/fraction formatting in the `<LocaleProvider>` locale. */
	formatValue?: (value: number) => string
	/**
	 * The right-click context menu. By default a chart offers three groups:
	 *
	 * - Fullscreen, a live interactive copy in a large dialog.
	 * - View data and Copy data, where a data readout exists. View data shows the
	 *   values in a table in a dialog.
	 * - Downloads: PNG and JPG (legend included), and CSV where a data readout
	 *   exists.
	 *
	 * A touch screen has no right-click, so there a touch hold on the chart
	 * opens the same menu. A finger that moves before the hold fires scrolls the
	 * page as before. Set `button: true` to also show a menu button where the
	 * primary pointer is coarse. The button sits at the end of the chart header,
	 * or in the header row of the box around the chart, such as a dashboard tile
	 * (`primitives/header`). A chart that draws no inline header, such as a
	 * chart with no title or a spark chart, puts it in the top end corner of the
	 * chart.
	 *
	 * Pass the options to add custom `items` (each a `{ label, icon, onAction }`).
	 * Place them `'before'` or `'after'` the defaults, or show them in place of
	 * the defaults with `insert: 'replace'`. A separator divides the two groups
	 * when both show. Set `downloadLegend: false` to export images without the
	 * legend. `false` disables the menu and the hold, leaving the browser's
	 * native menu.
	 * @defaultValue true
	 * @see {@link ChartContextMenuOptions}
	 */
	contextMenu?: boolean | ChartContextMenuOptions
	className?: string
}

/**
 * The frame switches the cartesian charts (Bar / Line / Area / Combo) add on
 * top of {@link ChartBaseProps}: the axes, gridlines, value-domain pins, and
 * the hover crosshair.
 *
 * @internal
 */
export type CartesianFrameProps = {
	/**
	 * The ratio of the width to the height: a `width / height` number, a `"16/9"`
	 * string, or `false` to fall back to the frame's own height policy. An
	 * explicit `height` wins over it. {@link ChartBaseProps.aspectRatio} gives
	 * the full rules.
	 * @defaultValue '16/9'
	 */
	aspectRatio?: ChartAspectRatio
	/**
	 * The chart's axes. `true` (the default) draws the value and category axes
	 * at their defaults; `false` drops the axis chrome, gridlines included, for a
	 * bare-marks plot.
	 * The object form configures each axis under its own key, matching the names a
	 * series' `axis` binding uses. The category axis is `x`
	 * (`{ type, format, separator, title }`), and a value axis is `y` or `y2`
	 * (`{ min, max, format, title, grid }`). An omitted key keeps that axis's
	 * defaults, so a chart names only the axes it tunes. `priority` names the
	 * axis that keeps its labels in a frame with no room for the labels of both.
	 * @defaultValue true
	 * @see {@link ChartCartesianAxesOptions}
	 */
	axes?: boolean | ChartCartesianAxesOptions
	/**
	 * Shows the legend. Defaults to on for two or more entries and off for one:
	 * a single series is already named by the chart's accessible name. The
	 * entries are the series and the reference rules that the legend names
	 * (`references`). Forced on for a lone series, its single entry is still a
	 * live switch. Toggling it off empties the chart, and the forced-on legend
	 * holds the switch that brings it back. An entry that the reader switched off
	 * holds the default legend open, so the switch that brings its marks back
	 * stays when the other entries go. A placement moves it:
	 *
	 * - A row under the plot (`'bottom'`, the default) or above it (`'top'`),
	 *   centered at all widths.
	 * - A column panel beside it (`'left'` / `'right'`). It sits side by side once
	 *   the chart's own container is wide enough for both, and stacks under the
	 *   plot below that width.
	 *
	 * The object form ({@link ChartCartesianLegendOptions}) names a `placement`,
	 * an `inert` flag, and `references` together. An inert legend is a static
	 * key, its switches shed. `references` names the reference rules in the
	 * legend in place of their labels on the plot, as chips or as notes. Above or
	 * below the plot, the rules sit under the chart, out of its aspect box. In a
	 * side panel, they take a section under the series. A legend that is off
	 * names no rule, so each rule keeps its label.
	 */
	legend?: boolean | ChartLegendPlacement | ChartCartesianLegendOptions
	/**
	 * Draws a hover crosshair. `true` (the shorthand) draws both rules: a horizontal
	 * value rule and a vertical category rule. A {@link ChartCrosshairOptions} object snaps
	 * them to the nearest point (`snap`), or drops one (`x` / `y` set `false`).
	 * Opt-in: nothing is drawn unless set.
	 */
	crosshair?: boolean | ChartCrosshairOptions
	/**
	 * Reference lines drawn across the plot. A {@link ChartReferenceValue} sits
	 * at a fixed value: a target, a threshold, or an average the marks read
	 * against. Its value folds into the domain, so an off-data line stays
	 * on-frame. A {@link ChartReferenceCategory} sits at a category: an event
	 * such as a release on a trend. A {@link ChartReferenceCallout} draws its
	 * label in a badge past the outermost mark of its category, such as a change
	 * over a bar. The rules draw over the marks, so a mark
	 * crossing one stays legible. Where the legend shows, each value rule also
	 * names itself in it as a switch that toggles the rule. A rule that the
	 * legend names in place of its label (`legend` of the rule, or
	 * `legend.references`) takes a switch there too, a category rule included.
	 *
	 * Where the axes draw and a value axis draws no tick labels, as in a box
	 * that labels the category axis alone, each value rule on it shows its
	 * value alone in a standing label, so that the rule reads without the axis.
	 * Under `labels.references`, the rule shows its usual label. A rule that
	 * the legend names in place of its label (`legend` of the rule, or
	 * `legend.references`) takes none.
	 *
	 * The keyboard cursor stops on each value rule as it roves the value axis. A
	 * key that moves the cursor onto a rule speaks its label and its value through
	 * a polite live region, or its value alone where it has no label. A category
	 * rule takes no stop: the cursor speaks its label and its description with
	 * the readout of its category.
	 */
	references?: ChartReferenceLine[]
	/**
	 * Fires when a click lands on a category's band, with the category's label,
	 * its data index, and the {@link ChartPress} that selected it. The whole band is the target, the same generous hit the
	 * tooltip reads. The cross-filter hook: a dashboard toggles a filter on the
	 * clicked category and narrows its neighbors. Coexists with the tooltip on
	 * either trigger (a `'click'`-triggered readout still pins). It carries a
	 * pointer cursor across the plot, so the marks read as clickable. On a touch
	 * screen, a tap fires it on either trigger and opens no readout. A touch reads
	 * nothing from the chart: "View data" in the chart menu shows the data. On
	 * the keyboard, Enter and Space on the plot fire it for the category under the
	 * cursor. Space then does not scroll the page.
	 */
	onCategoryClick?: ChartItemClick
	/**
	 * Fires when the reader finishes a range of categories, with each category
	 * from the first to the last in the order of the data, and the
	 * {@link ChartPress} that drew it. A category is the raw value that
	 * `onCategoryClick` reports. Set it to turn the range on.
	 *
	 * A mouse drags across the plot. A finger or a pen drags sideways, and a
	 * swipe up or down still scrolls the page. On a horizontal bar chart a finger
	 * only taps, because its categories run down the page. On the keyboard, Shift
	 * with an arrow, Home, or End extends a range from the cursor, Enter or Space
	 * finishes it, and Escape drops it. A press that does not drag stays a click.
	 *
	 * The chart holds no selection. Give the categories back in
	 * {@link CartesianFrameProps.selectedCategories | selectedCategories}. A chart
	 * with no bars then shows them as a band behind the marks. `selection` sets
	 * the color of the band.
	 */
	onCategoryRangeSelect?: (categories: readonly string[], press: ChartPress) => void
	/** The look of the selection that {@link CartesianFrameProps.onCategoryRangeSelect | onCategoryRangeSelect} draws. */
	selection?: ChartSelectionOptions
	/**
	 * The categories that read as selected. Their marks keep full strength, and
	 * the marks of each other category recede with the dim of a legend hover. A
	 * hover never re-lights a mark while a selection is held; the tooltip still reads it.
	 *
	 * Pair it with {@link CartesianFrameProps.onCategoryClick | onCategoryClick}
	 * to hold a selection, for example the source of a dashboard cross-filter.
	 * Each value matches the raw category that `onCategoryClick` reports, as text.
	 * An empty list, or no list, selects nothing, and each mark reads at full strength.
	 *
	 * The keyboard cursor says "selected" on a step onto a selected category,
	 * and so does the row of the category in the visually-hidden data table.
	 * After Enter or Space, a change of the selection for the category under the
	 * cursor speaks its new state.
	 */
	selectedCategories?: readonly string[]
}

/**
 * Props shared by the cartesian charts (Bar / Line / Area): the base plus the
 * cartesian frame switches and the series list. Combo composes the same
 * pieces with its own series type.
 *
 * @internal
 */
export type CartesianChartProps<T> = AccessibleName &
	Omit<ChartBaseProps<T>, 'aria-label' | 'aria-labelledby' | 'aspectRatio' | 'legend'> &
	CartesianFrameProps & {
		/** The series to plot, one mark set each; slot colors follow this order. */
		series: ChartSeries<T>[]
	}

/**
 * One readout row: a series with its swatch and the pre-formatted value per
 * category (an em-dash where the datum is non-finite).
 *
 * @internal
 */
type ChartReadoutRow = {
	/**
	 * The series' index in the caller's list, so the tooltip can tell the
	 * emphasized row from the rest. It is absent on readouts whose rows aren't
	 * series (a pie's slices, a heatmap's rows), where no row is singled out.
	 */
	index?: number
	label: string
	/** Class carrying the series color on `currentColor`; empty for a raw color, which inks inline. */
	swatchClass: string
	/** A raw series color inked inline on the swatch's `currentColor`; unset for a palette slot. */
	swatchColor?: string
	/**
	 * The swatch of each category, where the color follows the category, as on
	 * a pie slice or a seat group. Each entry overrides `swatchClass` and
	 * `swatchColor` for its cell.
	 */
	swatches?: Pick<ChartReadoutRow, 'swatchClass' | 'swatchColor'>[]
	/** Swatch shape, mirroring the mark. */
	swatch: 'rect' | 'line'
	/**
	 * Whether the mark keeps its hue under forced colors, as a seat disc does,
	 * so the swatch keeps it too.
	 * @defaultValue false
	 */
	inked?: boolean
	/** Formatted value per category index. */
	values: string[]
}

/**
 * A note on one category in a readout: the label and the description of a
 * category reference line at it, keyed by a line swatch in the color of
 * its rule.
 *
 * @internal
 */
export type ChartReadoutNote = {
	/** The key of the rule ({@link ruleKeys}), unique in the chart. */
	key: string
	/** The index of the rule in the `references` prop, which its emphasis keys on. */
	index: number
	/** The label of the rule, or its description where it has no label. */
	text: string
	/** The description of the rule, after its label. */
	description?: string
	/** Class carrying the rule color on `currentColor`; empty for a raw color, which inks inline. */
	swatchClass: string
	/** A raw rule color inked inline on the swatch's `currentColor`; unset for a palette slot. */
	swatchColor?: string
	/** Whether the rule is dashed, which its swatch mirrors. */
	dashed: boolean
	/** The direction of the rule on the plot, which its swatch mirrors. */
	orientation: Orientation
}

/**
 * The values a chart exposes off the marks: category labels crossed with one
 * row per series. The tooltip reads one column on hover; the visually-hidden
 * table renders all of it for assistive tech, so no value is gated behind a
 * pointer.
 *
 * @internal
 */
export type ChartReadout = {
	/**
	 * The text of the corner cell above the categories, in the data table and the
	 * CSV header. The heatmap names its value there, because its rows are not
	 * series and every cell holds the same measure. Absent, the corner is empty.
	 */
	corner?: string
	categories: string[]
	rows: ChartReadoutRow[]
	/**
	 * The notes on each category, aligned with `categories`: the category
	 * references at it. The tooltip shows them under the rows, and the keyboard
	 * cursor speaks them. The data table does not read them, because the
	 * visually-hidden reference list names each rule.
	 */
	notes?: ChartReadoutNote[][]
}

/**
 * A chart's readout as a cached thunk ({@link once}), not a value. Building one
 * formats every category × series cell through `Intl`, which at dense sizes
 * costs more than drawing the marks. Nothing on the mount-critical render can
 * therefore materialize it. The first consumer that needs the values calls the
 * thunk off that path, and every later reader shares the cache. That consumer
 * is a hover's tooltip, the deferred data table, or a CSV export. A chart that
 * can cheaply tell it has no readout passes `null` in its place. Presence
 * therefore still gates the tooltip and table without a build.
 *
 * @internal
 */
export type ChartReadoutSource = () => ChartReadout | null
