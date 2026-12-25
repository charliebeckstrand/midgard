'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ControlTargetsContext } from '../../../components/control/context'
import { cn } from '../../../core/cn'
import { useA11yAnnouncements } from '../../../hooks/a11y/use-a11y-announcements'
import { useControllable } from '../../../hooks/use-controllable'
import { ControlScope } from '../../../primitives/control/context'
import type { FormActions } from '../../../primitives/form/context'
import { FormProvider } from '../../../primitives/form/context'
import { useFormEarlyEdits } from '../../../primitives/form/use-form-early-edits'
import { useIntl } from '../../../primitives/intl/context'
import { k } from '../../../recipes/kata/form-filters'
import type { AccessibleName } from '../../../types/accessible-name'
import { noop } from '../../../utilities/noop'
import {
	countActiveFilters,
	filtersFormState,
	formatActiveFilters,
	hasFiltersToClear,
	writeFilter,
} from '../engine/form-filters'
import { formFiltersAxis } from '../engine/form-filters-axis'
import type { FormFiltersLayout } from '../engine/types'
import { useFormStore } from '../use-form-store'
import type { FormFiltersContextValue, FormFiltersRegionsContextValue } from './context'
import { FormFiltersContext, FormFiltersRegionsContext } from './context'

type FilterValue = Record<string, unknown>

/**
 * Props for {@link FormFilters}. Generic over the filter-value record `T`. The
 * `<fieldset>` of the bar takes the rest. `defaultValue` holds the record.
 */
export type FormFiltersProps<T extends FilterValue = FilterValue> = AccessibleName &
	Omit<
		ComponentProps<'fieldset'>,
		'aria-label' | 'aria-labelledby' | 'defaultValue' | 'children'
	> & {
		/** Controlled filter value. Pair it with `onValueChange`. */
		value?: T
		/** Initial filter value when uncontrolled. */
		defaultValue?: T
		/** Fires when the filter value changes, with the next value. */
		onValueChange?: (value: T) => void
		/** Fires when the clear action of the bar runs, after the value resets. */
		onClear?: () => void
		/**
		 * How the bar answers a width that cannot hold its fields. See
		 * {@link FormFiltersLayout}.
		 *
		 * A `rail` keeps each field at its given width and does not shrink it.
		 * Give each field a width through its `className`. Under a
		 * `rail`, a field has no `w-full` default. A field with no width takes the
		 * width of its content.
		 *
		 * @defaultValue 'stack'
		 */
		layout?: FormFiltersLayout
		/**
		 * A {@link FormFiltersBar}, holding a {@link FormFiltersRow} of fields and
		 * whatever acts on the whole bar. Content above or below that line goes
		 * before or after it.
		 */
		children: ReactNode
	}

// The value of a bar that holds none. One object, so the context value keeps
// its identity.
const NO_FILTERS: Record<string, unknown> = {}

/**
 * A bar of filter controls over a `Record` value. It is the form store of its
 * fields, so a field is written as in a `Form`: a control binds the slot of its
 * `name`, and a `Field` around it holds its `Label`. The bar removes an empty
 * field (`undefined`, `null`, `''`, or an empty array) from the value, so
 * the value holds only the set fields.
 *
 * @remarks
 * Give `value` and `onValueChange` to control the bar, or `defaultValue` to let
 * it hold its own value. The own `value` or `checked` of a control wins over the
 * slot, as in a `Form`. A control that does not bind by `name` binds through
 * `useFormValue`. A bar in a `Form` holds its own fields, and they do not reach
 * the `Form`.
 * A clear sets the value to `defaultValue`, or to an empty record when there is
 * no default. The bar is a `<fieldset>`, which has the `group` role. Give
 * `aria-label` or `aria-labelledby` to name it. When the count of the active
 * fields changes, the bar announces it to assistive technology (WCAG 4.1.3).
 * A `disabled` bar also disables the controls that are not form-associated,
 * as a disabled `Fieldset` does.
 *
 * The root is the coordinator and a column, and its regions are children. A
 * {@link FormFiltersClear} works anywhere inside the provider.
 * {@link FormFiltersBar} and {@link FormFiltersRow} give the layout a name, and
 * take the `equal` and scroll knobs that go with it.
 *
 * @example
 * ```tsx
 * <FormFilters aria-label="Filters">
 * 	<FormFiltersBar>
 * 		<FormFiltersRow>
 * 			<Field>
 * 				<Label>Search</Label>
 * 				<Input name="search" />
 * 			</Field>
 * 		</FormFiltersRow>
 * 		<FormFiltersClear>Clear</FormFiltersClear>
 * 	</FormFiltersBar>
 * </FormFilters>
 * ```
 *
 * @typeParam T - Shape of the filter-value record.
 */
