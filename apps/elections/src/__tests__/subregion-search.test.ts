// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SubregionSearch } from '../components/race-detail/subregion-search'
import { COUNTRIES } from '../countries'
import { stubBox } from './fixtures/measured-box'

const { subregion: level } = COUNTRIES.us

if (level === null) throw new Error('The US has no level of counties.')

/** A county with no votes yet. */
const subregion = (id: string, name: string) => ({
	id,
	name,
	reporting: 0,
	counted: false,
	candidates: [],
})

describe('SubregionSearch', () => {
	it('lists the counties that match in the order of their names, and opens the pick', async () => {
		// A panel hides while its anchor has no box.
		stubBox(400, 400)

		const onSubregion = vi.fn()

		render(
			h(SubregionSearch, {
				level,
				subregions: [
					subregion('29510', 'St. Louis City'),
					subregion('29095', 'Jackson'),
					subregion('29189', 'St. Louis'),
				],
				onSubregion,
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

		expect(onSubregion).toHaveBeenCalledExactlyOnceWith('29510')
	})

	it('finds a county as the map writes its name', async () => {
		stubBox(400, 400)

		render(
			h(SubregionSearch, {
				level,
				subregions: [subregion('18141', 'St Joseph'), subregion('22059', 'La Salle')],
				onSubregion: () => {},
			}),
		)

		const search = screen.getByRole('combobox', { name: 'Search counties' })

		fireEvent.change(search, { target: { value: 'St. Joseph' } })

		expect(await screen.findByRole('option', { name: 'St Joseph' })).toBeInTheDocument()

		fireEvent.change(search, { target: { value: 'LaSalle' } })

		expect(await screen.findByRole('option', { name: 'La Salle' })).toBeInTheDocument()
	})

	it('says that the counties load until the race gives them', async () => {
		stubBox(400, 400)

		render(
			h(SubregionSearch, {
				level,
				subregions: undefined,
				onSubregion: () => {},
			}),
		)

		fireEvent.change(screen.getByRole('combobox', { name: 'Search counties' }), {
			target: { value: 'f' },
		})

		expect(await screen.findByRole('listbox')).toHaveAttribute('aria-busy', 'true')

		expect(screen.queryByText('No results')).toBeNull()
	})
})
