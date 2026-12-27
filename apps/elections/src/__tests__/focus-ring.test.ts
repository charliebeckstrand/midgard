// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList } from 'ui/breadcrumb'
import { Link } from 'ui/link'
import { MenuItem, MenuLabel } from 'ui/menu'
import { describe, expect, it, vi } from 'vitest'
import { ElectionsFooter } from '../components/elections-footer'
import { MenuCrumb } from '../components/menu-crumb'
import { IncumbentMark } from '../components/race-summary/reporting-row'

/** The classes of an element that show only on a keyboard focus, in order. */
function ring(element: HTMLElement): string[] {
	return [...element.classList].filter((name) => name.includes('focus-visible:')).sort()
}

/** The ring that `ui` gives a link, which follows the Focus setting of the reader. */
function linkRing(): string[] {
	render(h(Link, { href: '/' }, 'Link'))

	return ring(screen.getByRole('link', { name: 'Link' }))
}

describe('the focus ring of a button that the app draws', () => {
	it('is the ring of ui on a crumb with a menu, whose chevron changes on hover', () => {
		render(
			h(
				Breadcrumb,
				null,
				h(
					BreadcrumbList,
					null,
					h(
						BreadcrumbItem,
						null,
						h(MenuCrumb, {
							label: 'Senate',
							current: true,
							children: h(MenuItem, null, h(MenuLabel, null, 'House')),
						}),
					),
				),
			),
		)

		const button = screen.getByRole('button', { name: 'Senate' })

		expect(ring(button)).toEqual(linkRing())

		// The chevron is gray at rest, also on glass, so a hover changes it.
		expect(button.querySelector('svg')).toHaveClass('text-zinc-500', 'group-hover:text-zinc-950')

		expect(button.querySelector('[class*="data-glass"]')).toBeNull()
	})

	it('is the ring of ui on the mark of an incumbent', () => {
		render(h(IncumbentMark))

		const button = screen.getByRole('button', { name: 'Incumbent' })

		expect(ring(button)).toEqual(linkRing())

		// The landmark is gray, also on glass, where a muted Text takes the full ink.
		expect(button.querySelector('svg')).toHaveClass('text-zinc-500')

		expect(button.querySelector('[class*="data-glass"]')).toBeNull()
	})

	it('is the ring of ui on the Refresh button of a new build', async () => {
		vi.useFakeTimers()

		const answers = ['build-a', 'build-b']

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(answers.shift() ?? 'build-b')),
		)

		render(h(ElectionsFooter, { country: 'us', counting: false, updated: null }))

		await act(() => vi.advanceTimersByTimeAsync(60_000))

		expect(ring(screen.getByRole('button', { name: 'Refresh' }))).toEqual(linkRing())

		vi.useRealTimers()
	})
})
