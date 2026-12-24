// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { AddressSuggestion } from 'ui/address-input'
import { Form, useFormValue } from 'ui/modules/form'
import { describe, expect, it } from 'vitest'
import { PlaceAddressField } from '../../components/place-form-drawer/place-address-field'
import { PlaceSearchField } from '../../components/place-form-drawer/place-search-field'

const STORED: AddressSuggestion = {
	id: 'p1',
	label: '12 Bay St, Astoria',
	latitude: 46.18,
	longitude: -123.83,
}

/** The match that the form holds, as its id and its label. */
function Held() {
	const { value } = useFormValue<AddressSuggestion>('place', {})

	return (
		<output aria-label="Held match">
			{value === undefined ? 'none' : `${value.id}: ${value.label}`}
		</output>
	)
}

/** The two location fields, with the values of a new place or of a record on file. */
function renderFields(values: { place?: AddressSuggestion; address: string }) {
	render(
		<Form defaultValues={{ place: undefined, name: '', ...values }}>
			<PlaceSearchField />

			<PlaceAddressField />

			<Held />
		</Form>,
	)

	return { search: screen.getByLabelText('Search'), address: screen.getByLabelText('Address') }
}

/** Types coordinates in the search and leaves it, with no pick. */
function leaveWith(search: HTMLElement, text: string) {
	fireEvent.focus(search)

	fireEvent.change(search, { target: { value: text } })

	fireEvent.blur(search)
}

describe('PlaceSearchField', () => {
	it('keeps typed coordinates when the reader leaves the search', () => {
		const { search } = renderFields({ address: '' })

		leaveWith(search, '45.7184 N, 123.9351 W')

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)

		expect(search).toHaveValue('45.7184, -123.9351')
	})

	it('keeps typed coordinates on Enter before the menu opens', () => {
		const { search } = renderFields({ address: '' })

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.keyDown(search, { key: 'Enter' })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)
	})

	it('drops coordinates on Escape', () => {
		const { search } = renderFields({ address: '' })

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.keyDown(search, { key: 'Escape' })

		fireEvent.blur(search)

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('drops a name that the reader did not pick', () => {
		const { search } = renderFields({ address: '' })

		leaveWith(search, 'Clearwater')

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('clears the address on file, because it names a different position', () => {
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('')
	})

	it('leaves an address that the reader typed', () => {
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

		fireEvent.change(address, { target: { value: 'North trailhead' } })

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('North trailhead')
	})
})

describe('PlaceAddressField', () => {
	it('clears the match when the reader types an address', () => {
		const { address } = renderFields({ place: STORED, address: STORED.label })

		fireEvent.change(address, { target: { value: '14 Bay St' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('keeps coordinates when the reader types an address', () => {
		const { search, address } = renderFields({ address: '' })

		leaveWith(search, '45.7184, -123.9351')

		fireEvent.change(address, { target: { value: 'North trailhead' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)
	})
})