export function FormFilters<T extends FilterValue = FilterValue>({
	value: valueProp,
	defaultValue,
	onValueChange,
	onClear,
	layout = 'stack',
	children,
	className,
	ref,
	...props
}: FormFiltersProps<T>) {
	const rootRef = useRef<HTMLFieldSetElement>(null)

	const setRef = useComposedRefs(rootRef, ref)

	useFormEarlyEdits(rootRef)

	const [state, setState] = useControllable<T>({
		value: valueProp,
		defaultValue,
		onValueChange: onValueChange && ((next) => next != null && onValueChange(next)),
	})

	const filterValue = (state ?? NO_FILTERS) as T

	const setValue = useCallback(
		(name: string, fieldValue: unknown) => {
			setState((prev) => writeFilter(prev ?? undefined, name, fieldValue))
		},
		[setState],
	)

	// A clear counts as a form reset, so a control drops a partial entry that
	// leaves its value as it was.
	const [resets, setResets] = useState(0)

	// Each reset of the bar: the clear action and the reset of the form actions.
	// Without a default, drop keys entirely, matching setValue's delete semantics.
	const reset = useCallback(
		(next?: Record<string, unknown>) => {
			setState((next ?? defaultValue ?? {}) as T)

			setResets((prev) => prev + 1)
		},
		[defaultValue, setState],
	)

	const handleClear = useCallback(() => {
		reset()

		onClear?.()
	}, [reset, onClear])

	// The bar is the form store of its fields. Each control binds the slot
	// that its `name` gives, as it binds a field of a `Form`.
	const formState = useMemo(() => filtersFormState(filterValue), [filterValue])

	const store = useFormStore(formState)

	const formActions: FormActions = useMemo(
		() => ({
			getValue: (name) => store.getState().values[name],
			setValue,
			changeRows: noop,
			setErrors: noop,
			setFormError: noop,
			setTouched: noop,
			reset,
		}),
		[store, setValue, reset],
	)

	const intl = useIntl()

	const activeCount = useMemo(() => countActiveFilters(filterValue), [filterValue])

	// A clear restores the default, so a bar that holds its default has nothing to clear.
	const clearable = useMemo(
		() => hasFiltersToClear(filterValue, defaultValue),
		[filterValue, defaultValue],
	)

	// Changing a filter re-renders results silently; narrate the active count
	// (WCAG 4.1.3). The hook skips the initial value.
	useA11yAnnouncements(formatActiveFilters(intl, activeCount))

	const label = 'aria-label' in props ? props['aria-label'] : undefined

	const labelledBy = 'aria-labelledby' in props ? props['aria-labelledby'] : undefined

	const regions: FormFiltersRegionsContextValue = useMemo(
		() => ({ ...formFiltersAxis(layout), name: { label, labelledBy } }),
		[layout, label, labelledBy],
	)

	const context: FormFiltersContextValue = useMemo(
		() => ({ value: filterValue, setValue, clear: handleClear, activeCount, clearable, layout }),
		[filterValue, setValue, handleClear, activeCount, clearable, layout],
	)

	return (
		<FormFiltersContext value={context}>
			<FormFiltersRegionsContext value={regions}>
				<FormProvider store={store} actions={formActions} resets={resets}>
					{/* A bar inside a Form holds its own fields. Its own provider has no
					submit, so the submit lock of the Form does not reach them, and it keeps
					its fields out of the focus of a refused submit. The scope holds the bare
					native fields of the bar by the same rule, so it renders the bar. A
					disabled bar disables the Control cascade, as a Fieldset does. */}
					<ControlTargetsContext value={undefined}>
						<ControlScope disabled={props.disabled} root={rootRef}>
							{/* `min-w-auto` replaces the min-content floor of a `<fieldset>`, so
							the bar sizes as a `<div>` does. The anchor comes after the spread,
							because `FormFiltersClear` finds the bar by it. The bar takes the
							focus from a clear trigger that goes, and it is not a tab stop. */}
							<fieldset
								{...props}
								ref={setRef}
								data-slot="form-filters"
								tabIndex={-1}
								className={cn(k().base, className)}
							>
								{children}
							</fieldset>
						</ControlScope>
					</ControlTargetsContext>
				</FormProvider>
			</FormFiltersRegionsContext>
		</FormFiltersContext>
	)
}
