// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { Form } from 'ui/modules/form'
import { describe, expect, it } from 'vitest'
import { PlaceWebsiteField } from '../../components/place-form-drawer/place-website-field'

describe('PlaceWebsiteField', () => {
	it.each([
		['one slash after the scheme', 'https:/katz.com/menu'],
		['no scheme', 'katz.com/menu'],
	])('opens an address with %s at its website, and leaves the text as typed', (_, url) => {
		render(
			<Form defaultValues={{ url }}>
				<PlaceWebsiteField />
			</Form>,
		)

		expect(screen.getByRole('link', { name: 'Open website' })).toHaveAttribute(
			'href',
			'https://katz.com/menu',
		)

		const input = screen.getByRole('textbox', { name: 'Website' })

		expect(input).toHaveValue(url)

		expect(input).toBeValid()

		expect(input).toHaveAttribute('placeholder', 'example.com')
	})

	it('gives the URL keyboard, with no change to what the reader types', () => {
		render(
			<Form defaultValues={{ url: '' }}>
				<PlaceWebsiteField />
			</Form>,
		)

		const input = screen.getByRole('textbox', { name: 'Website' })

		expect(input).toHaveAttribute('inputmode', 'url')

		expect(input).toHaveAttribute('autocapitalize', 'none')

		expect(input).toHaveAttribute('autocorrect', 'off')

		expect(input).toHaveAttribute('spellcheck', 'false')
	})
})
