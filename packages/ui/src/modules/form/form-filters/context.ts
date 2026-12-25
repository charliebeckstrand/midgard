'use client'

import { createContext } from '../../../core/create-context'
import type { ScrollRegionOptions } from '../../../hooks/use-scroll-region'
import type { FormFiltersAxis } from '../engine/form-filters-axis'
import type { FormFiltersLayout } from '../engine/types'

/**
 * The state that a `FormFilters` bar gives to its fields: the current value
 * record, a setter for each field, and a clear action. It also holds the count
 * of the active (non-empty) fields, whether a clear would change the value, and
 * the layout of the bar.
 */
export type FormFiltersContextValue = {
	value: Record<string, unknown>
	setValue: (name: string, fieldValue: unknown) => void
	clear: () => void
	activeCount: number
	/** True when the clear action would change the value: a field holds a value that the reset target does not. */
	clearable: boolean
	/** How the bar lays out, which decides whether a field can be squeezed. */
	layout: FormFiltersLayout
}

const formFilters = createContext<FormFiltersContextValue>('FormFilters')

/** The state of the enclosing {@link FormFilters} bar, which {@link useFormFilters} reads. */
export const FormFiltersContext = formFilters[0]

/**
 * Reads the enclosing {@link FormFilters} context.
 *
 * @returns The bar's {@link FormFiltersContextValue}.
 * @throws If called outside a `FormFilters`.
 */
export const useFormFilters = formFilters[1]

/** The axis that the regions of a bar share, and the name of the bar. @internal */
export type FormFiltersRegionsContextValue = FormFiltersAxis & {
	/**
	 * The accessible name of the bar: its `aria-label` as `label`, or its
	 * `aria-labelledby` as `labelledBy`. A `rail` row takes this name while it
	 * scrolls, as a named region.
	 */
	name: ScrollRegionOptions
}

/**
 * What {@link FormFiltersBar}, {@link FormFiltersRow}, and
 * {@link FormFiltersField} read from the enclosing {@link FormFilters}. They
 * lay out on one axis, so they read it from one place. A bar whose regions
 * disagree cross-aligns.
 *
 * @remarks
 * It is apart from {@link FormFiltersContext}, which changes with each filter
 * value, so a keystroke in one field does not render each region and field.
 *
 * @internal
 */
export const [FormFiltersRegionsContext, useFormFiltersRegions] =
	createContext<FormFiltersRegionsContextValue>('FormFiltersRegions', { within: 'FormFilters' })
