/**
 * The most ticks that a value axis aims for. The height of the plot box can
 * lower the count. The tick step snaps to 1, 2, or 5 times a power of ten, so
 * the count does not follow the density step.
 *
 * @internal
 */
export const TICK_TARGET = 4

/** Bar thickness ceiling; the band's leftover stays air, never fill. @internal */
export const BAR_MAX_WIDTH = 24

/** Radius of a bar's rounded data end; the baseline end stays square. @internal */
export const BAR_END_RADIUS = 4

/** Surface-color gap between touching marks: adjacent bars, pie slices. @internal */
export const MARK_GAP = 4

/**
 * The most of the length of a stacked segment that its gaps can take. A short
 * segment shrinks its gaps to this share, so it keeps the rest of its length.
 *
 * @internal
 */
export const SEGMENT_GAP_LIMIT = 0.5

/** Line series stroke width. @internal */
export const LINE_STROKE_WIDTH = 2

/** Line point-marker radius (≥ 5.5 so the dot stays legible). @internal */
export const MARKER_RADIUS = 5.5

/** Surface-color ring around point markers crossing other marks. @internal */
export const MARKER_RING_WIDTH = 2

/** The reach of a drawn point marker from its center: its radius and half its ring. @internal */
export const MARKER_REACH = MARKER_RADIUS + MARKER_RING_WIDTH / 2

/** The area wash's opacity, sitting the fill under its line without muddying it. @internal */
export const AREA_FILL_OPACITY = 0.16

/**
 * Estimated glyph advance of a `text-sm` tick-label character, for the y-gutter
 * estimate: the size {@link k.tick} renders at. Sized a touch above a bare
 * tabular digit, so a compact label's proportional suffix (`K` / `M`, wider than
 * a digit) still clears the frame. {@link GUTTER_EDGE_PAD} absorbs the rest of
 * that variance. Stays under {@link LABEL_CHAR_WIDTH}, which reserves for fully
 * proportional category labels. @internal
 */
export const TICK_CHAR_WIDTH = 8.5

/**
 * Estimated glyph advance of a proportional category label's character, for the
 * y-gutter estimate when band labels (not tabular value ticks) line it (the
 * heatmap's rows). It is the fallback before the labels are measured. Wider than {@link TICK_CHAR_WIDTH}. Category labels are
 * proportionally set and often capital-initial. A tabular-digit width therefore
 * under-reserves the gutter. The widest label, a leading `M` or `W`, crosses the
 * frame's left edge and clips.
 *
 * @internal
 */
export const LABEL_CHAR_WIDTH = 9

/** Air between the y tick labels and the plot edge. @internal */
export const GUTTER_GAP = 8

/**
 * Slack between the frame edge and the widest label, absorbing per-char estimate
 * error. That includes a compact label's wide `K` / `M` suffix, which a single
 * per-char advance under-counts on a short label.
 *
 * @internal
 */
export const GUTTER_EDGE_PAD = 6

/** Y-gutter clamp so extreme labels can't crowd out the plot; roomy enough for currency strings. @internal */
export const GUTTER_MAX = 96

/**
 * The widest measured category label that the y gutter holds: {@link
 * GUTTER_MAX} less the {@link GUTTER_GAP}. A wider label is cut with an ellipsis
 * to fit it, and the tooltip and the data table show the full label.
 *
 * @internal
 */
export const GUTTER_LABEL_ROOM = GUTTER_MAX - GUTTER_GAP

/**
 * The share of the frame width that a gutter of name labels can take, at most
 * {@link GUTTER_MAX}. Thus one long name cannot take the plot of a narrow chart.
 *
 * @internal
 */
export const GUTTER_SHARE = 1 / 3

/**
 * The fewest characters, less the spaces, that a name label keeps when it is
 * cut. A shorter cut is a stub that a reader cannot use, so the axis shows no
 * labels.
 *
 * @internal
 */
export const LEGIBLE_CHARS = 5

/** Height reserved under the plot for the x tick labels. @internal */
export const X_AXIS_HEIGHT = 24

/**
 * Air inset at each end of a framed chart's band axis. It holds the first and
 * last category centers, their marks and tick labels, off the plot's sides. An
 * edge label therefore never crowds the value gutter it sits beside, and the
 * endpoint marks breathe rather than riding the frame. A spark chart insets by its mark
 * reach instead (see {@link CartesianLayoutInput.markInset}); this is the framed
 * margin, wider than any mark's overhang. @internal
 */
export const BAND_EDGE_PAD = 16

/**
 * Degrees a category label tilts under `'rotate'` ({@link ChartCategoryAxis.tickLayout}),
 * once it would otherwise be thinned. It is negative, so the label reads rising
 * left to right, its near end tucked under the tick.
 *
 * @internal
 */
export const TICK_ROTATION_ANGLE = -35

/**
 * Height reserved under the plot for a tilted run of category labels, in place
 * of {@link X_AXIS_HEIGHT}. It is flat like that one, and not sized off label
 * content. A label long enough to need thinning already runs well past what any
 * one gutter estimate would cleanly bound.
 *
 * @internal
 */
