/**
 * The legend schema: the placement and object-form configs a categorical
 * chart's `legend` prop accepts, plus the resolver and the show / side
 * predicates every engine reads.
 */

import { resolveOption } from '../../utilities/resolve-option'

/**
 * Where a chart's legend sits around the plot. It is a row above or below it,
 * centered at all widths. It is otherwise a column panel beside it. That panel
 * sits side by side once the chart's own container is wide enough for both,
 * and stacks under the plot below that width. From that width, the panel of a
 * pie or a donut sits next to the pie and takes the height of the plot. Its
 * entries fill a column, then a second column. Below that width, it is a row
 * under the pie that wraps. Either way, the entries that do not fit open from
 * a `+N` chip. `left` and `right` are
 * physical sides, so they hold in a right-to-left page too.
 */
export type ChartLegendPlacement = 'top' | 'bottom' | 'left' | 'right'

/**
 * The object form of a categorical chart's `legend` prop, naming a `placement`
 * and whether the legend is `inert` together. The bare boolean (show at the
 * default placement, or drop it) and bare placement string still work. The
 * object is only needed to make the legend a static key. An inert legend keeps
 * its swatches and labels, but sheds every switch. There is no series toggle,
 * and no hover or focus emphasis. It is the identity channel
 * without the switchboard, for a print view or a read-only report. Entries that
 * do not fit still open from the `+N` chip or the page buttons of a side panel,
 * which are then its only tab stop.
 */
export type ChartLegendOptions = {
	/**
	 * Where the legend sits around the plot: a row above / below or a side
	 * panel, exactly as the bare placement string.
	 * @defaultValue 'bottom'
	 */
	placement?: ChartLegendPlacement
	/**
	 * Render the legend as a static key: swatches and labels, but no toggle and
	 * no emphasis. A `+N` chip or the page buttons stay live.
	 * @defaultValue false
	 */
	inert?: boolean
}

/**
 * The object form of the `legend` prop of a cartesian chart. It adds
 * `references` to {@link ChartLegendOptions}.
 */
export type ChartCartesianLegendOptions = ChartLegendOptions & {
	/**
	 * Name each reference rule in the legend, in place of a label on the rule. A
	 * busy chart then keeps its plot clear. A category rule also takes an entry,
	 * and its category readout still shows its label and its description. The
	 * `legend` of a rule overrides this for that rule. The legend shows when it
	 * names a rule, as for two or more series. An object names the rules and sets
	 * how the legend shows them.
	 * @defaultValue false
	 */
	references?: boolean | ChartLegendReferenceOptions
}

/**
 * The settings of the reference entries of a cartesian legend:
 * `legend.references` as an object. A legend above or below the plot puts the
 * rules under the chart, out of its aspect box: a row of chips that wraps to as
 * many lines as it needs, with no `+N` chip, or a list of notes. They take no
 * height from the plot. The entries under the chart are a toolbar of their own:
 * one Tab stop, and the arrow keys move between them. A side panel puts the
 * rules in a section under the series, with a heading on each section, and the
 * arrow keys move from the series to the rules.
 */
export type ChartLegendReferenceOptions = {
	/**
	 * How the legend shows each rule. `'chips'` gives each rule a switch, with a
	 * swatch that shows the dash and the direction of the rule. A switch toggles
	 * its rule. `'notes'` gives each rule a note: the swatch, the label, the
	 * value, and the `description` of the rule under them. A note is a switch
	 * that toggles its rule, as a chip is.
	 * @defaultValue 'chips'
	 */
	variant?: 'chips' | 'notes'
	/**
	 * Show the value of a value rule, or the category of a category rule, after
	 * its label. Turn it off where the label already holds the value, such as
	 * `'Good 5%'`, so the value does not show twice. A rule with no label shows
	 * its value, which names it.
	 * @defaultValue true
	 */
	value?: boolean
}

