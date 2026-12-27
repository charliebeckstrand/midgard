// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { IndexDrawerProps } from '../../components/index-drawer'
import { IndexDrawer } from '../../components/index-drawer'
import { place, trip } from '../fixtures'
import { makeRecordTools } from '../record-tools'

const cream = place('cream', { name: 'Cream Northwest', address: '1 Main St, Bend, Oregon' })

/** A list with state of its own, in place of the grid. */
function Search() {
	const [query, setQuery] = useState('')

	return h('input', {
		'aria-label': 'Search',
		value: query,
		onChange: (event: { target: { value: string } }) => setQuery(event.target.value),
	})
}

/** An open drawer on `opened`, over {@link Search}. */
function drawer(opened: IndexDrawerProps['opened'], fields: Partial<IndexDrawerProps> = {}) {
	return h(IndexDrawer, {
		open: true,
		onOpenChange: vi.fn(),
		title: 'My places',
		opened,
		onBack: vi.fn(),
		tools: makeRecordTools(),
		children: h(Search),
		...fields,
	})
}

describe('IndexDrawer', () => {
	it('names the list, with one Close button and no menu', () => {
		render(drawer(null))

		expect(screen.getByRole('dialog', { name: 'My places' })).toBeInTheDocument()

		expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1)

		expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull()
	})

	it('caps the list, and lets a record take the whole screen', () => {
		const { rerender } = render(drawer(null))

		const panel = document.querySelector('[data-slot="drawer"]')

		expect(panel).toHaveClass('max-h-[85%]')

		rerender(drawer(cream))

		expect(panel).toHaveClass('max-h-full')
	})

	it('shows an open place under the crumb of the list', () => {
		const onBack = vi.fn()

		render(drawer(cream, { onBack }))

		expect(screen.getByRole('dialog', { name: 'My places › Cream Northwest' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Actions for Cream Northwest' })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('link', { name: 'My places' }))

		expect(onBack).toHaveBeenCalledOnce()
	})

	it('shows an open trip under the crumb of the list', () => {
		render(drawer(trip('lisbon', { name: 'Lisbon' })))

		expect(screen.getByRole('dialog', { name: 'My places › Lisbon' })).toBeInTheDocument()
	})

	it('keeps the state of the list under an open record', () => {
		const { rerender } = render(drawer(null))

		fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), {
			target: { value: 'cream' },
		})

		rerender(drawer(cream))

		expect(screen.queryByRole('textbox', { name: 'Search' })).toBeNull()

		rerender(drawer(null))

		expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('cream')
	})

	// A record moves the map, and the props of the list follow the map.
	it('keeps the list as it was under an open record, and shows the live list after it', () => {
		const { rerender } = render(drawer(null, { children: 'World' }))

		rerender(drawer(cream, { children: 'Oregon' }))

		expect(screen.getByText('World')).toBeInTheDocument()

		rerender(drawer(null, { children: 'Japan' }))

		expect(screen.getByText('Japan')).toBeInTheDocument()
	})

	// The list only hides, so the browser would drop the focus to the page.
	it('gives the drawer the focus of the list as a record opens', () => {
		const { rerender } = render(drawer(null))

		const search = screen.getByRole('textbox', { name: 'Search' })

		search.focus()

		rerender(drawer(cream))

		expect(screen.getByRole('dialog', { name: 'My places › Cream Northwest' })).toContainElement(
			document.activeElement as HTMLElement,
		)

		expect(search).not.toHaveFocus()
	})

	// The app clears the record in the same step that closes the drawer.
	it('keeps the open record through the exit of the drawer', () => {
		const { rerender } = render(drawer(cream))

		rerender(drawer(null, { open: false }))

		expect(screen.queryByRole('textbox', { name: 'Search' })).toBeNull()
	})
})
