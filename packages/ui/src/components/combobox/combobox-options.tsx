'use client'

import type { ReactNode } from 'react'
import type { VirtualOptionsProps } from '../../primitives/virtual/virtual-options'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'

/**
 * Props for {@link ComboboxOptions}: the `items`, their `getKey`, an optional
 * `isDisabled` and `isSelected`, and the render function of each item. The
 * presentational wrapper `<div>` takes the rest.
 *
 * @typeParam T - The item type.
 */
export type ComboboxOptionsProps<T> = Omit<VirtualOptionsProps<T>, 'getTextValue'>

/**
 * The options of a {@link Combobox} from a list of items, each drawn by the
 * `children` render function as a {@link ComboboxOption}. Past 100 items, it
 * renders only the options in view, and the arrow keys still reach each item.
 * Set `isSelected`, so that such a list opens on the selected option.
 * Each option takes its id from `getKey`, and its true `aria-setsize` and
 * `aria-posinset`. Put a create row into the `items` too, after the matches:
 * past 100 items, the arrow keys move through the items alone.
 *
 * @typeParam T - The item type.
 */
export const ComboboxOptions: <T>(props: ComboboxOptionsProps<T>) => ReactNode = VirtualOptions
