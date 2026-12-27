// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NearbyDrawerProps } from '../../components/nearby-drawer'
import { NearbyDrawer } from '../../components/nearby-drawer'
import type { MapRecord } from '../../types'
import { PANEL_START } from '../../utilities/places-url'
import { bareTrip, place, placeOn, placeOnTrip, trip } from '../fixtures'
import { makeRecordTools } from '../record-tools'

const a = place('a')

const b = place('b')

const c = place('c')

/** The props of a drawer over the list of the picked `items`. */
function props(picked: readonly string[], items: readonly MapRecord[]): NearbyDrawerProps {
	return {
		picked,
		items,
		trail: ['United States of America', 'Oregon'],
		regionItems: items,
		step: PANEL_START,
		onStepChange: vi.fn(),
		getStepHref: () => '/',
		onOpenChange: vi.fn(),
		onNavigate: vi.fn(),
		getRegionHref: () => '/',
		tools: makeRecordTools(),
	}
}

/** The order that the sort picker shows. */
const sort = () => screen.getByRole('combobox', { name: 'Sort' }).textContent

/** Picks `label` in the sort picker. */
async function sortBy(label: string) {
	await act(async () => {
		fireEvent.click(screen.getByRole('combobox', { name: 'Sort' }))
	})

	await act(async () => {
		// The popover sits outside the modal panel, which hides it, and its name,
		// from the accessibility tree of jsdom.
		const option = screen
			.getAllByRole('option', { hidden: true })
			.find((row) => row.textContent === label)

		if (option !== undefined) fireEvent.click(option)
	})
}

describe('NearbyDrawer', () => {
	// A trip starts the load of the drag layer of its lists. A load that is still
	// open at the end of the file fails the run.
	afterEach(() => vi.dynamicImportSettled())

	it('shows one Close button, in the header', () => {
		render(h(NearbyDrawer, props(['a', 'b', 'c'], [a, b, c])))

		expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1)
	})

	it('names a country in full, and goes to it by its atlas name', () => {
		const drawer = props(['a', 'b', 'c'], [a, b, c])

		render(h(NearbyDrawer, drawer))

		fireEvent.click(screen.getByRole('link', { name: 'United States' }))

		expect(drawer.onNavigate).toHaveBeenCalledWith('United States of America')
	})

	it('names a group for the city that a place and the places of a trip share', () => {
		const portland = { city: 'Portland' }

		const cafe = place('cafe', portland)

		const weekend = bareTrip('weekend')

		const market = { ...placeOnTrip('market', 'weekend', [-122.67, 45.52]), ...portland }

		render(
			h(NearbyDrawer, {
				...props(['cafe', 'weekend'], [cafe, weekend]),
				regionItems: [a, cafe, weekend],
				tools: makeRecordTools({ placesByTrip: new Map([['weekend', [market]]]) }),
			}),
		)

		expect(screen.getByText('Portland')).toBeInTheDocument()
	})

	it('returns the pickers to their start on a new pick', async () => {
		const { rerender } = render(h(NearbyDrawer, props(['a', 'b', 'c'], [a, b, c])))

		await sortBy('Rating')

		expect(sort()).toContain('Rating')

		rerender(h(NearbyDrawer, props(['a', 'b'], [a, b])))

		expect(sort()).toContain('Alphabetical')
	})

	it('sorts a planned visit after the visits that the reader made', async () => {
		const plan = placeOn('plan', '2999-01-01')

		const past = placeOn('past', '2026-01-01')

		render(h(NearbyDrawer, props(['plan', 'past'], [plan, past])))

		await sortBy('Visited date')

		const rows = screen.getAllByRole('button', { name: /^(plan|past)/ })

		expect(rows.map((row) => row.textContent?.slice(0, 4))).toEqual(['past', 'plan'])
	})

	// The pick stays, and the record goes from what the pick resolves to.
	it('keeps the pickers when a place of the pick is deleted', async () => {
		const { rerender } = render(h(NearbyDrawer, props(['a', 'b', 'c'], [a, b, c])))

		await sortBy('Rating')

		rerender(h(NearbyDrawer, props(['a', 'b', 'c'], [a, b])))

		expect(sort()).toContain('Rating')
	})

	it('gives the open trip with the new order of its visits', () => {
		const stop = (id: string) =>
			place(id, {
				visits: [
					{ id: `${id}-visit`, visitedAt: '2026-09-26', rating: 0, photos: [], tripId: 'lisbon' },
				],
			})

		const lisbon = trip('lisbon')

		const drawer = {
			...props(['lisbon'], []),
			items: [lisbon],
			regionItems: [lisbon],
			tools: makeRecordTools({
				placesByTrip: new Map([['lisbon', [stop('lunch'), stop('museum')]]]),
			}),
		}

		render(h(NearbyDrawer, drawer))

		const museum = screen.getByRole('button', { name: 'museumFood' })

		fireEvent.keyDown(museum, { key: ' ' })

		fireEvent.keyDown(museum, { key: 'ArrowUp' })

		expect(drawer.tools.onOrderTrip).toHaveBeenCalledExactlyOnceWith(lisbon, [
			'museum-visit',
			'lunch-visit',
		])
	})
})
