// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { ElectionsFooter } from '../components/elections-footer'
import { ReportingRow } from '../components/race-summary'

/** The class of the status dot in a render. */
function dotClass(container: HTMLElement): string | null {
	return container.querySelector('[data-slot="status-dot"]')?.getAttribute('class') ?? null
}

describe('ElectionsFooter', () => {
	it('shows the dot of a race that is not called while votes are counted, because green is for a call', () => {
		const footer = render(
			h(ElectionsFooter, { country: 'us', counting: true, updated: '2026-11-05T02:00:00.000Z' }),
		)

		const row = render(h(ReportingRow, { reporting: 50, called: false }))

		expect(dotClass(footer.container)).not.toBeNull()

		expect(dotClass(footer.container)).toBe(dotClass(row.container))
	})

	it('opens each source in a new tab', () => {
		render(
			h(ElectionsFooter, { country: 'us', counting: false, updated: '2026-11-05T02:00:00.000Z' }),
		)

		for (const name of ['civicAPI', 'US Census Bureau']) {
			const link = screen.getByRole('link', { name })

			expect(link.getAttribute('target')).toBe('_blank')

			expect(link.getAttribute('rel')).toBe('noopener noreferrer')
		}
	})

	it('credits the maps to the source of the country', () => {
		render(
			h(ElectionsFooter, { country: 'br', counting: false, updated: '2026-10-05T19:17:36.175Z' }),
		)

		expect(screen.getByRole('contentinfo')).toHaveTextContent('Maps from the IBGE.')

		expect(screen.queryByRole('link', { name: 'US Census Bureau' })).toBeNull()
	})

	it('credits a declared result to its own source, not to civicAPI', () => {
		render(
			h(ElectionsFooter, { country: 'nz', counting: false, updated: '2026-12-08T00:00:00.000Z' }),
		)

		expect(screen.getByRole('link', { name: 'Electoral Commission' })).toBeTruthy()

		expect(screen.queryByRole('link', { name: 'civicAPI' })).toBeNull()

		expect(screen.getByRole('contentinfo')).toHaveTextContent(
			'Results from the Electoral Commission.Maps from Stats NZ.',
		)
	})
})
