// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { PageBody, PageColumn } from '../components/page-frame'

describe('PageColumn', () => {
	it('keeps one main landmark, and gives each view a body of its own in it', () => {
		const { container } = render(
			h(PageColumn, {
				header: 'Trail',
				children: [
					h(PageBody, { key: 'overview', children: 'Overview' }),
					h(PageBody, { key: 'senate', children: 'Senate' }),
				],
			}),
		)

		const main = screen.getByRole('main')

		expect(container.querySelectorAll('main')).toHaveLength(1)

		const views = Array.from(main.querySelectorAll('[data-slot="body"]'))

		expect(views.map((view) => [view.tagName, view.textContent])).toEqual([
			['DIV', 'Overview'],
			['DIV', 'Senate'],
		])
	})
})
