// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MapSearch } from '../components/map-search'
import { COUNTRIES } from '../countries'
import { stubBox } from './fixtures/measured-box'

const { subregion: level } = COUNTRIES.us

if (level === null) throw new Error('The US has no level of counties.')

describe('MapSearch', () => {
	it('lists the counties that match in the order of their names, and opens the pick', async () => {
		// A panel hides while its anchor has no box.
		stubBox(400, 400)

		const onRegion = vi.fn()

		render(
			h(MapSearch, {
				level,
				regions: [
					{ id: '29510', name: 'St. Louis City' },
					{ id: '29095', name: 'Jackson' },
					{ id: '29189', name: 'St. Louis' },
				],
				onRegion,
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

		expect(onRegion).toHaveBeenCalledExactlyOnceWith('29510')
	})

	it('finds a county as the map writes its name', async () => {
		stubBox(400, 400)

		render(
			h(MapSearch, {
				level,
				regions: [
					{ id: '18141', name: 'St Joseph' },
					{ id: '22059', name: 'La Salle' },
				],
				onRegion: () => {},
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
			h(MapSearch, {
				level,
				regions: undefined,
				onRegion: () => {},
			}),
		)

		fireEvent.change(screen.getByRole('combobox', { name: 'Search counties' }), {
			target: { value: 'f' },
		})

		expect(await screen.findByRole('listbox')).toHaveAttribute('aria-busy', 'true')

		expect(screen.queryByText('No results')).toBeNull()
	})
})
