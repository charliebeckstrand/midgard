/**
 * The reference-line schema: the line that the `references` prop of a cartesian
 * chart takes. It also holds the pure reads of the line that the hook and the
 * legend share. It holds no React, so a module that reads the schema does not
 * import the rules that {@link ChartReferenceLines} draws.
 */

import type { IconProps } from '../../../components/icon'
import type { PlotColor } from '../../../plot/color/paint'
import { rawColor, resolvePaint, textClass } from '../../../plot/color/paint'
import type { BadgeVariants } from '../../../recipes/kata/badge'
import type { ChartColorSlot } from '../../../recipes/kata/chart'
import type { Orientation } from '../../../types/orientation'
import { keyByOccurrence } from '../../../utilities/key-by-occurrence'
import type { ChartValueAxisId } from './chart-axes/schema'
import type { ChartLegendReference } from './chart-legend/legend'
import type { ChartOrientation } from './chart-orientation'
import type { ChartReadoutNote } from './types'

/** The keys that each arm of {@link ChartReferenceLine} takes. @internal */
type ChartReferenceShared = {
	/**
	 * A short name for the rule, such as `'Target'`. Give the name alone: the
	 * chart shows the value of a value rule after it. A value rule carries the
	 * name in its hover tooltip and its legend chip. Once a chart's
	 * `labels.references` is on, the rule draws the name and its value on the
	 * rule, and the legend drops its chip. Where the label already holds the
	 * value, such as `'Good 5%'`, set `labels.references` to `{ value: false }`,
	 * and the rule draws the label alone. A value rule with `valueDisplay:
	 * 'hover'` also draws the label alone. A category rule always draws the name
	 * near the top of the rule where it finds room, and the category readout shows
	 * it. Each rule breaks for the label that it draws. A rule that the legend
	 * names (`legend`) draws no label. Omitted, a value rule reads by its value
	 * alone, and a category rule draws no label.
	 */
	label?: string
	/**
	 * Supporting text for the rule, such as what happened at an event. It reads
	 * after the label in the readout and in the visually-hidden list. It does not
	 * draw on the plot.
	 */
	description?: string
	/**
	 * The rule's color: a named palette slot (rendered through the CVD-safe slot
	 * classes), or any raw CSS color string applied inline. That is a hex like
	 * `'#e11d48'`, an `'oklch(…)'`, or any value CSS accepts. Defaults to the
	 * neutral de-emphasis slot, so a reference reads as chrome until colored for
	 * emphasis.
	 * @defaultValue 'zinc'
	 */
	color?: PlotColor
	/**
	 * Dash the rule (the annotation convention, telling a reference apart from a
	 * data line), or draw it solid.
	 * @defaultValue true
	 */
	dashed?: boolean
	/**
	 * Name the rule in the legend, with a chip that shows its dash, in place of a
	 * label on the rule. `false` keeps the label on the rule. Omitted, the rule
	 * follows `legend.references` of the chart. A chart whose legend is off
	 * keeps the label on the rule.
	 */
	legend?: boolean
}

/**
 * A reference line at a value: a value-axis annotation drawn across the plot (a
 * target, threshold, budget, or average to read the marks against). It sits at
 * a raw domain `value`, so its position tracks the scale. The value also folds
 * into the domain, keeping an off-data target on-frame rather than clamped to an
 * edge. A pinned `min` or `max` can still leave it out. The rule then draws
 * nothing, and the legend and the visually-hidden list still name it.
 */
export type ChartReferenceValue = ChartReferenceShared & {
	/** The domain value the line sits at, in the same units the series are read in. */
	value: number
	category?: never
	mark?: never
	/**
	 * The value axis the rule's `value` reads against. It folds into that
	 * axis's domain and draws at that axis's projection, so a `y2` threshold
	 * annotates the `y2`-bound series rather than the primary scale.
	 * @defaultValue 'y'
	 */
	axis?: ChartValueAxisId
	/**
	 * The color of the value after the label of the rule, in its standing
	 * label (`labels.references`): a named palette slot, or any raw CSS color.
	 * Omitted, the value takes the color of the rule, as the label does. A
	 * value that stands alone, as on a rule with no label, or on a value axis
	 * that draws no tick labels, names the rule, so it takes the color of the
	 * rule.
	 */
	valueColor?: PlotColor
	/**
	 * Where a labeled rule shows its value under `labels.references`. `'inline'`
	 * draws it after the label on the rule. `'hover'` draws the label alone, and
	 * keeps the hover tooltip and the keyboard stop of the rule, which read the
	 * label and the value. A rule with no label shows its value inline, because
	 * the value names it.
	 * @defaultValue 'inline'
	 */
	valueDisplay?: 'inline' | 'hover'
}

