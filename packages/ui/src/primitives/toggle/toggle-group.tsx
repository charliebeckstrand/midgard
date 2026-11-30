import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/toggle'

/** Props for {@link ToggleGroup}: `role` plus the standard `div` attributes. @internal */
export type ToggleGroupProps = ComponentProps<'div'>

/**
 * Outer container for a set of toggleable fields, applying the shared group
 * layout. Pass `role` (e.g. `radiogroup`, `group`) to match the control type.
 *
 * @internal
 */
export function ToggleGroup({ className, role, ...props }: ToggleGroupProps) {
	return <div className={cn(k().base, className)} {...props} data-slot="control" role={role} />
}
