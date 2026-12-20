import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { IntlMessage } from '../../primitives/intl'
import { intlMessages } from '../../primitives/intl/intl-messages'
import type { LoadingVariants } from '../../recipes/kata/loading'
import { k } from '../../recipes/kata/loading'

/** Props for {@link Loading}: the recipe `variant` and `color`, the `size` step, an `sr-only` label, and native `<output>` attributes. */
export type LoadingProps = LoadingVariants & {
	/**
	 * Accessible label announced via the visually hidden `sr-only` span.
	 * @defaultValue `'Loading'`, in the language of the reader.
	 */
	label?: string
} & Omit<ComponentProps<'output'>, 'color'>

// Negative delays seat each mark at a different point in its cycle, so a wave
// moves from the first mark from first paint. The cells of the grid take the
// five delays, and the three dots take the last three.
const WAVE = [
	'motion-safe:[animation-delay:-600ms]',
	'motion-safe:[animation-delay:-450ms]',
	'motion-safe:[animation-delay:-300ms]',
	'motion-safe:[animation-delay:-150ms]',
	'motion-safe:[animation-delay:0ms]',
] as const

// The classes of the marks. They take no input, so they are built once.
const { cell, dot, ring } = k()

// The glyph of each variant. Each part is aria-hidden: the label names the
// indicator.
const GLYPHS: Record<NonNullable<LoadingVariants['variant']>, ReactNode> = {
	spinner: (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-full">
			<circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
			<path
				d="M12 2a10 10 0 0 1 10 10"
				stroke="currentColor"
				strokeWidth="3"
				strokeLinecap="round"
			/>
		</svg>
	),
	dots: WAVE.slice(2).map((delay) => (
		<span key={delay} data-slot="loading-dot" aria-hidden="true" className={cn(dot, delay)} />
	)),
	// The wave crosses the grid on its diagonals, from the start corner: the
	// cell at a row and a column takes the delay of their sum.
	grid: [0, 1, 2].flatMap((row) =>
		[0, 1, 2].map((column) => (
			<span
				key={`${row}-${column}`}
				data-slot="loading-cell"
				aria-hidden="true"
				className={cn(cell, WAVE[row + column])}
			/>
		)),
	),
	// The second ring starts half a cycle after the first.
	ripple: (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-full">
			<circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" className={ring} />
			<circle
				cx="12"
				cy="12"
				r="10"
				stroke="currentColor"
				strokeWidth="2"
				className={cn(ring, 'motion-safe:[animation-delay:-800ms]')}
			/>
		</svg>
	),
}

/**
 * Indeterminate loading indicator rendered as a live `<output>` with an
 * `sr-only` `label`. The `variant` selects its glyph. Static leaf: renders in
 * React Server Components. Without `size`, the indicator takes the step of the
 * nearest density scope. An explicit `size` makes the indicator a density
 * scope. Inside a `<Button>`, the projection of the button sets the size.
 * Inside a `<SidebarItem>`, a spinner takes the size of the icon of the row.
 * Inside a control affix slot, the indicator takes the slot step, one below the
 * control. Inside a `<Badge>`, the indicator takes the step of the badge,
 * because both follow the same scope.
 */
export function Loading({
	variant = 'spinner',
	size,
	color,
	label,
	className,
	...props
}: LoadingProps) {
	const slot = `loading-${variant}`

	return (
		<output
			data-slot={slot}
			data-density={size}
			className={cn(k({ variant, color }).base, className)}
			{...props}
			// The sidebar sizes a spinner by its anchor, so the anchor of a spinner
			// comes after the spread (CONVENTIONS §3.9).
			{...(variant === 'spinner' ? { 'data-slot': slot } : {})}
		>
			{GLYPHS[variant]}
			<span className="sr-only">{label ?? <IntlMessage message={intlMessages.loading} />}</span>
		</output>
	)
}
