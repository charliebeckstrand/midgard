// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LevelView } from '../components/level-view'
import { findElections } from '../elections/registry'
import type { ListedElection } from '../utilities/levels'
import { electionDays } from '../utilities/levels'
import { stubBox } from './fixtures/measured-box'

const push = vi.fn()

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push }),
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const elections = findElections('2026').map(
	(election): ListedElection => ({ ...election, status: 'past' }),
)

const view = (scope: 'home' | 'year' | 'country', entries = elections) =>
	h(LevelView, { scope, elections: entries, flags: {}, days: electionDays(entries) })

beforeEach(() => window.history.replaceState(null, '', '/'))

describe('election lists', () => {
	it('shows the newest year first and keeps elections with no results', () => {
		const [first] = elections

		if (!first) throw new Error('Missing election')

		render(
			view('home', [
				{ ...first, year: 2020, date: '2020-11-03', status: 'unavailable' },
				...elections,
			]),
		)

		expect(screen.getAllByRole('heading').map((node) => node.textContent)).toEqual(['2026', '2020'])

		expect(screen.getByText('Results unavailable')).toBeInTheDocument()

		expect(screen.getAllByRole('link')).toHaveLength(4)
	})

	it('shows a plain list for a country and for three elections in a year', () => {
		const { rerender } = render(view('year'))

		expect(screen.getAllByRole('link')).toHaveLength(3)

		expect(screen.queryByRole('combobox')).toBeNull()

		rerender(view('country', elections.slice(0, 1)))

		expect(screen.getAllByRole('link')).toHaveLength(1)

		expect(screen.queryByRole('button')).toBeNull()

		expect(screen.queryByRole('heading')).toBeNull()

		expect(screen.queryByRole('tab')).toBeNull()
	})

	it('searches a longer year by country and opens the selected election', async () => {
		stubBox(400, 400)

		const [first] = elections

		if (!first) throw new Error('Missing election')

		render(view('year', [...elections, { ...first, slug: 'local', name: 'Local' }]))

		expect(screen.getAllByRole('link')).toHaveLength(4)

		fireEvent.change(screen.getByRole('combobox', { name: 'Search elections' }), {
			target: { value: 'brazil' },
		})

		fireEvent.click(await screen.findByRole('option', { name: /Brazil/ }))

		expect(push).toHaveBeenCalledWith('/2026/br/general')
	})

	it('filters only when a date is selected and clears it', async () => {
		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filter by date' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Previous month' }))

		expect(window.location.search).toBe('')

		fireEvent.click(await screen.findByRole('option', { name: /October 4,/ }))

		expect(window.location.search).toBe('?date=2026-10-04')

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(screen.getAllByRole('link')).toHaveLength(1)

		fireEvent.click(screen.getByRole('button', { name: 'Clear date' }))

		expect(screen.getAllByRole('link')).toHaveLength(3)
	})

	it('renders the filters of a shared link on the server', () => {
		window.history.replaceState(null, '', '/?country=br&year=2026&status=past')
		const html = renderToString(view('home'))

		expect(html).toContain('Brazil')

		expect(html).not.toContain('New Zealand')
	})

	it('combines year and status and can clear a filter with no results', () => {
		const [first] = elections

		if (!first) throw new Error('Missing election')

		window.history.replaceState(null, '', '/?year=2026&status=live')

		render(
			view('home', [...elections, { ...first, status: 'live', year: 2024, date: '2024-11-05' }]),
		)

		expect(screen.queryByRole('link')).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }))

		expect(screen.getAllByRole('link')).toHaveLength(4)

		expect(screen.getByText('Counting')).toBeInTheDocument()

		expect(window.location.search).toBe('')
	})

	it('clears only the draft until confirmation and removes the old calendar view', async () => {
		const address = '?view=calendar&country=br&year=2026'

		window.history.replaceState(null, '', `/${address}`)

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters (2)' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }))

		expect(window.location.search).toBe(address)

		fireEvent.click(screen.getByRole('button', { name: 'Show 3 elections' }))

		await waitFor(() => expect(window.location.search).toBe(''))
	})

	it('disables confirmation when the country has no election on the selected date', async () => {
		stubBox(400, 400)

		window.history.replaceState(null, '', '/?date=2026-11-07')

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		fireEvent.click(await screen.findByRole('combobox', { name: 'Country' }))

		fireEvent.click(await screen.findByRole('option', { name: 'Brazil' }))

		expect(screen.getByRole('button', { name: 'Show 0 elections' })).toBeDisabled()
	})

	it('applies the drawer only on confirmation', async () => {
		stubBox(400, 400)

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		fireEvent.click(await screen.findByRole('combobox', { name: /Country/ }))

		fireEvent.click(await screen.findByRole('option', { name: 'Brazil' }))

		expect(window.location.search).toBe('')

		fireEvent.click(screen.getByRole('button', { name: 'Show 1 election' }))

		await waitFor(() => expect(window.location.search).toBe('?country=br'))
	})
})
