// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlaceDetails } from '../../components/place-summary'
import { place, trip } from '../fixtures'

const lisbon = trip('t1', { name: 'Lisbon' })

/** The details of a place whose one visit was on the trip, and the open of the trip link. */
function renderDetails() {
	const open = vi.fn()

	render(
		h(PlaceDetails, {
			place: place('a', {
				url: 'https:/www.pasteisdebelem.pt/en/',
				visits: [{ id: 'v1', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 't1' }],
			}),
			actions: { onEditVisit: vi.fn(), onDeleteVisit: vi.fn() },
			tripLink: { trips: new Map([['t1', lisbon]]), href: () => '/?trip=t1', open },
		}),
	)

	return { open, link: screen.getByRole('link', { name: 'Lisbon' }) }
}

describe('PlaceDetails', () => {
	it('links to the directions and to the website, and names the website by its host', () => {
		renderDetails()

		const directions = screen.getByRole('link', { name: 'Get directions' })

		expect(directions).toHaveAttribute(
			'href',
			'https://www.google.com/maps/dir/?api=1&destination=44.63,-124.05',
		)

		expect(screen.getByRole('link', { name: 'pasteisdebelem.pt' })).toHaveAttribute(
			'href',
			'https://www.pasteisdebelem.pt/en/',
		)
	})

	// jsdom has no layout, so the variant stands for the position of the icons.
	it('lines up the controls at the end of a row with the X of the drawer', () => {
		renderDetails()

		for (const name of ['Copy address', /^Actions for the visit/]) {
			expect(screen.getByRole('button', { name })).toHaveAttribute('data-variant', 'flush')
		}

		expect(screen.getByRole('link', { name: 'Get directions' })).toHaveAttribute(
			'data-variant',
			'flush',
		)
	})

	it('opens the trip of a visit in place on a click', () => {
		const { open, link } = renderDetails()

		expect(fireEvent.click(link)).toBe(false)

		expect(open).toHaveBeenCalledWith(lisbon)
	})

	it.for(['metaKey', 'ctrlKey', 'shiftKey'] as const)(
		'leaves a click with %s on the trip link to the browser',
		(modifier) => {
			const { open, link } = renderDetails()

			expect(fireEvent.click(link, { [modifier]: true })).toBe(true)

			expect(open).not.toHaveBeenCalled()
		},
	)
})
