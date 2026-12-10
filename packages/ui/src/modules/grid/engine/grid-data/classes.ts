import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/grid'

/**
 * Wrapper class for the grid's outer `data-slot="grid"` element: the base
 * chrome. Under `maxHeight="fill"` it adds the stretch that hands the consumer's
 * box to the flexing scroll region (see `k.wrapper.fill`). Under a window it
 * adds the cap of the screen (see `k.wrapper.window`). Kept off
 * {@link GridData}'s complexity budget.
 *
 * @internal
 */
export function gridWrapperClass(fill: boolean, windowed: boolean): string {
	return cn(k.wrapper.base, fill && k.wrapper.fill, windowed && k.wrapper.window)
}
