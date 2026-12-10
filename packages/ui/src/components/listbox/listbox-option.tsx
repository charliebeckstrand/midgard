'use client'

import type { ReactNode } from 'react'
import type { SelectOptionProps } from '../../primitives/option/option'
import { createSelectOption } from '../../primitives/option/option'
import type { OptionLabelProps } from '../../primitives/option/option-text'
import type { VirtualOptionsProps } from '../../primitives/virtual/virtual-options'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'
import { useListboxContext } from './context'

/** Props for {@link ListboxOption}: a selectable `value` plus the shared option attributes. The row `<div>` takes the rest. */
export type ListboxOptionProps = SelectOptionProps

/**
 * Props for {@link ListboxOptions}: the `items`, their `getKey` and
 * `getTextValue`, an optional `isDisabled`, and the render function of each
 * item. The presentational wrapper `<div>` takes the rest.
 *
 * @typeParam T - The item type.
 */
export type ListboxOptionsProps<T> = VirtualOptionsProps<T> & {
	/** The text of an item that type-ahead matches. A row out of view has no text in the document. */
	getTextValue: (item: T) => string
}

/** Props for {@link ListboxLabel}: the option's primary-text slot attributes. */
export type ListboxLabelProps = OptionLabelProps

const { Option, Label } = createSelectOption({
	slotPrefix: 'listbox',
	useSelection: useListboxContext,
})

/** Primary text label for a {@link ListboxOption}. */
export const ListboxLabel = Label

/** Selectable option within a {@link Listbox}, carrying the value selected when activated and reflecting checked/active state from listbox context. */
export const ListboxOption = Option

/**
 * The options of a {@link Listbox} from a list of items, each drawn by the
 * `children` render function as a {@link ListboxOption}. Past 100 items, it
 * renders only the options in view, and the arrow keys and type-ahead still
 * reach each item. Each option takes its id from `getKey`, and its true
 * `aria-setsize` and `aria-posinset`.
 *
 * @typeParam T - The item type.
 */
export const ListboxOptions: <T>(props: ListboxOptionsProps<T>) => ReactNode = VirtualOptions