/**
 * A reference line at a category: a band-axis annotation drawn across the value
 * axis, such as a release, a launch, or a price change on a trend. It marks the
 * leading edge of the slot of its category on a chart that draws bars, and the
 * center of the band otherwise. It takes no keyboard stop: its label and its
 * description join the readout of its category, which the pointer and the
 * keyboard cursor both open. A pointer in reach of the rule lights it with the
 * other lines in reach. It takes a legend chip only where the legend names it
 * (`legend`). A category that the chart does not draw draws no rule.
 */
export type ChartReferenceCategory = ChartReferenceShared & {
	/**
	 * The category the line marks: the raw `xKey` value of a row, as text. It is
	 * the same category that `onCategoryClick` reports.
	 */
	category: string
	/**
	 * Draws a rule. A category reference with `mark: 'callout'` is a
	 * {@link ChartReferenceCallout}.
	 * @defaultValue 'rule'
	 */
	mark?: 'rule'
	value?: never
	axis?: never
	valueColor?: never
	valueDisplay?: never
}

/**
 * A callout at a category: its label in a badge past the outermost mark of the
 * category, such as a change over a bar. The badge takes the `variant` and the
 * palette `color` of a `Badge`, and an `icon` before the label. Its label
 * and its description read in the readout of its category and in the
 * visually-hidden list, as for a category rule. It takes no legend chip and no
 * rule.
 *
 * A callout at a category that draws no mark does not draw. A callout that
 * meets a drawn mark or a rule does not draw. This occurs in a small chart,
 * where a badge can be wider than its band. Where two callouts overlap, the
 * later one in the prop does not draw. The chart keeps room for a
 * callout past the end of the value axis, so a pinned `max` stays the end of
 * the axis. A callout under a falling mark takes room past the trough of the
 * data, unless `min` is pinned. It stays in the plot, clear of the category
 * labels. It does not draw at the spark tier.
 */
export type ChartReferenceCallout = Pick<ChartReferenceShared, 'description'> & {
	/** The category the callout marks, as for a {@link ChartReferenceCategory}. */
	category: string
	mark: 'callout'
	/**
	 * The text of the badge, such as `'12%'`. The readout and the hidden list
	 * read it, and they do not read the `icon`. So where the icon gives the
	 * direction, also give the direction in the text or in the `description`,
	 * such as `'Up from last quarter'`.
	 */
	label: string
	/**
	 * The fill style of the badge.
	 * @defaultValue 'solid'
	 */
	variant?: BadgeVariants['variant']
	/**
	 * The palette color of the badge. The key of the callout in the readout takes
	 * the same hue.
	 * @defaultValue 'zinc'
	 */
	color?: BadgeVariants['color']
	/**
	 * An icon before the label, such as `ArrowUp` from `lucide-react` for the
	 * direction of a change: a Lucide icon or an element, as `Icon` takes. The
	 * badge sizes it. It is decoration, and no text reads it.
	 */
	icon?: IconProps['icon']
	dashed?: never
	legend?: never
	value?: never
	axis?: never
	valueColor?: never
	valueDisplay?: never
}

/**
 * One reference: a {@link ChartReferenceValue} at a value, a
 * {@link ChartReferenceCategory} at a category, or a
 * {@link ChartReferenceCallout} at a category. The rules take the same label,
 * description, color, and dash, and draw over the marks.
 */
export type ChartReferenceLine =
	| ChartReferenceValue
	| ChartReferenceCategory
	| ChartReferenceCallout

/** Whether a reference marks a category, not a value: a category rule or a callout. @internal */
export function isCategoryReference(
	line: ChartReferenceLine,
): line is ChartReferenceCategory | ChartReferenceCallout {
	return line.category !== undefined
}

/** Whether a reference draws a callout in place of a rule. @internal */
export function isCallout(line: ChartReferenceLine): line is ChartReferenceCallout {
	return line.mark === 'callout'
}

/** Formats a reference value with its own axis's formatter. @internal */
export type ReferenceFormat = (value: number, axis: ChartValueAxisId) => string

/**
 * The text of one rule: its label and its value (or its category), or the
 * value alone where it has no label, then its description. The
 * visually-hidden list reads it, and the keyboard cursor speaks it for a stop
 * on a value rule. `formatCategory` writes a category as the axis does.
 *
 * @internal
 */
export function referenceText(
	line: ChartReferenceLine,
	format: ReferenceFormat,
	formatCategory: (category: string) => string = String,
): string {
	const at = isCategoryReference(line)
		? formatCategory(line.category)
		: format(line.value, line.axis ?? 'y')

	const text = line.label ? `${line.label}: ${at}` : at

	return line.description ? `${text}, ${line.description}` : text
}

