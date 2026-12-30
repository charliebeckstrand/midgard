// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { LocaleProvider } from 'ui/providers/locale'
import { expect, it, vi } from 'vitest'
import { catalogs } from '../locale/catalogs'

it('renders the locale provider with no server renderer in the DOM harness', () => {
	const errors = vi.spyOn(console, 'error')

	render(
		<LocaleProvider locale="en" catalogs={catalogs}>
			<p>The page</p>
		</LocaleProvider>,
	)

	expect(screen.getByText('The page')).toBeInTheDocument()

	expect(errors.mock.calls.flat().join(' ')).not.toContain('multiple renderers')
})
