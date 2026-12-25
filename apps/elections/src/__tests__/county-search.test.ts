// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CountySearch } from '../components/race-detail/county-search'
import { stubBox } from './fixtures/measured-box'

/** A county with no votes yet. */
const county = (fips: string, name: string) => ({
	fips,
	name,
	reporting: 0,
	counted: false,
	candidates: [],
})

describe('CountySearch', () => {
	it('lists the counties that match in the order of their names, and opens the pick', async () => {
		// A panel hides while its anchor has no box.
		stubBox(400, 400)

		const onCounty = vi.fn()

		render(
			h(CountySearch, {
				counties: [
					county('29510', 'St. Louis City'),
					county('29095', 'Jackson'),
					county('29189', 'St. Louis'),
				],
				failed: false,
				onCounty,
			}),
		)

		fireEvent.change(screen.getByRole('combobox', { name: 'Search counties' }), {
			target: { value: 'louis' },
		})

		await waitFor(() =>
			expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
				'St. Louis',
				'St. Louis City',
			]),
		)

		fireEvent.click(await screen.findByRole('option', { name: 'St. Louis City' }))

		expect(onCounty).toHaveBeenCalledExactlyOnceWith('29510')
	})
})
