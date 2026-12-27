// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { PhotoUploads } from 'shared/photos'
import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlaceFormDrawer } from '../../components/place-form-drawer'
import {
	ADDRESS_NOT_FOUND,
	SEARCH_UNAVAILABLE,
} from '../../components/place-form-drawer/location-form'
import type { PlaceFormTarget } from '../../components/place-form-drawer/place-form'
import type { Place, PlaceDraft, Trip } from '../../types'
import { WORLD_COUNTRIES } from '../../utilities/places-country-atlas'
import { WORLD } from '../../utilities/places-view'
import { place, trip, visitWith } from '../fixtures'

const { geocode } = vi.hoisted(() => ({ geocode: vi.fn<AddressProvider>() }))

/** The uploads of a save. With no other answer, each photo keeps its key. */
const upload = vi.hoisted(() =>
	vi.fn<PhotoUploads['upload']>(async (photos) => photos.map((photo) => photo.key)),
)

vi.mock('shared/photos', async (original) => ({
	...(await original<typeof import('shared/photos')>()),
	usePhotoUploads: (): PhotoUploads => ({ progress: new Map(), upload }),
}))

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
function renderDrawer(target: PlaceFormTarget, places: Place[] = [], trips: Trip[] = []) {
	const onSubmit = vi.fn(async (_draft: PlaceDraft) => STORED)

	const onOpenPlace = vi.fn()

	const onAddVisit = vi.fn()

	const drawer = (held: Place[]) => (
		<PlaceFormDrawer
			target={target}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			onOpenPlace={onOpenPlace}
			onAddVisit={onAddVisit}
			places={held}
			trips={trips}
			view={WORLD}
			countries={WORLD_COUNTRIES}
		/>
	)

	const { rerender, unmount } = render(drawer(places), { wrapper: UIProvider })

	return {
		onSubmit,
		onOpenPlace,
		onAddVisit,
		unmount,
		/** Gives the drawer a new list of the places on record. */
		setPlaces: (held: Place[]) => rerender(drawer(held)),
	}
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

/** Searches in the form of a new place, and picks the one match. */
async function pickHouse() {
	const search = screen.getByLabelText('Search')

	fireEvent.focus(search)

	fireEvent.change(search, { target: { value: '16020' } })

	fireEvent.click(await screen.findByRole('option'))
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

	it('says on the save that the search is not available, and not the error of the geocoder', async () => {
		vi.stubGlobal('reportError', vi.fn())

		geocode.mockRejectedValue(new Error('Photon request failed: 429'))

		const { onSubmit } = renderDrawer({ kind: 'place', place: place('p1') })

		await leaveWith('1 Down St')

		await save('Save changes')

		expect(screen.getByText(SEARCH_UNAVAILABLE)).toBeInTheDocument()

		expect(screen.queryByText(/Photon/)).toBeNull()

		expect(onSubmit).not.toHaveBeenCalled()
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

		await pickHouse()

		// The match has no name, so the message gives the name on record.
		const name = screen.getByLabelText('Name')

		expect(screen.getByText('You have this place as Harbor Inn.')).toBeInTheDocument()

		expect(name).toHaveAccessibleDescription(/You have this place/)

		fireEvent.change(name, { target: { value: 'Harbor Inn' } })

		expect(screen.getByText('You have this place.')).toBeInTheDocument()

		const addVisit = screen.getByRole('button', { name: 'Add visit' })

		// The button sits in the line of the message as a word.
		expect(addVisit).toHaveAttribute('data-variant', 'flush')

		await act(async () => {
			fireEvent.click(addVisit)
		})

		expect(onAddVisit).toHaveBeenCalledExactlyOnceWith(
			held,
			expect.objectContaining({ visitedAt: expect.any(Date), rating: 0, photos: [] }),
		)

		// The next new place starts empty.
		expect(search).toHaveValue('')

		expect(sessionStorage).toHaveLength(0)
	})

	// The save of a place outside the states waits for the fine atlas, with the new
	// place on record and the form still open.
	it('does not say that the place it just stored is on record', async () => {
		geocode.mockResolvedValue([HOUSE])

		const { setPlaces } = renderDrawer({ kind: 'place', place: null })

		await pickHouse()

		setPlaces([place('stored', { latitude: HOUSE.latitude, longitude: HOUSE.longitude })])

		// The live region of the page can hold the message of an earlier case.
		expect(within(screen.getByRole('dialog')).queryByText(/You have this place/)).toBeNull()
	})

	it('clears the address of a match for coordinates, also after a refresh', async () => {
		geocode.mockResolvedValue([HOUSE])

		const { unmount } = renderDrawer({ kind: 'place', place: null })

		await pickHouse()

		// The unmount writes the draft, and the next form reads it.
		unmount()

		renderDrawer({ kind: 'place', place: null })

		expect(screen.getByLabelText('Address')).toHaveValue('16020 SW Tualatin-Sherwood Rd, Sherwood')

		const search = screen.getByLabelText('Search')

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: '10.5, 20.5' } })

		expect(screen.getByLabelText('Address')).toHaveValue('')
	})

	it('writes the visits that the place has at the save, and not at the open', async () => {
		const held = place('p1', { visits: [visitWith('v2', []), visitWith('v1', [])] })

		const { onSubmit, setPlaces } = renderDrawer({ kind: 'visit', place: held, visit: null }, [
			held,
		])

		// The delete of a visit ends while the form is open.
		setPlaces([{ ...held, visits: [visitWith('v2', [])] }])

		await save('Add visit')

		expect(onSubmit.mock.calls[0]?.[0].visits.map((visit) => visit.id)).toEqual(['v2', undefined])
	})

	it('writes the visits that the place has after the photos upload', async () => {
		const held = place('p1', { visits: [visitWith('v2', []), visitWith('v1', [])] })

		let finish: (keys: string[]) => void = () => {}

		upload.mockReturnValueOnce(new Promise<string[]>((resolve) => (finish = resolve)))

		const { onSubmit, setPlaces } = renderDrawer({ kind: 'visit', place: held, visit: null }, [
			held,
		])

		await act(async () => {
			fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
				target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
			})
		})

		await save('Add visit')

		// The delete of a visit ends while the photo uploads.
		setPlaces([{ ...held, visits: [visitWith('v2', [])] }])

		await act(async () => finish(['photo-key']))

		expect(onSubmit.mock.calls[0]?.[0].visits.map((visit) => visit.id)).toEqual(['v2', undefined])
	})

	it('saves the location of the form where another tab moved the place', async () => {
		const held = place('p1', { city: 'Paris', country: 'France' })

		const { onSubmit, setPlaces } = renderDrawer({ kind: 'place', place: held }, [held])

		setPlaces([{ ...held, city: 'Lyon', visits: [visitWith('v9', [])] }])

		await save('Save changes')

		expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ city: 'Paris', visits: [{ id: 'v9' }] })
	})

	it('leaves out the trip of a draft that the reader deleted', async () => {
		const target: PlaceFormTarget = { kind: 'visit', place: place('p1'), visit: null }

		const { unmount } = renderDrawer(target, [], [trip('t1')])

		fireEvent.click(screen.getByLabelText('Trip'))

		fireEvent.click(await screen.findByRole('option'))

		unmount()

		const { onSubmit } = renderDrawer(target)

		await save('Add visit')

		expect(onSubmit.mock.calls[0]?.[0].visits.at(-1)?.tripId).toBeUndefined()
	})
})
