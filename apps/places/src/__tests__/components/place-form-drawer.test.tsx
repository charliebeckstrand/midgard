// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlaceFormDrawer } from '../../components/place-form-drawer'
import { ADDRESS_NOT_FOUND } from '../../components/place-form-drawer/location-form'
import type { PlaceFormTarget } from '../../components/place-form-drawer/place-form'
import type { Place } from '../../types'
import { WORLD } from '../../utilities/places-view'
import { place, trip, visitWith } from '../fixtures'

const { geocode } = vi.hoisted(() => ({ geocode: vi.fn<AddressProvider>() }))

vi.mock('../../components/place-form-drawer/place-geocoder', async (original) => ({
	...(await original<object>()),
	placeSearch: geocode,
	createPlaceSearch: () => geocode,
}))

const HOUSE: AddressSuggestion = {
	id: 'W1:house',
	label: '16020 SW Tualatin-Sherwood Rd',
	address: { street: '16020 SW Tualatin-Sherwood Rd', city: 'Sherwood' },
	latitude: 45.36,
	longitude: -122.84,
}

/** The place that each save stores. */
const STORED = place('stored')

/** Renders the drawer that is open on `target`. */
function renderDrawer(target: PlaceFormTarget, places: Place[] = []) {
	const onSubmit = vi.fn(async () => STORED)

	const onOpenPlace = vi.fn()

	const onAddVisit = vi.fn()

	render(
		<PlaceFormDrawer
			target={target}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenPlace={onOpenPlace}
			onAddVisit={onAddVisit}
			places={places}
			trips={[]}
			view={WORLD}
		/>,
		{ wrapper: UIProvider },
	)

	return { onSubmit, onOpenPlace, onAddVisit }
}

/** Types an address and leaves the field. */
async function leaveWith(text: string) {
	const address = screen.getByLabelText('Address')

	await act(async () => {
		fireEvent.focus(address)

		fireEvent.change(address, { target: { value: text } })

		fireEvent.blur(address)
	})
}

/** Presses the submit button. */
async function save(name: string) {
	await act(async () => {
		fireEvent.click(screen.getByRole('button', { name }))
	})
}

