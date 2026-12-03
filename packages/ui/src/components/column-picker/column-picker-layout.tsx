import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/column-picker'

/** Props for {@link ColumnPickerLayout}: native `<div>` attributes. */
export type ColumnPickerLayoutProps = ComponentProps<'div'>

/**
 * Sets a {@link ColumnPicker} beside a summary panel: the picker takes the
 * width that remains and the panel a fixed 18rem track, both stretched to the
 * height of the layout (`lg:h-150`; override with `className`). Below `lg` the
 * two stack, each with a maximum height.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @example
 *   <ColumnPickerLayout>
 *     <ColumnPicker aria-label="Account access" … />
 *     <aside aria-label="Selected">…</aside>
 *   </ColumnPickerLayout>
 */
export function ColumnPickerLayout({ className, ...props }: ColumnPickerLayoutProps) {
	return <div data-slot="column-picker-layout" className={cn(k.layout, className)} {...props} />
}