/** The neutral de-emphasis slot a reference takes until colored. @internal */
export const DEFAULT_REFERENCE_COLOR = 'zinc' satisfies ChartColorSlot

/**
 * One unique key per rule: its axis and its label, or its axis and its value
 * (or its category) where it has no label, with the occurrence added to a
 * repeat. The label is
 * the identity of a labeled rule, so a rule such as an average keeps its key
 * when its value moves with the data. Two rules with one label on one axis
 * thus take two keys. The drawn rules and the parity list key their React
 * nodes on it, and the legend toggle keys each hidden rule on it.
 *
 * @internal
 */
export function ruleKeys(lines: readonly ChartReferenceLine[]): string[] {
	return keyByOccurrence(
		lines.map((line) => {
			if (isCategoryReference(line)) {
				return `x:${line.label === undefined ? `category:${line.category}` : `label:${line.label}`}`
			}

			return `${line.axis ?? 'y'}:${line.label === undefined ? `value:${line.value}` : `label:${line.label}`}`
		}),
	).map(({ key }) => key)
}

/**
 * A value rule with a finite value, or a category rule: a rule that can take a
 * legend chip. A callout takes none. @internal
 */
function chipped(line: ChartReferenceLine): boolean {
	return isCategoryReference(line) ? !isCallout(line) : Number.isFinite(line.value)
}

/**
 * The indexes of the rules that the legend names in place of a label on the
 * rule: each rule whose `legend` is on, or that follows an `all` that is on
 * (`legend.references`). A value rule with no finite value takes no chip, so
 * the legend does not name it.
 *
 * @internal
 */
export function legendRules(
	references: readonly ChartReferenceLine[] | undefined,
	all: boolean,
): ReadonlySet<number> {
	const listed = new Set<number>()

	references?.forEach((line, index) => {
		if ((line.legend ?? all) && chipped(line)) listed.add(index)
	})

	return listed
}

/**
 * The indexes of the rules that take a legend entry: each rule that the legend
 * names (`listed`, {@link legendRules}). Where the chart does not label its
 * value rules (`labels.references` off, `standing` off), each finite value
 * rule takes an entry too, so that a
 * shown legend can toggle it. A category rule takes an entry only where the
 * legend names it.
 *
 * @internal
 */
export function legendEntryRules(
	references: readonly ChartReferenceLine[] | undefined,
	listed: ReadonlySet<number>,
	standing: boolean,
): ReadonlySet<number> {
	if (standing) return listed

	const entries = new Set(listed)

	references?.forEach((line, index) => {
		if (!isCategoryReference(line) && chipped(line)) entries.add(index)
	})

	return entries
}

/** The settings of {@link referenceLegendItems}. @internal */
type ReferenceLegendOptions = {
	/** Writes a value with the formatter of its axis. */
	format: ReferenceFormat
	/** Writes a category as the band axis does. */
	formatCategory: (category: string) => string
	/** Each labeled entry carries the value or the category of its rule (`legend.references.value`). */
	value: boolean
	/** The direction of the value axis, which sets the direction of each rule. */
	orientation: ChartOrientation
}

/**
 * The legend entries for the reference lines in `entries`
 * ({@link legendEntryRules}), in the order of the prop. An entry shows the
 * label of its rule, or else its value or its category. A labeled entry also
 * carries the value or the category, where `value` is on, and the description
 * of its rule. Each entry is keyed to a line swatch in the color of its rule: a
 * palette slot through its `text` class, or a raw color inline. The swatch runs
 * in the direction of the rule, and it is dashed to match the rule, unless the
 * rule is drawn solid. All of it resolves the same way the rule itself paints.
 * {@link ChartReferenceList} still carries the assistive-tech parity.
 *
 * @internal
 */
export function referenceLegendItems(
	references: ChartReferenceLine[] | undefined,
	entries: ReadonlySet<number>,
	{ format, formatCategory, value, orientation }: ReferenceLegendOptions,
): ChartLegendReference[] {
	return (references ?? []).flatMap((line, index) => {
		if (!entries.has(index)) return []

		const paint = resolvePaint(line.color ?? DEFAULT_REFERENCE_COLOR)

		const reading = isCategoryReference(line)
			? formatCategory(line.category)
			: format(line.value, line.axis ?? 'y')

		// Carry the rule's own array index: the plot rules key their emphasis off
		// it, and a non-finite rule dropped from the entries leaves a gap the plot
		// keeps, so the entry must name the index rather than its own position.
		return [
			{
				index,
				label: line.label ?? reading,
				value: value && line.label !== undefined ? reading : undefined,
				description: line.description,
				swatchClass: textClass(paint) ?? '',
				color: rawColor(paint),
				// Mirror the rule: dashed unless it is explicitly drawn solid.
				dashed: line.dashed !== false,
				orientation: ruleOrientation(line, orientation),
			},
		]
	})
}

