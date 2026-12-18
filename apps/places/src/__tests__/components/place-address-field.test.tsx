// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { Form } from 'ui/modules/form'
import { describe, expect, it } from 'vitest'
import { PlaceAddressField } from '../../components/place-form-drawer/place-address-field'

describe('PlaceAddressField', () => {
	// The decimal keypad of a phone has no minus key, and a south latitude or a
	// west longitude needs one.
	it.each(['Latitude', 'Longitude'])('does not ask for the decimal keypad in %s', (label) => {
		render(
			<Form defaultValues={{ locateBy: 'coordinates', latitude: '', longitude: '' }}>
				<PlaceAddressField />
			</Form>,
		)

		expect(screen.getByLabelText(label)).not.toHaveAttribute('inputmode', 'decimal')
	})
})
