// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { Form } from 'ui/modules/form'
import { describe, expect, it } from 'vitest'
import { PlaceWebsiteField } from '../../components/place-form-drawer/place-website-field'

describe('PlaceWebsiteField', () => {
	it('opens an address with one slash after the scheme at its website', () => {
		render(
			<Form defaultValues={{ url: 'https:/katz.com/menu' }}>
				<PlaceWebsiteField />
			</Form>,
		)

		expect(screen.getByRole('link', { name: 'Open website' })).toHaveAttribute(
			'href',
			'https://katz.com/menu',
		)
	})
})