export const TICK_ROTATION_HEIGHT = 56

/**
 * Vertical footprint of one `text-sm` category label stacked in a horizontal
 * chart's left axis. It is the label's line box, for thinning band labels by
 * column room the way {@link TICK_CHAR_WIDTH} thins them by row room.
 *
 * @internal
 */
export const BAND_LABEL_HEIGHT = 16

/**
 * The most lines a category label takes under `'wrap'`
 * ({@link ChartCategoryAxis.tickLayout}). A longer label ends its last line
 * with an ellipsis.
 *
 * @internal
 */
export const TICK_WRAP_LINES = 3

/**
 * Air above the plot so the top tick label and markers stay inside the frame.
 * A tick label centers on its tick, so half of its text box goes above the
 * plot. In the font of ui at `text-sm`, that half is 9 px.
 *
 * @internal
 */
export const PLOT_TOP_PAD = 9

/**
 * Air below the plot for the floor value-tick label's lower half, when the band
 * axis is dropped. A short frame keeps its value gutter but sheds its band row.
 * It is the mirror of {@link PLOT_TOP_PAD} for the ceiling tick. The zero label
 * therefore clears the frame edge, instead of clipping where
 * {@link X_AXIS_HEIGHT} would otherwise have covered it.
 *
 * @internal
 */
export const FLOOR_LABEL_PAD = 9

/** Band a value-axis title adds to its gutter: one `text-xs` line box plus a breath of air. @internal */
export const AXIS_TITLE_BAND = 16

/** Air between a value-axis title and the tick labels it sits beside, so the two never crowd. @internal */
export const AXIS_TITLE_GAP = 8

/** Smallest bubble diameter, so the least point stays legible. @internal */
export const BUBBLE_MIN_DIAMETER = 8

/**
 * Largest bubble diameter in a small frame: roomy enough to read, small enough
 * that bubbles rarely swallow the plot. A larger frame gives the largest bubble
 * {@link BUBBLE_MAX_SHARE} of its shorter side instead.
 * @internal
 */
export const BUBBLE_MAX_DIAMETER = 28

/**
 * The part of the shorter side of the frame that the largest bubble takes, where
 * that part is more than {@link BUBBLE_MAX_DIAMETER}. The size measure thus gets
 * more range in a large frame, and a small frame keeps the fixed diameter.
 * @internal
 */
export const BUBBLE_MAX_SHARE = 0.1

/** Sized bubbles fill translucently so overlapping points stay severally readable. @internal */
export const BUBBLE_FILL_OPACITY = 0.8

/** Air around a scatter point that still counts as pointing at it. @internal */
export const SCATTER_HIT_SLACK = 3

/** Reference-rule stroke width: firm enough to read cleanly over the marks it crosses. @internal */
export const REFERENCE_STROKE_WIDTH = 2

/** The length of one dash of a reference rule. @internal */
export const REFERENCE_DASH_ON = 6

/** The gap between two dashes of a reference rule. @internal */
export const REFERENCE_DASH_OFF = 4

/** Reference-rule dash: coarser than a hairline, so the rule reads as a deliberate annotation. @internal */
export const REFERENCE_DASH = `${REFERENCE_DASH_ON} ${REFERENCE_DASH_OFF}`

/** The length of one dash and the gap after it. @internal */
export const REFERENCE_DASH_PERIOD = REFERENCE_DASH_ON + REFERENCE_DASH_OFF

/**
 * The one spacing scale of chart labels, step one: the least clear space
 * between a label and a thing beside it. A reference rule stops this far from
 * a label or a point marker that breaks it. Stacked labels sit this far apart,
 * and a label keeps this far inside the plot. @internal
 */
export const LABEL_GAP = 4

/**
 * The spacing scale of chart labels, step two: two gaps. A value label sits
 * this far from its point. A reference label keeps this much clear space from
 * each other rule and from the top and bottom edges of the plot, where a free
 * spot has it. @internal
 */
export const LABEL_ROOM = 2 * LABEL_GAP

/**
 * The height of a callout (`mark: 'callout'` of a category reference): the
 * height of a `Badge` at its `xs` step, which the callout draws.
 *
 * @internal
 */
export const CALLOUT_HEIGHT = 28

/**
 * The inline padding at each side of the label of a callout, and a little
 * slack for the medium weight of the badge text, which the measure of the
 * chart label face does not have.
 *
 * @internal
 */
export const CALLOUT_PAD = 7

/** The width that the icon of a callout adds: the icon of an `xs` badge and its gap. @internal */
export const CALLOUT_ICON = 18

/** The space between a callout and the end of its mark. @internal */
export const CALLOUT_GAP = 6

/**
 * The room that a callout takes past the end of its mark on the value axis, in
 * a vertical chart: the badge and the gap.
 *
 * @internal
 */
export const CALLOUT_ROOM = CALLOUT_HEIGHT + CALLOUT_GAP

/** The inset of a value label inside its bar, from the baseline end and the leading side. @internal */
export const BAR_LABEL_INSET = 8

/** The line box of a value label inside a bar, in the label face (`text-xs`). @internal */
export const BAR_LABEL_HEIGHT = 16