/** The settings of the reference entries of a legend that sets none. */
const REFERENCE_DEFAULTS: Required<ChartLegendReferenceOptions> = { variant: 'chips', value: true }

/** A `legend` prop resolved to what the frame, item logic, and legend each read. @internal */
export type ResolvedLegend = {
	/**
	 * The boolean / placement the show rule reads ({@link legendVisible})
	 * and the panel/side logic keys off: the object's `placement`, or the bare
	 * value. Carries the `false` / `true` show-hide the placement alone can't.
	 */
	value: boolean | ChartLegendPlacement | undefined
	/** Just the placement, `undefined` for a bare boolean: the frame's `legendPlacement`. */
	placement: ChartLegendPlacement | undefined
	/** The legend renders as a static key. */
	inert: boolean
	/** The legend names the reference rules in place of their labels ({@link ChartCartesianLegendOptions}). */
	references: boolean
	/** How the legend shows each rule ({@link ChartLegendReferenceOptions}). */
	referenceVariant: 'chips' | 'notes'
	/** The legend shows the value of each rule after its label ({@link ChartLegendReferenceOptions}). */
	referenceValue: boolean
}

/**
 * Normalizes a categorical chart's `legend` prop. The prop is a boolean, a
 * placement string, or a {@link ChartLegendOptions}. The result holds the show
 * `value` the frame and item logic already read, the `placement` alone, the
 * `inert` flag, and the `references` flag of a cartesian chart with its
 * variant and value settings. A bare boolean resolves the `placement` to none. The object's
 * `placement` becomes both `value` and `placement`. A `{ placement: 'left' }`
 * therefore places exactly as `'left'`, and an object with no placement falls to
 * the default show rule. An object `references` turns the flag on. A bare
 * boolean or string passes through with `inert` and `references` off, and the
 * reference settings at their defaults.
 *
 * @internal
 */
export function resolveLegend(
	legend: boolean | ChartLegendPlacement | ChartCartesianLegendOptions | undefined,
): ResolvedLegend {
	const config = typeof legend === 'object' ? legend : undefined

	const value = typeof legend === 'object' ? legend.placement : legend

	const references = resolveOption(config?.references, REFERENCE_DEFAULTS)

	const settings = references ?? REFERENCE_DEFAULTS

	return {
		value,
		placement: typeof value === 'string' ? value : undefined,
		inert: config?.inert ?? false,
		references: references !== null,
		referenceVariant: settings.variant,
		referenceValue: settings.value,
	}
}

/**
 * Whether a resolved `legend` value shows the legend. An explicit boolean or
 * placement forces it. It otherwise defaults on for two or more entries, the
 * identity channel color alone must never carry. The one show rule every
 * engine reads.
 *
 * A legend entry that the reader switched off holds the default legend open,
 * whatever the count. Thus when the consumer drops the other entries, the
 * switch that brings the marks back stays.
 *
 * @param switchedOff - A live legend entry is switched off.
 * @internal
 */
export function legendVisible(
	legend: ResolvedLegend['value'],
	count: number,
	switchedOff: boolean,
): boolean {
	return Boolean(legend ?? (count > 1 || switchedOff))
}

/**
 * Whether a resolved `legend` value places the legend down a side (`left` /
 * `right`), rather than along the top or bottom. It then lays out beside the
 * plot, and takes the plot's width, not its height.
 *
 * @internal
 */
export function legendAside(legend: ResolvedLegend['value']): boolean {
	return legend === 'left' || legend === 'right'
}

/**
 * Whether the legend bands inside the plot's aspect box. It shows and sits along
 * the top or bottom, rather than down a side. It therefore stacks above or below
 * the plot, and costs the tier its chrome reserve. The {@link legendVisible} and
 * {@link legendAside} composite the frame policy reads before resolving the tier.
 *
 * @internal
 */
export function legendBands(
	legend: ResolvedLegend['value'],
	count: number,
	switchedOff: boolean,
): boolean {
	return legendVisible(legend, count, switchedOff) && !legendAside(legend)
}
