import type { ComponentProps, ReactNode } from 'react'
import type { SwatchProps } from '../components/swatch'
import { Swatch } from '../components/swatch'
import { cn } from '../core/cn'
import { k } from '../recipes/kata/chart'
import type { Orientation } from '../types/orientation'
import { hasContent } from '../utilities/children'

/** The shape of a mark, as a readout names it. @internal */
export type ReadoutSwatchShape = 'rect' | 'line' | 'dot'

/**
 * The `Swatch` shape that each mark shape reads out as, in the legends and the
 * pointer readouts of the charts and the map:
 *
 * - a square for an area: a bar, a slice, a region, a geofence
 * - a line for a line, a route, and a marker
 * - a circle for a point
 *
 * @internal
 */
export const readoutSwatchShapes = {
	rect: 'square',
	line: 'line',
	dot: 'circle',
} as const satisfies Record<ReadoutSwatchShape, NonNullable<SwatchProps['shape']>>

/**
 * The ink class of a swatch whose mark keeps its hue under forced colors
 * (`k.legend.ink`), by its variant. An outline key draws a border, which forced
 * colors already ink, so it takes none.
 *
 * @internal
 */
export function keptInk(variant: 'solid' | 'dashed' | 'outline' | undefined): string | undefined {
	if (variant === 'outline') return undefined

	return variant === 'dashed' ? k.legend.ink.dashed : k.legend.ink.solid
}

/** Props for {@link ReadoutSwatch}. @internal */
type ReadoutSwatchProps = Pick<SwatchProps, 'data-slot'> & {
	/** The shape of the mark. */
	shape: ReadoutSwatchShape
	/** The `currentColor` class of the mark. */
	className?: string
	/** A raw color of the mark, inked inline on `currentColor`. */
	color?: string
	/**
	 * Whether the mark keeps its hue under forced colors, as a disc does. The
	 * swatch then keeps the hue too. A line, a dot, and a raw color keep it with
	 * no flag.
	 * @defaultValue false
	 */
	inked?: boolean
	/**
	 * Dash a line swatch, to key a dashed reference rule.
	 * @defaultValue false
	 */
	dashed?: boolean
	/**
	 * The direction of a line swatch, to key a rule that runs in it.
	 * @defaultValue 'horizontal'
	 */
	orientation?: Orientation
}

/** The small swatch that keys a readout row to its mark. @internal */
export function ReadoutSwatch({
	shape,
	className,
	color,
	dashed = false,
	inked = false,
	orientation,
	'data-slot': slot,
}: ReadoutSwatchProps) {
	const variant = dashed ? 'dashed' : 'solid'

	return (
		<Swatch
			data-slot={slot}
			shape={readoutSwatchShapes[shape]}
			variant={variant}
			orientation={orientation}
			size="sm"
			style={color ? { color } : undefined}
			// A line, a dot, a disc, and a mark in a raw color keep their hue under
			// forced colors, so their key does too.
			className={cn(
				className,
				(shape !== 'rect' || color !== undefined || inked) && keptInk(variant),
			)}
		/>
	)
}

/** Props for {@link ReadoutCard}. @internal */
type ReadoutCardProps = {
	/** The heading: the category, column, or place under the pointer. */
	title: ReactNode
	/** The rows under the heading, if any. */
	children?: ReactNode
}

/**
 * The body of a pointer readout: a heading over its rows. The charts, the
 * heatmap, and the map show their readouts in it.
 *
 * @remarks
 * Hidden from assistive technology. The same values are in the hidden data
 * table, so the readout is never the only channel.
 * @internal
 */
export function ReadoutCard({ title, children }: ReadoutCardProps) {
	return (
		<div aria-hidden="true">
			<div className={cn(k.label, hasContent(children) && 'mb-1')}>{title}</div>

			{children}
		</div>
	)
}

/** Props for {@link ReadoutRow}. @internal */
type ReadoutRowProps = Omit<ComponentProps<'div'>, 'children'> & {
	/** The key of the row, such as a {@link ReadoutSwatch}. */
	swatch: ReactNode
	/** The value. It leads the row. */
	value: ReactNode
	/** The name after the value, if any. */
	label?: ReactNode
}

/**
 * One row of a {@link ReadoutCard}: the key, the value, and the name.
 *
 * @remarks
 * The text wraps inside the width cap of the tooltip, and the key stays
 * centered on the first line of the value. The key box takes the type of the
 * value, so its line height is the line height of the value. A long value,
 * such as the names of a map summary, then stays in the card. A name that does
 * not fit on the line after the value starts its own line under the value,
 * so the two never wrap as two narrow columns.
 * @internal
 */
export function ReadoutRow({ swatch, value, label, className, ...props }: ReadoutRowProps) {
	return (
		<div {...props} className={cn('flex items-start gap-1.5', className)}>
			{/* The value's type sets the line box, so `h-lh` matches its first line. */}
			<span className={cn(k.value, 'flex h-lh shrink-0 items-center')}>{swatch}</span>

			{/* The value and the name flow as one text: a name too long for the line
			    after the value starts its own line under it. */}
			<span className="flex min-w-0 flex-wrap gap-x-1.5">
				<span className={cn(k.value)}>{value}</span>

				{hasContent(label) && <span className={cn(k.label)}>{label}</span>}
			</span>
		</div>
	)
}
