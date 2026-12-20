import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { IntlMessage } from '../../primitives/intl'
import { intlMessages } from '../../primitives/intl/intl-messages'
import type { LoadingGridVariants } from '../../recipes/kata/loading'
import { k } from '../../recipes/kata/loading'

/** Props for {@link LoadingGrid}: the `size` step and the recipe `color`, plus an `sr-only` label and native `<output>` attributes. */
export type LoadingGridProps = LoadingGridVariants & {
	/**
	 * Accessible label announced via the visually hidden `sr-only` span.
	 * @defaultValue `'Loading'`, in the language of the reader.
	 */
	label?: string
} & Omit<ComponentProps<'output'>, 'color'>

// Negative delays seat each diagonal of the grid at a different point in the
// pulse cycle, so a wave crosses the grid from the start corner from first
// paint. Index `n` is the delay of the diagonal where row plus column is `n`.
const DIAGONAL_DELAYS = [
	'motion-safe:[animation-delay:-600ms]',
	'motion-safe:[animation-delay:-450ms]',
	'motion-safe:[animation-delay:-300ms]',
	'motion-safe:[animation-delay:-150ms]',
	'motion-safe:[animation-delay:0ms]',
] as const

// The nine cells in row order, each keyed by its row and column with the
// delay of its diagonal. They take no input, so they are built once.
const CELLS = [0, 1, 2].flatMap((row) =>
	[0, 1, 2].map((column) => ({
		key: `${row}-${column}`,
		className: cn(k().cell, DIAGONAL_DELAYS[row + column]),
	})),
)

/**
 * Indeterminate loading indicator for work that builds or processes: a 3 by 3
 * grid of cells that pulse in a diagonal wave, rendered as a live `<output>`
 * with an `sr-only` `label`. Static leaf: renders in React Server Components.
 * Without `size`, the grid takes the step of the nearest density scope. An
 * explicit `size` makes the grid a density scope. The grid takes the icon ramp,
 * so inside a `<Button>` it has the size of a spinner.
 */
export function LoadingGrid({ size, color, label, className, ...props }: LoadingGridProps) {
	return (
		<output
			data-slot="loading-grid"
			data-density={size}
			className={cn(k({ color }).grid, className)}
			{...props}
		>
			{CELLS.map((cell) => (
				<span
					key={cell.key}
					data-slot="loading-cell"
					aria-hidden="true"
					className={cell.className}
				/>
			))}
			<span className="sr-only">{label ?? <IntlMessage message={intlMessages.loading} />}</span>
		</output>
	)
}
