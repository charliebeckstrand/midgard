// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ElectionViews } from '../components/election-views'
import type { OfficeItem } from '../utilities/trail'

// The router stays at the overview, as a router transition that waits for a
// request in flight does.
const router = vi.hoisted(() => ({ path: '/e' }))

vi.mock('next/navigation', () => ({ usePathname: () => router.path }))

afterEach(() => {
	cleanup()

	router.path = '/e'

	window.history.replaceState(null, '', '/e')
})

const items: OfficeItem[] = [
	{ value: 'overview', label: 'Overview', href: '/e', disabled: false },
	{ value: 'senate', label: 'Senate', href: '/e/senate', disabled: false },
]

/** The switch over a view of each item, as the layout of an election renders them. */
function Views() {
	return h(ElectionViews, {
		base: '/e',
		items,
		views: Object.fromEntries(
			items.map((item) => [
				item.value,
				{
					title: item.label,
					heading: `${item.label} heading`,
					view: h('div', { 'data-view': item.value }),
					control: item.value === 'senate' ? h('button', { type: 'button' }, 'Control') : undefined,
				},
			]),
		),
	})
}

/** The tab of `name`. It throws when the page has two. */
function tab(name: string): HTMLElement {
	return screen.getByRole('tab', { name })
}

/** Whether the view of `view` shows. */
function shows(view: string): boolean {
	return document.querySelector<HTMLElement>(`[data-view="${view}"]`)?.style.display !== 'none'
}

describe('OfficeSwitch', () => {
	it('shows the view of a pick at once while the router is behind, and writes its address', async () => {
		window.history.replaceState(null, '', '/e')

		render(h(Views))

		expect(shows('overview')).toBe(true)

		await act(async () => {
			fireEvent.click(tab('Senate'))
		})

		expect(shows('senate')).toBe(true)

		expect(shows('overview')).toBe(false)

		expect(window.location.pathname).toBe('/e/senate')

		expect(document.title).toBe('Senate | Elections')

		// Back shows the overview at once too.
		await act(async () => {
			window.history.back()

			await new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }))
		})

		expect(shows('overview')).toBe(true)
	})

	it('keeps one switch in place across a pick, so its mark can travel, and changes the heading', async () => {
		window.history.replaceState(null, '', '/e')

		render(h(Views))

		const list = screen.getByRole('tablist')

		await act(async () => {
			fireEvent.click(tab('Senate'))
		})

		expect(screen.getByRole('tablist')).toBe(list)

		expect(screen.getByRole('tab', { selected: true })).toBe(tab('Senate'))

		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Senate heading')
	})

	it('shows the control of the current view in the row of the switch', async () => {
		window.history.replaceState(null, '', '/e')

		render(h(Views))

		expect(screen.queryByRole('button', { name: 'Control' })).toBeNull()

		await act(async () => {
			fireEvent.click(tab('Senate'))
		})

		const row = screen.getByRole('button', { name: 'Control' }).parentElement

		expect(row).toContainElement(screen.getByRole('tablist'))
	})

	it('keeps the focus on the item of a pick', async () => {
		window.history.replaceState(null, '', '/e')

		render(h(Views))

		const senate = tab('Senate')

		await act(async () => {
			senate.focus()

			fireEvent.click(senate)
		})

		expect(document.activeElement).toBe(senate)

		expect(screen.getByRole('tab', { selected: true })).toBe(senate)
	})

	it('takes no space and shows no title on a path that names no view, such as a page of a state', () => {
		router.path = '/e/georgia'

		window.history.replaceState(null, '', '/e/georgia')

		const { container } = render(h(Views))

		expect(screen.queryByRole('tablist')).toBeNull()

		expect(container.querySelector('h1')).toBeNull()

		expect(container.firstElementChild?.hasAttribute('hidden')).toBe(true)
	})

	it('moves only the focus on an arrow key, so it writes no address', async () => {
		window.history.replaceState(null, '', '/e')

		const before = window.history.length

		render(h(Views))

		const overview = tab('Overview')

		await act(async () => {
			overview.focus()

			fireEvent.keyDown(overview, { key: 'ArrowRight' })
		})

		expect(document.activeElement).toBe(tab('Senate'))

		expect(shows('overview')).toBe(true)

		expect(window.location.pathname).toBe('/e')

		expect(window.history.length).toBe(before)
	})
})
