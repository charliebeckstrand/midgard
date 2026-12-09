'use client'

import type { SelectOptionProps } from '../../primitives/option/option'
import { createSelectOption } from '../../primitives/option/option'
import type { OptionLabelProps } from '../../primitives/option/option-text'
import { useListboxContext } from './context'

/** Props for {@link ListboxOption}: a selectable `value` plus the shared option attributes. The row `<div>` takes the rest. */
export type ListboxOptionProps = SelectOptionProps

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
