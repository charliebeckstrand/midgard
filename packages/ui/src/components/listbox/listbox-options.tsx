'use client'

import type { ReactNode } from 'react'
import type { VirtualOptionsProps } from '../../primitives/virtual/virtual-options'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'

/**
 * Props for {@link ListboxOptions}: the `items`, their `getKey` and
 * `getTextValue`, an optional `isDisabled` and `isSelected`, and the render
 * function of each item. The presentational wrapper `<div>` takes the rest.
 *
 * @typeParam T - The item type.
 */
export type ListboxOptionsProps<T> = VirtualOptionsProps<T> & {
	/** The text of an item that type-ahead matches. A row out of view has no text in the document. */
	getTextValue: (item: T) => string
}

/**
 * The options of a {@link Listbox} from a list of items, each drawn by the
 * `children` render function as a {@link ListboxOption}. Past 100 items, it
 * renders only the options in view, and the arrow keys and type-ahead still
 * reach each item. Set `isSelected`, so that such a list opens on the selected
 * option. Each option takes its id from `getKey`, and its true
 * `aria-setsize` and `aria-posinset`.
 *
 * @typeParam T - The item type.
 */
export const ListboxOptions: <T>(props: ListboxOptionsProps<T>) => ReactNode = VirtualOptions
