'use client'

import { MapPin } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../../core/cn'
import { useFormField } from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/combobox'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import type { ComboboxProps } from '../combobox'
import { Combobox, ComboboxDescription, ComboboxLabel, ComboboxOption } from '../combobox'
import { useControlFallbackLabel } from '../control/use-control-fallback-label'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { Icon } from '../icon'
import type { ClearableOptions } from '../input/input-clearable'
import { Loading } from '../loading'
import { photonProvider } from './address-input-photon'
import type { AddressProvider, AddressSuggestion } from './types'
import { useAddressInputSuggestions } from './use-address-input-suggestions'

const messages = defineMessages({
	placeholder: {
		id: 'ui.addressInput.placeholder',
		defaultMessage: 'Enter an address',
		description:
			'The placeholder of a field that searches for an address or a place. It is also the name of the field when no label names it.',
	},
})

/** Props for {@link AddressInput}; selection is an {@link AddressSuggestion}, bound by `name`, controlled via `value`, or uncontrolled via `defaultValue`. */
export type AddressInputProps = Omit<
	ComboboxProps<AddressSuggestion>,
	| 'value'
	| 'defaultValue'
	| 'onValueChange'
	| 'multiple'
	| 'displayValue'
	| 'summarize'
	| 'suffix'
	| 'open'
	| 'defaultOpen'
	| 'onOpenChange'
	| 'query'
	| 'onQueryChange'
	| 'clearOnEmpty'
	| 'children'
	| 'placeholder'
	| 'clearable'
	| 'closeOnSelect'
	| 'loading'
> & {
	/**
	 * Closes the menu on select.
	 * @defaultValue true
	 */
	closeOnSelect?: boolean
	/**
	 * Binds the selection to the enclosing Form field of this name
	 * (CONVENTIONS §7.2). Seed `Form.defaultValues` with an
	 * {@link AddressSuggestion} or `undefined`; the field's errors mark the
	 * control invalid.
	 */
	name?: string
	/** Controlled selection. `undefined` leaves the input uncontrolled; `null` keeps it controlled with no selection (CONVENTIONS §7.3). */
	value?: AddressSuggestion | null
	/** Initial selection when uncontrolled and not form-bound. */
	defaultValue?: AddressSuggestion
	/** Fires when the selection changes, with the new {@link AddressSuggestion}, or `null` when it is cleared. */
	onValueChange?: (value: AddressSuggestion | null) => void
	/**
	 * Geocoding strategy resolving the query to suggestions.
	 * @defaultValue {@link photonProvider}
	 */
	provider?: AddressProvider
	/**
	 * The text of the input when it is empty.
	 * @defaultValue `'Enter an address'`, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * Shows a clear button in place of the pin while an address is selected.
	 * The `label` option names the button, by default `'Clear selection'` in
	 * the language of the reader.
	 * @defaultValue true
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Delay in milliseconds before the typed query triggers a provider fetch.
	 * A negative value counts as 0.
	 * @minimum 0
	 * @defaultValue 500
	 */
	debounce?: number
	/**
	 * Shortest query length that triggers a fetch; below it the menu stays empty.
	 * The length counts only the characters inside the leading and trailing white
	 * space, so a query of white space only does not fetch. The `provider` gets
	 * the query as typed.
	 * @defaultValue 3
	 */
	minQueryLength?: number
	/**
	 * Fires when the `provider` rejects, with whatever it threw.
	 *
	 * The field does not report this itself. A failed fetch closes the menu, so
	 * "No results" always means that the provider found nothing. The text
	 * stays, and a press on the field or an arrow key searches again. A provider
	 * outage, a refused key, and a network failure all land here.
	 * An aborted fetch does not: a new keystroke or a closed menu cancels the
	 * previous request by design. Use it to surface the failure, or to fall back to
	 * a plain text field.
	 */
	onError?: (error: unknown) => void
	/**
	 * Accessible name for the field. Defaults to the placeholder, where no
	 * `<Field>`/`<Label>` and no `aria-labelledby` names it.
	 */
	'aria-label'?: string
}

/**
 * An address field that suggests matches from a geocoding `provider` as the
 * reader types. Built on `<Combobox>`: debounces the query by `debounce`,
 * fetches once the query reaches `minQueryLength`, and renders each
 * {@link AddressSuggestion} as a labeled option with optional description. The
 * suffix tracks selection state. It shows a `<Loading>` while fetching,
 * and a `<MapPin>` when empty or disabled. Otherwise it cedes the slot to the
 * Combobox clear button. The whole field shows the busy state while a fetch is
 * in flight: it pulses, or it dims for a reader who asked for less motion. The
 * open list then says "Loading" in place of "No results".
 *
 * It searches by business or place name as readily as by address. The default
 * provider leads a named match with its name and carries the street line
 * beneath. Typing "Clearwater Restaurant" therefore resolves the restaurant and
 * its position. The selection carries the parts either way:
 * {@link AddressSuggestion.name}, `address`, `latitude`, `longitude`. A
 * consumer can therefore store the name and the address apart, or plot the point.
 *
 * @remarks
 * Client component. Defaults to {@link photonProvider}; reach for
 * {@link createPhotonProvider} to bias the ranking toward a place or narrow the
 * layers. In-flight requests are aborted on query change or close. Reads the
 * enclosing Control context for disabled state and accessible name (falls back
 * to `placeholder`).
 */
