// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlaceFilters } from '../../components/place-filters'
import type { PlaceFilterValue } from '../../utilities/places-filter'

/** Whether the bar over `value` shows Clear. */
function showsClear(value: PlaceFilterValue, hasTrips: boolean): boolean {
	render(
		h(PlaceFilters, {
			value,
			onValueChange: vi.fn(),
			regionNames: ['Portugal'],
			regionLabel: 'All countries',
			drilled: null,
			onDrill: vi.fn(),
			hasTrips,
		}),
	)

	return screen.queryByRole('button', { name: 'Clear' }) !== null
}

describe('PlaceFilters', () => {
	it('shows Clear for a Show value while the Show field shows', () => {
		expect(showsClear({ show: ['places'] }, true)).toBe(true)
	})

	// The reader deleted the last trip, so the Show field went away. Its value
	// stays in the address, and a Clear for a field that is not there undoes
	// nothing that the reader can see.
	it('shows no Clear for a Show value while the Show field is hidden', () => {
		expect(showsClear({ show: ['places'] }, false)).toBe(false)
	})

	it('shows Clear for a category without trips', () => {
		expect(showsClear({ categories: ['food'] }, false)).toBe(true)
	})

	// The world map lists every country that holds a place, which is a long list,
	// so the reader types to find one. The match folds accents, as the palette does.
	it('narrows the region picker to the regions that match what the reader types', async () => {
		const onDrill = vi.fn()

		render(
			h(PlaceFilters, {
				value: {},
				onValueChange: vi.fn(),
				regionNames: ['Brazil', 'Portugal', 'São Tomé and Príncipe'],
				regionLabel: 'All countries',
				drilled: null,
				onDrill,
				hasTrips: false,
			}),
		)

		const input = screen.getByRole('combobox', { name: 'All countries' })

		await act(async () => {
			input.focus()
			fireEvent.change(input, { target: { value: 'sao' } })
		})

		// jsdom has no layout, so the panel never gets a position and keeps the
		// `visibility: hidden` it holds until it has one.
		const options = await screen.findAllByRole('option', { hidden: true })

		expect(options.map((option) => option.textContent)).toEqual(['São Tomé and Príncipe'])

		await act(async () => {
			fireEvent.click(options[0] as HTMLElement)
		})

		expect(onDrill).toHaveBeenCalledWith('São Tomé and Príncipe')
	})

	it.each(['south sudan', 's. sudan'])(
		'finds a country in the region picker by %s, and drills by its atlas name',
		async (query) => {
			const onDrill = vi.fn()

			render(
				h(PlaceFilters, {
					value: {},
					onValueChange: vi.fn(),
					regionNames: ['Portugal', 'S. Sudan'],
					regionLabel: 'All countries',
					drilled: null,
					onDrill,
					hasTrips: false,
				}),
			)

			const input = screen.getByRole('combobox', { name: 'All countries' })

			await act(async () => {
				input.focus()
				fireEvent.change(input, { target: { value: query } })
			})

			const options = await screen.findAllByRole('option', { hidden: true })

			expect(options.map((option) => option.textContent)).toEqual(['South Sudan'])

			await act(async () => {
				fireEvent.click(options[0] as HTMLElement)
			})

			expect(onDrill).toHaveBeenCalledWith('S. Sudan')
		},
	)

	it('shows no Today button in the calendar of a custom range', async () => {
		// The bar loads the picker on demand, so the test loads its code first.
		await import('ui/date-picker')

		render(
			h(PlaceFilters, {
				value: {},
				onValueChange: vi.fn(),
				regionNames: ['Portugal'],
				regionLabel: 'All countries',
				drilled: null,
				onDrill: vi.fn(),
				hasTrips: false,
			}),
		)

		fireEvent.click(await screen.findByRole('combobox', { name: 'Visited when' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Custom range', hidden: true }))

		await screen.findByLabelText('Start')

		fireEvent.click(screen.getAllByLabelText('Open calendar')[0] as HTMLElement)

		await screen.findByRole('listbox', { hidden: true })

		expect(screen.queryByText('Today')).toBeNull()
	})

	it('shows the full name of the country that the view is cut to', () => {
		render(
			h(PlaceFilters, {
				value: {},
				onValueChange: vi.fn(),
				regionNames: ['S. Sudan'],
				regionLabel: 'All countries',
				drilled: 'S. Sudan',
				onDrill: vi.fn(),
				hasTrips: false,
			}),
		)

		expect(screen.getByRole('combobox', { name: 'All countries' })).toHaveValue('South Sudan')
	})

	// The picker of the world map becomes the picker of the states, so a focus that
	// stays would hold the keyboard of a phone over the new map.
	it('takes the focus from the region picker when the reader picks a region', async () => {
		render(
			h(PlaceFilters, {
				value: {},
				onValueChange: vi.fn(),
				regionNames: ['Portugal', 'United States'],
				regionLabel: 'All countries',
				drilled: null,
				onDrill: vi.fn(),
				hasTrips: false,
			}),
		)

		const input = screen.getByRole('combobox', { name: 'All countries' })

		await act(async () => {
			input.focus()
			fireEvent.change(input, { target: { value: 'united' } })
		})

		expect(input).toHaveFocus()

		// jsdom keeps the panel at `visibility: hidden`, which also hides its names.
		const [option] = await screen.findAllByRole('option', { hidden: true })

		await act(async () => {
			fireEvent.click(option as HTMLElement)
		})

		expect(input).not.toHaveFocus()

		expect(input).toHaveAttribute('aria-expanded', 'false')
	})

	it('keeps the focus in the region picker when the reader clears the region', async () => {
		const onDrill = vi.fn()

		render(
			h(PlaceFilters, {
				value: {},
				onValueChange: vi.fn(),
				regionNames: ['Portugal'],
				regionLabel: 'All countries',
				drilled: 'Portugal',
				onDrill,
				hasTrips: false,
			}),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
		})

		expect(onDrill).toHaveBeenCalledWith(null)

		expect(screen.getByRole('combobox', { name: 'All countries' })).toHaveFocus()
	})
})