/**
 * The direction that a rule runs on the plot. A value rule runs across the
 * value axis, and a category rule runs along it. Each key of a rule (its legend
 * chip, its note in a category readout, and the swatch in its own tooltip) runs
 * in this direction.
 *
 * @internal
 */
export function ruleOrientation(
	line: ChartReferenceLine,
	orientation: ChartOrientation,
): Orientation {
	const along = isCategoryReference(line)

	return (orientation === 'vertical') === along ? 'vertical' : 'horizontal'
}

/**
 * The row of each category text: the first row whose raw category reads as it,
 * the match that `selectedCategories` uses. A category reference marks that
 * row.
 *
 * @internal
 */
export function categoryRows(rawCategories: readonly unknown[]): Map<string, number> {
	const rows = new Map<string, number>()

	rawCategories.forEach((category, index) => {
		const key = String(category ?? '')

		if (!rows.has(key)) rows.set(key, index)
	})

	return rows
}

/**
 * The readout notes of each category, aligned with `rawCategories`: one note
 * for each category reference at its row ({@link categoryRows}), in the order
 * of the prop. A rule with no label and no description has nothing to say, so
 * it adds no note. A rule toggled off through its legend chip (`hidden`) adds
 * none either. Each note runs its key in the direction of its rule on a chart
 * whose value axis runs in `orientation` ({@link ruleOrientation}). `undefined`
 * when no rule adds one, so a chart with no category reference carries no
 * notes.
 *
 * @internal
 */
export function referenceNotes(
	references: ChartReferenceLine[] | undefined,
	rawCategories: readonly unknown[],
	hidden: ReadonlySet<number>,
	orientation: ChartOrientation,
): ChartReadoutNote[][] | undefined {
	const lines = references ?? []

	const keys = ruleKeys(lines)

	const marked = lines.flatMap(
		(line, index): [ChartReferenceCategory | ChartReferenceCallout, string, number][] =>
			isCategoryReference(line) && (line.label || line.description) && !hidden.has(index)
				? [[line, keys[index] ?? '', index]]
				: [],
	)

	if (marked.length === 0) return undefined

	const notes: ChartReadoutNote[][] = rawCategories.map(() => [])

	const rows = categoryRows(rawCategories)

	for (const [line, key, index] of marked) {
		const row = rows.get(line.category)

		if (row === undefined) continue

		// A category rule reads no value, so no formatter applies.
		notes[row]?.push(ruleNote(line, index, key, String, orientation))
	}

	return notes
}

/**
 * The readout row of one rule, keyed in its color and its dash, and running in
 * its direction ({@link ruleOrientation}). A value rule reads as its tooltip
 * does: its value, then its label and its description. A category rule reads
 * as its note does: its label, then its description, or its description alone.
 *
 * @internal
 */
function ruleNote(
	line: ChartReferenceLine,
	index: number,
	key: string,
	format: ReferenceFormat,
	orientation: ChartOrientation,
): ChartReadoutNote {
	const paint = resolvePaint(line.color ?? DEFAULT_REFERENCE_COLOR)

	const reading = isCategoryReference(line)
		? {
				text: line.label || (line.description ?? ''),
				description: line.label ? line.description : undefined,
			}
		: {
				text: format(line.value, line.axis ?? 'y'),
				description: [line.label, line.description].filter(Boolean).join(' ') || undefined,
			}

	return {
		key,
		index,
		...reading,
		swatchClass: textClass(paint) ?? '',
		swatchColor: rawColor(paint),
		// A callout has no line to dash, so its key runs solid.
		dashed: !isCallout(line) && line.dashed !== false,
		orientation: ruleOrientation(line, orientation),
	}
}

/**
 * The readout row of each rule, aligned with the `references` prop
 * ({@link ruleNote}). A category rule with no label and no description has
 * nothing to say, so it takes no row. A readout adds the row of each rule that
 * the pointer emphasizes with the data, where its category does not hold it as
 * a note.
 *
 * @internal
 */
export function ruleNotes(
	references: ChartReferenceLine[] | undefined,
	format: ReferenceFormat,
	orientation: ChartOrientation,
): (ChartReadoutNote | null)[] {
	const lines = references ?? []

	const keys = ruleKeys(lines)

	return lines.map((line, index) =>
		isCategoryReference(line) && !line.label && !line.description
			? null
			: ruleNote(line, index, keys[index] ?? String(index), format, orientation),
	)
}
