'use client'

import { createContext } from '../../../core/create-context'
import type { ScrollRegionOptions } from '../../../hooks/use-scroll-region'
import type { ResponsiveAlign, ResponsiveDirection } from '../../../structure/flex/variants'
import { formFiltersAxis } from '../engine/form-filters-axis'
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

/**
 * The accessible name of the enclosing {@link FormFilters} bar: its
 * `aria-label` as `label`, or its `aria-labelledby` as `labelledBy`. A `rail`
 * row takes this name while it scrolls, as a named region.
 *
 * @remarks
 * The name has a context of its own, so a new name renders only the row again,
 * and not each consumer of {@link useFormFilters}.
 *
 * @internal
 */
export const [FormFiltersNameContext, useFormFiltersName] =
	createContext<ScrollRegionOptions>('FormFiltersName')

/**
 * The flex axis the bar's regions share, read from the layout.
 *
 * @remarks
 * {@link FormFiltersBar} and {@link FormFiltersRow} lay out on one axis, so
 * they read it from one place. A bar whose regions disagree cross-aligns.
 *
 * @returns The `rail` flag, the `direction` and `align` a `Flex` takes, and
 * the width class of each field.
 * @internal
 */
export function useFormFiltersAxis(): {
	rail: boolean
	direction: ResponsiveDirection
	align: ResponsiveAlign
	width: string
} {
	return formFiltersAxis(useFormFilters().layout)
}

/**
 * The lock outside the nearest `Form`. A filter bar inside a `Form` takes this
 * lock, so it escapes the submit lock of the `Form` but keeps a lock around it.
 *
 * @returns The flag, or `undefined` outside a `Form`.
 * @internal
 */
export const [FormOuterLockContext, useFormOuterLock] = createContext<boolean | undefined>(
	'FormOuterLock',
	{ default: undefined },
)
