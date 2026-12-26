// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import type { AddressProvider } from 'ui/address-input'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { TripFormDrawer } from '../../components/place-form-drawer/trip-form-drawer'
import { trip } from '../fixtures'

const { geocode, findArea } = vi.hoisted(() => ({
	geocode: vi.fn<AddressProvider>(),
	findArea: vi.fn<AddressProvider>(),
}))

vi.mock('../../components/place-form-drawer/place-geocoder', () => ({
	placeSearch: geocode,
	createPlaceSearch: () => geocode,
	areaGeocoder: findArea,
}))

/** The trip that each save stores. */
const STORED = trip('stored')

beforeEach(() => {
	sessionStorage.clear()

	geocode.mockReset().mockResolvedValue([])

	findArea
		.mockReset()
		.mockResolvedValue([{ id: 'R1:state', label: 'Oregon', latitude: 44, longitude: -120 }])
})

const press = (name: string) =>
	act(async () => fireEvent.click(screen.getByRole('button', { name })))

/** Types in the search that has the name. */
function type(name: string, text: string) {
	const search = screen.getByRole('combobox', { name })

	act(() => search.focus())

	fireEvent.change(search, { target: { value: text } })
}

/**
 * Opens the picker that has the name, and picks each option in turn. An open
 * picker hides the Drawer around it, and in jsdom its own panel too. A hidden
 * option has no accessible name, so its text finds it.
 */
async function pickOption(name: string, ...texts: string[]) {
	fireEvent.click(screen.getByRole('combobox', { name }))

	for (const text of texts) {
		// The options of the last panel can still be on the page while it closes.
		const option = await waitFor(() => {
			const options = screen.getAllByRole('option', { hidden: true })

			const found = options.find((each) => each.textContent === text)

			if (found === undefined) throw new Error(`No option ${text}`)

			return found
		})

		await act(async () => fireEvent.click(option))
	}
}

it('saves typed coordinates with the town that the geocoder finds at the submit', async () => {
	const onSubmit = vi.fn(async () => STORED)

	const onOpenTrip = vi.fn()

	render(
		<TripFormDrawer
			target={{ trip: null }}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenTrip={onOpenTrip}
			places={[]}
		/>,
		{ wrapper: UIProvider },
	)

	type('Location', 'oregon')

	fireEvent.click(await screen.findByRole('option', { name: /Oregon/ }))

	fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Coast' } })

	fireEvent.change(screen.getByRole('textbox', { name: 'Dates Start' }), {
		target: { value: '09152026' },
	})

	fireEvent.change(screen.getByRole('textbox', { name: 'Dates End' }), {
		target: { value: '09172026' },
	})

	await press('Add place')

	type('Place 1', '45.7184, -123.9351')

	const name = screen.getByRole('textbox', { name: 'Name of place 1' })

	// The reader leaves the search with no pick.
	act(() => name.focus())

	fireEvent.change(name, { target: { value: 'Lookout' } })

	await pickOption('Category of place 1', 'Food')

	geocode.mockResolvedValue([
		{ id: 'coordinates', label: '45.7184, -123.9351', address: { city: 'Manzanita' } },
	])

	await press('Add trip')

	expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Coast' }), [
		{
			place: expect.objectContaining({
				name: 'Lookout',
				address: '45.7184, -123.9351',
				city: 'Manzanita',
				latitude: 45.7184,
				longitude: -123.9351,
			}),
		},
	])

	expect(onOpenTrip).toHaveBeenCalledExactlyOnceWith(STORED)
})

it('requires the location, the name, and the dates', async () => {
	const onSubmit = vi.fn(async () => STORED)

	render(
		<TripFormDrawer
			target={{ trip: null }}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenTrip={vi.fn()}
			places={[]}
		/>,
		{ wrapper: UIProvider },
	)

	await press('Add trip')

	expect(screen.getAllByText('Fill in this field.')).toHaveLength(3)

	expect(onSubmit).not.toHaveBeenCalled()
})

it('shows on the dates that the new days leave out a visit', async () => {
	const onSubmit = vi.fn(async () => {
		throw new RequestError('The new days would leave out a visit.', 409, 'trip-days-exclude-visits')
	})

	render(
		<TripFormDrawer
			target={{ trip: trip('t1') }}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenTrip={vi.fn()}
			places={[]}
		/>,
		{ wrapper: UIProvider },
	)

	await press('Save changes')

	expect(screen.getAllByText('The new days would leave out a visit.')).toHaveLength(1)

	expect(screen.getByRole('textbox', { name: 'Dates Start' })).toBeInvalid()

	expect(screen.getByRole('textbox', { name: 'Name' })).toBeValid()
})

it('shows each other refusal in an alert', async () => {
	const onSubmit = vi.fn(async () => {
		throw new RequestError('A photo is gone.', 409, 'photo-missing')
	})

	render(
		<TripFormDrawer
			target={{ trip: trip('t1') }}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenTrip={vi.fn()}
			places={[]}
		/>,
		{ wrapper: UIProvider },
	)

	await press('Save changes')

	expect(screen.getByRole('alert')).toHaveTextContent('A photo is gone.')

	expect(screen.getByRole('textbox', { name: 'Dates Start' })).toBeValid()
})

it('opens nothing after an edit of a trip', async () => {
	const onSubmit = vi.fn(async () => STORED)

	const onOpenTrip = vi.fn()

	render(
		<TripFormDrawer
			target={{ trip: trip('t1') }}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenTrip={onOpenTrip}
			places={[]}
		/>,
		{ wrapper: UIProvider },
	)

	await press('Save changes')

	expect(onSubmit).toHaveBeenCalledOnce()

	expect(onOpenTrip).not.toHaveBeenCalled()
})
