// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TripsIndex } from '../../components/trips-index'
import { place, trip } from '../fixtures'

const lisbon = trip('lisbon', { name: 'Lisbon' })

describe('TripsIndex', () => {
	// A tap is a click and not a hover, so the places of a trip must open on a
	// click to reach a phone.
	it('names the places of a trip on a click of its button', async () => {
		render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: [lisbon],
				regionByTrip: new Map([['lisbon', 'Portugal']]),
				placesByTrip: new Map([['lisbon', [place('a', { name: 'Time Out Market' })]]]),
				onOpen: vi.fn(),
				actions: { onAddPlace: vi.fn(), onEditTrip: vi.fn(), onDeleteTrip: vi.fn() },
			}),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Places of Lisbon' }))
		})

		// The body of a tooltip loads on its first click, and then opens.
		expect(await screen.findByText('Time Out Market')).toBeInTheDocument()
	})
})
