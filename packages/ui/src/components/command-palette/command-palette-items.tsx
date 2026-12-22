'use client'

import type { ReactNode } from 'react'
import type { VirtualOptionsProps } from '../../primitives/virtual/virtual-options'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'

/**
 * Props for {@link CommandPaletteItems}: the `items`, their `getKey`, an
 * optional `isDisabled`, and the render function of each item. The
 * presentational wrapper `<div>` takes the rest.
 *
 * @typeParam T - The item type.
 */
export type CommandPaletteItemsProps<T> = Omit<
	VirtualOptionsProps<T>,
	'getTextValue' | 'isSelected'
>

/**
 * The items of a {@link CommandPalette} from a list, each drawn by the
 * `children` render function as a {@link CommandPaletteItem}. Past 100 items,
 * it renders only the items in view, and the arrow keys still reach each one.
 * Each item takes its id from `getKey`, and its true `aria-setsize` and
 * `aria-posinset`.
 *
 * @typeParam T - The item type.
 */
export const CommandPaletteItems: <T>(props: CommandPaletteItemsProps<T>) => ReactNode =
	VirtualOptions