export function AddressInput({
	name: nameProp,
	value,
	defaultValue,
	onValueChange,
	provider = photonProvider,
	debounce = 500,
	minQueryLength = 3,
	onError,
	placeholder: placeholderProp,
	clearable = true,
	className,
	'aria-label': ariaLabel,
	...props
}: AddressInputProps) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const placeholder = placeholderProp ?? intl.formatMessage(messages.placeholder)

	const [query, setQuery] = useState('')

	const [menuRequested, setMenuRequested] = useState(false)

	const { suggestions, loading, ready } = useAddressInputSuggestions({
		enabled: menuRequested,
		provider,
		query,
		debounce,
		minQueryLength,
		onError: (error) => {
			// An open menu would say "No results", which is not known here, and it
			// would cover a message under the field. The request ends too, so the next
			// press or arrow key opens the menu again and starts a new search.
			setMenuRequested(false)

			onError?.(error)
		},
	})

	// The Combobox this wraps composes the §7.2 cascade itself, so `name` is
	// forwarded rather than bound again here: one writer on the field, and the
	// `invalid` it derives from that field reaches the control for free.
	const bound = useFormField(name)

	// The Combobox owns the selection and reports each change itself. This state
	// only mirrors a pick that no `value` and no field hold, so the suffix below can
	// ask whether anything is selected. An undefined suffix gives the slot to the
	// clear button of the Combobox.
	const [picked, setPicked] = useState(defaultValue)

	// The same order as the cascade of the Combobox (`useFormValue`): an explicit
	// `value` wins over the field, and the field wins over the mirror.
	const held = bound === undefined ? picked : (bound.value as AddressSuggestion | null | undefined)

	// A `null` value is empty, in the prop and in the field.
	const selected = (value === undefined ? held : value) ?? undefined

	const fallbackLabel = useControlFallbackLabel(placeholder)

	// Disabled and read-only suppress the clear button; keep the pin rather
	// than letting the slot fall back to the Combobox chevron. The state resolves
	// as the Combobox resolves it, so a locked scope, such as a Form while a
	// submit runs, keeps the pin too. With `clearable` off there is no clear
	// button, so the pin stays too.
	const { disabled, readOnly } = useControlProps({
		disabled: props.disabled,
		readOnly: props.readOnly,
	})

	const showPin = selected === undefined || disabled || readOnly || !clearable

	const pin = showPin ? <Icon icon={MapPin} /> : undefined

	const suffix = loading ? <Loading /> : pin

	return (
		<Combobox<AddressSuggestion>
			{...props}
			data-slot="address-input"
			name={name}
			value={value}
			defaultValue={defaultValue}
			displayValue={(suggestion) => suggestion.label}
			onValueChange={(next) => {
				setPicked(next ?? undefined)

				onValueChange?.(next)
			}}
			loading={loading}
			className={cn(loading && k.busy, className)}
			placeholder={placeholder}
			// Yields to a wrapping `<Field>`/`<Label>` from the first render: an own
			// name shadows it, and a placeholder is not a programmatic name.
			aria-label={ariaLabel ?? fallbackLabel}
			clearOnEmpty
			clearable={clearable}
			suffix={suffix}
			open={ready && menuRequested}
			onOpenChange={setMenuRequested}
			onQueryChange={setQuery}
		>
			{/* Keyed by occurrence, not by the id alone: a provider is pluggable, so
			    its ids are its own claim and not this component's guarantee. Photon
			    breaks it in practice: one OSM object is several documents in its
			    index. A search for "Clearwater" therefore returns the same relation
			    twice, once as a village and once as a locality. Both are results a reader
			    can pick, so the pair is kept and only the key is made unique.
			    Selection compares the suggestion objects themselves, which stay
			    distinct however their ids collide. */}
			{keyByOccurrence(suggestions.map((suggestion) => suggestion.id)).map(({ key }, index) => {
				const suggestion = suggestions[index]

				if (suggestion === undefined) return null

				return (
					<ComboboxOption key={key} value={suggestion}>
						<ComboboxLabel>{suggestion.label}</ComboboxLabel>
						{suggestion.description ? (
							<ComboboxDescription>{suggestion.description}</ComboboxDescription>
						) : null}
					</ComboboxOption>
				)
			})}
		</Combobox>
	)
}
