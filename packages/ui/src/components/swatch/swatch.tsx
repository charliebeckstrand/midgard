import type { CSSProperties, ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { SeriesSlot, SwatchVariants } from '../../recipes/kata/swatch'
import { k, series } from '../../recipes/kata/swatch'
import { Tooltip } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'

/**
 * Resolves a {@link SwatchProps.color} to its `currentColor` carrier:
 *
 * - a data-viz palette slot name, to its CVD-validated `text-*` class;
 * - a raw hex or `oklch()` color, to an inline `color` style;
 * - anything else (a caller-supplied `text-*` utility) through unchanged as a
 *   class.
 *
 * Mirrors the plot's own `PlotColor` model (`plot/color/paint.ts`): a named
 * slot paints through a class, a raw color paints inline.
 *
 * @internal
 */
function resolveColor(color: string | undefined): {
	colorClass: string | undefined
	colorStyle: CSSProperties | undefined
} {
	if (!color) return { colorClass: undefined, colorStyle: undefined }

	// `Object.hasOwn` so a name off `Object.prototype` ('toString') can't pose as
	// a slot. A slot inks through its class; the raw path never runs for it.
	if (Object.hasOwn(series, color)) {
		return { colorClass: cn(series[color as SeriesSlot].text), colorStyle: undefined }
	}

	// A hex or `oklch()` is a raw CSS color with no class form, so it inks inline
	// on `currentColor`; any other string is a caller-supplied `text-*` utility.
	if (color.startsWith('#') || /^oklch\(/i.test(color)) {
		return { colorClass: undefined, colorStyle: { color } }
	}

	return { colorClass: color, colorStyle: undefined }
}

/** Props for {@link Swatch}: the `shape`/`variant`/`orientation`/`size` recipe axes, the `color` hue, an optional accessible `label`, plus `<span>` attributes. */
export type SwatchProps = TooltipProp &
	SwatchVariants & {
		/**
		 * The hue on `currentColor`, one of:
		 *
		 * - a data-viz palette slot name (`'blue'`, `'red'`, …), the slots of a chart
		 *   series, inked through its CVD-validated `text-*` class;
		 * - a raw hex (`'#2563eb'`) or `oklch()` string, inked inline;
		 * - a `text-*` utility class, typically a data-viz palette token (the `text`
		 *   class of a series slot) or a `zu.marker` shade.
		 *
		 * `solid` fills with it, `outline` frames with it, `soft` tints with it inside
		 * a 1px edge, `dashed` strokes it. Omitted, the swatch inherits the ambient text color.
		 */
		color?: SeriesSlot | (string & {})
		/**
		 * Accessible name. Color alone conveys meaning, so a *standalone* swatch
		 * needs a text alternative: when set, the swatch renders as `role="img"`
		 * with this label (WCAG 1.4.1 / 1.1.1). Omit it when the swatch is
		 * decorative and paired with adjacent visible text: a legend or tooltip
		 * row already names its own entry.
		 */
		label?: string
		/**
		 * Overrides the `data-slot` attribute.
		 *
		 * @defaultValue 'swatch'
		 */
		'data-slot'?: string
	} & Omit<ComponentProps<'span'>, 'color'>

/**
 * A color key that stands in for a mark of a chart: a `square`, a `circle`, or
 * a `line`. A line runs `horizontal` or `vertical`, and a vertical line takes
 * the width of a horizontal one, so the labels after them line up. `color` inks
 * it `solid`-filled, `soft`-tinted, `outline`-framed, or `dashed`, at any
 * `size` from `xs` to `xl`. Without `size`, the swatch takes the step of the
 * nearest density scope. A `dashed` swatch draws a dashed run on a `line` and a
 * dashed border on a `square` or `circle`, for a dashed reference rule. A
 * static leaf with no client hooks, so it renders in React Server Components.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * The fill rides on `currentColor`, which `color` sets three ways:
 *
 * - a data-viz palette slot name, inked through its CVD-validated class;
 * - a raw hex / `oklch()` color, inked inline;
 * - a `text-*` utility, passed through.
 *
 * The CVD-validated data-viz palette stays in kiso `zu` and never forks, and
 * StatusDot composes this with its marker hues. Color alone conveys meaning:
 * pass `label` for a standalone swatch to name it via `role="img"`, and omit it
 * when the swatch sits beside visible text.
 */
export function Swatch({
	shape,
	variant,
	orientation,
	size,
	color,
	label,
	className,
	style,
	'data-slot': slot = 'swatch',
	tooltip,
	...props
}: SwatchProps) {
	// A bare <span> can't carry aria-label; name it only by promoting it to an
	// image. The role and label stay paired.
	const labelProps = label ? ({ role: 'img', 'aria-label': label } as const) : undefined

	const { colorClass, colorStyle } = resolveColor(color)

	return (
		<Tooltip content={tooltip}>
			<span
				data-slot={slot}
				data-shape={shape ?? 'square'}
				data-variant={variant ?? 'solid'}
				data-orientation={shape === 'line' ? (orientation ?? 'horizontal') : undefined}
				data-density={size}
				className={cn(k({ shape, variant, orientation }).base, colorClass, className)}
				// The consumer style spreads first, and a raw `color` wins (CONVENTIONS.md §3.9).
				style={colorStyle ? { ...style, ...colorStyle } : style}
				{...props}
				// After the spread: `label` owns the role and the name, so they stay paired.
				{...labelProps}
			/>
		</Tooltip>
	)
}
