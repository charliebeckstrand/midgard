import { screen } from '@testing-library/react'
import { useLocale } from 'ui/providers/locale'
import { describe, expect, it } from 'vitest'
import { setupUser } from '../../__tests__/helpers/setup-user.ts'
import { renderShell } from './helpers/render-shell.tsx'

// A press on Settings loads the settings dialog of ui
// (`appearance-settings.tsx`). This import loads it at collection, so a case
// times only its own work (CONVENTIONS.md §10.14).
import '../../providers/appearance/appearance-settings-dialog.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// The build renders each page in Node, and the browser hydrates it. A page with
// no locale reads the runtime default of each side, and the two can differ. So
// the shell gives each page a fixed locale until hydration, and then the locale
// that the reader chose in the settings.

/** Writes the locale tag that the page reads from the shell, or `none`. */
function LocaleProbe() {
	return <output data-testid="locale">{useLocale().locale ?? 'none'}</output>
}

/** Renders the shell at a routed page that writes its locale. */
function renderProbe() {
	renderShell('/probe', { children: [{ path: 'probe', Component: LocaleProbe }] })
}

describe('docs app shell', () => {
	it('gives each page the en locale', () => {
		renderProbe()

		expect(screen.getByTestId('locale').textContent).toBe('en')
	})

	it('has no language picker in the settings', async () => {
		renderProbe()

		// The navbar and the header both hold the actions. The first button opens the dialog.
		await setupUser().click(screen.getAllByRole('button', { name: 'Settings' })[0] as HTMLElement)

		await screen.findByRole('dialog', { name: 'Settings' })

		expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull()
	})

	it('has the navigation of the index rail in the Sidebar tab of the settings', async () => {
		renderProbe()

		const user = setupUser()

		await user.click(screen.getAllByRole('button', { name: 'Settings' })[0] as HTMLElement)

		await user.click(await screen.findByRole('tab', { name: 'Sidebar' }))

		expect(screen.getByRole('combobox', { name: 'Navigation' })).toHaveTextContent('Rail')
	})
})
