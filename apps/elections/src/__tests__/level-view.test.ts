// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

	it('connects the Filters button to its drawer', async () => {
		stubBox(400, 400)

		render(view('home'))

		const button = screen.getByRole('button', { name: 'Filters' })

		// The padding takes no room, so the button lines up with the list under it.
		expect(button).toHaveAttribute('data-variant', 'flush')

		expect(button).toHaveAttribute('aria-haspopup', 'dialog')

		expect(button).toHaveAttribute('aria-expanded', 'false')

		expect(button).not.toHaveAttribute('aria-controls')

		fireEvent.click(button)

		const panel = await screen.findByRole('dialog', { name: 'Filters' })

		expect(button).toHaveAttribute('aria-expanded', 'true')

		expect(button).toHaveAttribute('aria-controls', panel.id)

		fireEvent.keyDown(panel, { key: 'Escape' })

		await waitFor(() => expect(button).toHaveFocus())

		expect(button).toHaveAttribute('aria-expanded', 'false')

		expect(button).not.toHaveAttribute('aria-controls')
	})

	it('keeps the date picker open until both custom dates are set', async () => {
		stubBox(400, 400)
		render(view('home'))
		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
		const date = await screen.findByRole('combobox', { name: 'Date' })
		fireEvent.click(date)
		fireEvent.click(await screen.findByRole('button', { name: 'Custom range' }))
		fireEvent.change(screen.getByRole('textbox', { name: 'Start' }), {
			target: { value: '11/01/2026' },
		})
		expect(date).toHaveAttribute('aria-expanded', 'true')

		fireEvent.change(screen.getByRole('textbox', { name: 'End' }), {
			target: { value: '11/30/2026' },
		})
		await waitFor(() => expect(date).toHaveAttribute('aria-expanded', 'false'))
	})

	it('lets the reader change both dates of a saved range in one opening', async () => {
		stubBox(400, 400)
		window.history.replaceState(null, '', '/?date=2026-10-02&through=2026-10-12')
		render(view('home'))
		fireEvent.click(screen.getByRole('button', { name: 'Filters (1)' }))
		const date = await screen.findByRole('combobox', { name: 'Date' })
		fireEvent.click(date)
		fireEvent.click(await screen.findByRole('button', { name: 'Custom range' }))
		fireEvent.change(screen.getByRole('textbox', { name: 'End' }), {
			target: { value: '11/08/2026' },
		})
		expect(date).toHaveAttribute('aria-expanded', 'true')

		fireEvent.change(screen.getByRole('textbox', { name: 'Start' }), {
			target: { value: '11/04/2026' },
		})
		await waitFor(() => expect(date).toHaveAttribute('aria-expanded', 'false'))
		fireEvent.click(await screen.findByRole('button', { name: 'Show 1 election' }))
		await waitFor(() => expect(window.location.search).toBe('?date=2026-11-04&through=2026-11-08'))
	})

	it('applies a whole month as one Date filter and clears it in the drawer', async () => {
		stubBox(400, 400)
		vi.useFakeTimers({ toFake: ['Date'] })
		try {
			vi.setSystemTime(new Date(2026, 10, 1))
			render(view('home'))
			expect(screen.queryByRole('button', { name: 'Filter by date' })).toBeNull()
			fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
			const date = await screen.findByRole('combobox', { name: 'Date' })
			expect(screen.queryByText('Year')).toBeNull()

			expect(screen.queryByText('Clear filters')).toBeNull()
			fireEvent.click(date)
			fireEvent.click(await screen.findByRole('button', { name: 'This month' }))
			await waitFor(() => expect(date).toHaveAttribute('aria-expanded', 'false'))
			expect(window.location.search).toBe('')
			fireEvent.click(await screen.findByRole('button', { name: 'Show 2 elections' }))
			await waitFor(() =>
				expect(window.location.search).toBe('?date=2026-11-01&through=2026-11-30'),
			)
			await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
			expect(screen.getAllByRole('link')).toHaveLength(2)
			fireEvent.click(screen.getByRole('button', { name: 'Filters (1)' }))
			fireEvent.click(await screen.findByRole('combobox', { name: 'Date' }))
			expect(await screen.findByRole('button', { name: 'This month' })).toHaveAttribute(
				'aria-pressed',
				'true',
			)

			expect(screen.queryByText('Clear')).toBeNull()
			// This week and This month both start on November 1.
			fireEvent.click(screen.getByRole('button', { name: 'This week' }))
			fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }))
			expect(screen.queryByText('Clear filters')).toBeNull()
			fireEvent.click(screen.getByRole('button', { name: 'Show 3 elections' }))
			await waitFor(() => expect(window.location.search).toBe(''))
		} finally {
			vi.useRealTimers()
		}
	})

	it('includes both ends of a shared range and accepts a legacy single day', () => {
		window.history.replaceState(null, '', '/?date=2026-10-04&through=2026-11-03')
		const { rerender } = render(view('home'))
		expect(screen.getAllByRole('link')).toHaveLength(2)
		window.history.replaceState(null, '', '/?year=2026&date=2026-11-07')
		rerender(view('home'))
		expect(screen.getAllByRole('link')).toHaveLength(1)

		expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument()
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

		const clear = screen.getByRole('button', { name: 'Clear all filters' })

		clear.focus()
		fireEvent.click(clear)

		expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus()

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

		fireEvent.click(screen.getByRole('button', { name: 'Filters (1)' }))

		fireEvent.click(await screen.findByRole('combobox', { name: 'Country' }))

		fireEvent.click(await screen.findByRole('option', { name: 'Brazil' }))

		expect(screen.getByRole('button', { name: 'Show 0 elections' })).toBeDisabled()

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('0 matching elections'),
		)

		expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')

		fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('3 matching elections'),
		)
	})

	it('holds the filters in a centered panel, and in a sheet on a narrow screen', async () => {
		stubBox(400, 400)

		const { unmount } = render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		expect(
			(await screen.findByRole('dialog', { name: 'Filters' })).querySelector(
				'[data-slot="dialog"]',
			),
		).not.toBeNull()

		unmount()

		const matchMedia = window.matchMedia

		const spy = vi
			.spyOn(window, 'matchMedia')
			.mockImplementation((query) =>
				Object.assign(matchMedia(query), { matches: query === '(width < 40rem)' }),
			)

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		expect(
			(await screen.findByRole('dialog', { name: 'Filters' })).querySelector(
				'[data-slot="drawer"]',
			),
		).not.toBeNull()

		spy.mockRestore()
	})

	it('keeps an open panel and its draft when the screen becomes narrow', async () => {
		stubBox(400, 400)

		const matchMedia = window.matchMedia

		const listeners = new Set<() => void>()

		let narrow = false

		const spy = vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
			query === '(width < 40rem)'
				? Object.assign(matchMedia(query), {
						get matches() {
							return narrow
						},
						addEventListener: (_: string, listener: () => void) => listeners.add(listener),
						removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
					})
				: matchMedia(query),
		)

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		const panel = await screen.findByRole('dialog', { name: 'Filters' })

		expect(listeners.size).toBeGreaterThan(0)

		act(() => {
			narrow = true

			for (const listener of listeners) listener()
		})

		expect(screen.getByRole('dialog', { name: 'Filters' })).toBe(panel)

		spy.mockRestore()
	})

	it('applies the filters only on confirmation', async () => {
		stubBox(400, 400)

		render(view('home'))

		fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

		fireEvent.click(await screen.findByRole('combobox', { name: /Country/ }))

		fireEvent.click(await screen.findByRole('option', { name: 'Brazil' }))

		expect(window.location.search).toBe('')

		await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 matching election'))

		fireEvent.click(screen.getByRole('button', { name: 'Show 1 election' }))

		await waitFor(() => expect(window.location.search).toBe('?country=br'))

		await waitFor(() => expect(screen.getByRole('button', { name: 'Filters (1)' })).toHaveFocus())
	})
})
