// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlaceFormDrawer } from '../../components/place-form-drawer'
import { ADDRESS_NOT_FOUND } from '../../components/place-form-drawer/location-form'
import type { PlaceFormTarget } from '../../components/place-form-drawer/place-form'
import { place, visitWith } from '../fixtures'

const { geocode } = vi.hoisted(() => ({ geocode: vi.fn<AddressProvider>() }))

vi.mock('../../components/place-form-drawer/place-geocoder', async (original) => ({
	...(await original<object>()),
	placeSearch: geocode,
}))

const HOUSE: AddressSuggestion = {
	id: 'W1:house',
	label: '16020 SW Tualatin-Sherwood Rd',
	address: { street: '16020 SW Tualatin-Sherwood Rd', city: 'Sherwood' },
	latitude: 45.36,
	longitude: -122.84,
}

/** Renders the drawer that is open on `target`. */
function renderDrawer(target: PlaceFormTarget) {
	const onSubmit = vi.fn(async () => undefined)

	render(
		<PlaceFormDrawer
			target={target}
			userId="ada"
			onOpenChange={vi.fn()}
			onSubmit={onSubmit}
			trips={[]}
		/>,
		{ wrapper: UIProvider },
	)

	return { onSubmit }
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
})
