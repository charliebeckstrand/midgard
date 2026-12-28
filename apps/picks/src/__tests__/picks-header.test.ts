import type { User } from 'auth'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { PicksHeader, WeekHeaderSkeleton } from '../components/picks-header'

// The menu of the user reads the router.
vi.mock('../components/user-menu', () => ({ UserMenu: () => null }))

const user = { id: 'u1', email: 'ann@example.com' } as User

it('holds the place of the week, the settings, and the menu of the user while the week loads', () => {
	const html = renderToStaticMarkup(createElement(WeekHeaderSkeleton))

	expect(html.match(/data-slot="placeholder"/g)).toHaveLength(3)

	expect(html).not.toContain('<button')
})

it('puts the icon of the settings at the edge of the content', () => {
	const html = renderToStaticMarkup(
		createElement(UIProvider, null, createElement(PicksHeader, { user })),
	)

	expect(html.match(/<button[^>]*aria-label="Settings"[^>]*>/)?.[0]).toContain(
		'data-variant="flush"',
	)
})

it.each([
	{ week: undefined, crumbs: ['Schedule'] },
	{ week: 'Week 3', crumbs: ['Schedule', 'Week 3'] },
])('gives each crumb of $crumbs one weight', ({ week, crumbs }) => {
	const html = renderToStaticMarkup(
		createElement(UIProvider, null, createElement(PicksHeader, { user, week })),
	)

	for (const crumb of crumbs) {
		expect(html).toMatch(
			new RegExp(`<[^>]*class="[^"]*font-semibold[^"]*"[^>]*>(<span[^>]*>)?${crumb}<`),
		)
	}
})
