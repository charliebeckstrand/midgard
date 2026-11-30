import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/grid'

/**
 * Wrapper class for the grid's outer `data-slot="grid"` element: the base
 * chrome. Under `maxHeight="fill"` it adds the stretch that hands the consumer's
 * box to the flexing scroll region (see `k.wrapper.fill`). Kept off {@link GridData}'s
 * complexity budget.
 *
 * @internal
 */
export function gridWrapperClass(fill: boolean): string {
	return fill ? cn(k.wrapper.base, k.wrapper.fill) : cn(k.wrapper.base)
}