describe('PlaceFormDrawer', () => {
	beforeEach(() => {
		// Not after each test, because the unmount of the cleanup writes a draft.
		sessionStorage.clear()

		geocode.mockReset().mockResolvedValue([])
	})

	it('says that a typed address was not found when the reader leaves the field', async () => {
		renderDrawer({ kind: 'place', place: null })

		await leaveWith(' 1 Nowhere St ')

		expect(geocode).toHaveBeenCalledExactlyOnceWith('1 Nowhere St', {
			signal: expect.any(AbortSignal),
		})

		expect(screen.getByText(ADDRESS_NOT_FOUND)).toBeInTheDocument()
	})

	it('saves the match that the check of the address found, with one look-up', async () => {
		geocode.mockResolvedValue([HOUSE])

		const { onSubmit } = renderDrawer({ kind: 'place', place: place('p1') })

		await leaveWith('16020 SW Tualatin-Sherwood Rd')

		expect(screen.queryByText(ADDRESS_NOT_FOUND)).toBeNull()

		await save('Save changes')

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ latitude: HOUSE.latitude, longitude: HOUSE.longitude }),
		)

		expect(geocode).toHaveBeenCalledOnce()
	})

	it('finds the position on the save when the geocoder failed before', async () => {
		vi.stubGlobal('reportError', vi.fn())

		geocode
			.mockRejectedValueOnce(new Error('down'))
			.mockRejectedValueOnce(new Error('down'))
			.mockResolvedValue([HOUSE])

		const { onSubmit } = renderDrawer({ kind: 'place', place: place('p1') })

		await leaveWith('1 Slow St')

		expect(screen.queryByText(ADDRESS_NOT_FOUND)).toBeNull()

		await save('Save changes')

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ latitude: HOUSE.latitude, longitude: HOUSE.longitude }),
		)
	})

	it('saves an edit of a stored place with no question to the geocoder', async () => {
		const { onSubmit } = renderDrawer({ kind: 'place', place: place('p1') })

		await save('Save changes')

		expect(onSubmit).toHaveBeenCalledOnce()

		expect(geocode).not.toHaveBeenCalled()
	})

	it('requires each field of a new place, and no address where the search has coordinates', async () => {
		const { onSubmit } = renderDrawer({ kind: 'place', place: null })

		await save('Add place')

		// The name, the category, and the address. The visit starts on today.
		expect(screen.getAllByText('Fill in this field.')).toHaveLength(3)

		expect(screen.getByLabelText('Address')).toBeRequired()

		expect(screen.getByLabelText('Visited')).toBeRequired()

		const search = screen.getByLabelText('Search')

		await act(async () => {
			fireEvent.focus(search)

			fireEvent.change(search, { target: { value: '45.5, -122.5' } })
		})

		expect(screen.getByLabelText('Address')).not.toBeRequired()

		expect(screen.getAllByText('Fill in this field.')).toHaveLength(2)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('saves a visit with no question to the geocoder', async () => {
		const visit = visitWith('v1', [])

		const { onSubmit } = renderDrawer({
			kind: 'visit',
			place: place('p1', { visits: [visit] }),
			visit,
		})

		await save('Save visit')

		expect(onSubmit).toHaveBeenCalledOnce()

		expect(geocode).not.toHaveBeenCalled()
	})

	it('shows a refused photo on the photos, until the reader removes it', async () => {
		const visit = visitWith(
			'v1',
			['a', 'b'].map((key) => ({ key, url: `/${key}`, originalUrl: `/${key}` })),
		)

		const { onSubmit } = renderDrawer({
			kind: 'visit',
			place: place('p1', { visits: [visit] }),
			visit,
		})

		onSubmit.mockRejectedValue(new RequestError('A photo is gone.', 409, 'photo-missing'))

		await save('Save visit')

		expect(screen.getAllByText('A photo is gone.')).toHaveLength(1)

		const add = screen.getByRole('button', { name: /Add photos/ })

		expect(add).toHaveAccessibleDescription('A photo is gone.')

		expect(add).toBeInvalid()

		await save('Remove photo 1')

		expect(screen.queryByText('A photo is gone.')).toBeNull()
	})

	it('shows on the day that a visit is outside its trip', async () => {
		const { onSubmit } = renderDrawer({ kind: 'visit', place: place('p1'), visit: null })

		onSubmit.mockRejectedValue(new RequestError('Outside the trip.', 400, 'visit-outside-trip'))

		await save('Add visit')

		expect(screen.getAllByText('Outside the trip.')).toHaveLength(1)

		expect(screen.getByLabelText('Visited')).toBeInvalid()
	})

	it('shows the refusal of a visit in an alert where the form shows no visit', async () => {
		const { onSubmit } = renderDrawer({ kind: 'place', place: place('p1') })

		onSubmit.mockRejectedValue(new RequestError('Outside the trip.', 400, 'visit-outside-trip'))

		await save('Save changes')

		expect(screen.getByRole('alert')).toHaveTextContent('Outside the trip.')
	})

	describe('after a save', () => {
		const entry = { visitedAt: new Date(2026, 7, 15), rating: 0, photos: [], review: '' }

		const held = place('p1')

		it.each([
			['opens a visit that started as a new place', { entry }, 1],
			['opens nothing after a plain new visit', {}, 0],
		])('%s', async (_case, target, times) => {
			const { onOpenPlace } = renderDrawer({ kind: 'visit', place: held, visit: null, ...target })

			await save('Add visit')

			expect(onOpenPlace.mock.calls).toEqual(times === 1 ? [[STORED]] : [])
		})

		it('opens a new place', async () => {
			geocode.mockResolvedValue([HOUSE])

			const { onOpenPlace } = renderDrawer({ kind: 'place', place: null })

			fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Harbor Inn' } })

			fireEvent.click(screen.getByLabelText('Category'))

			fireEvent.click(await screen.findByRole('option', { name: 'Food' }))

			// Its own address, because the look-up keeps the last match for the module.
			await leaveWith('1 Main St')

			await save('Add place')

			expect(onOpenPlace).toHaveBeenCalledExactlyOnceWith(STORED)
		})

		it('opens nothing after an edit', async () => {
			const { onSubmit, onOpenPlace } = renderDrawer({ kind: 'place', place: held })

			await save('Save changes')

			expect(onSubmit).toHaveBeenCalledOnce()

			expect(onOpenPlace).not.toHaveBeenCalled()
		})
	})

	it('holds the visit fields of a new place as edits, so a close asks before it drops them', async () => {
		const entry = { visitedAt: undefined, rating: 3, photos: [], review: 'Great pie' }

		renderDrawer({ kind: 'visit', place: place('p1'), visit: null, entry })

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
		})

		expect(await screen.findByText('Discard unsaved changes?')).toBeInTheDocument()
	})

	it('writes the visit fields of a new place into the visit', async () => {
		// The reader cleared the day and the trip.
		const entry = {
			visitedAt: undefined,
			tripId: undefined,
			rating: 3,
			photos: [],
			review: 'Great pie',
		}

		const { onSubmit } = renderDrawer({
			kind: 'visit',
			place: place('p1'),
			visit: null,
			entry,
			trip: trip('t1'),
		})

		await save('Add visit')

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				visits: expect.arrayContaining([
					expect.objectContaining({
						rating: 3,
						review: 'Great pie',
						visitedAt: expect.stringMatching(/^\d{4}-/),
						tripId: undefined,
					}),
				]),
			}),
		)
	})

	it('says that a match is on record, and moves the visit fields to a new visit', async () => {
		const held = place('p1', { name: 'Harbor Inn', latitude: 45.36, longitude: -122.84 })

		geocode.mockResolvedValue([HOUSE])

		const { onAddVisit } = renderDrawer({ kind: 'place', place: null }, [held])

		expect(screen.queryByText(/You have this place/)).toBeNull()

		const search = screen.getByLabelText('Search')

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: '16020' } })

		fireEvent.click(await screen.findByRole('option'))

		// The match has no name, so the message gives the name on record.
		const name = screen.getByLabelText('Name')

		expect(screen.getByText('You have this place as Harbor Inn.')).toBeInTheDocument()

		expect(name).toHaveAccessibleDescription(/You have this place/)

		fireEvent.change(name, { target: { value: 'Harbor Inn' } })

		expect(screen.getByText('You have this place.')).toBeInTheDocument()

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Add visit' }))
		})

		expect(onAddVisit).toHaveBeenCalledExactlyOnceWith(
			held,
			expect.objectContaining({ visitedAt: expect.any(Date), rating: 0, photos: [] }),
		)

		// The next new place starts empty.
		expect(search).toHaveValue('')

		expect(sessionStorage).toHaveLength(0)
	})
})
