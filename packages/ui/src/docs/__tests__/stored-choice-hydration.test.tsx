import { AppearanceProvider } from 'ui/providers/appearance'
import { describe, expect, it, onTestFinished } from 'vitest'
import { attach } from '../../__tests__/helpers/attach.ts'
import { hydrate, serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { writeCookie } from '../../core/cookie.ts'
import { useRailMode } from '../app/index-rail/use-rail-mode.ts'
import { SidebarToggle } from '../app/sidebar-toggle.tsx'
import CurrentAppearance from '../pages/providers/appearance/current-appearance.tsx'
import { restoreRootAfterCase } from './helpers/restore-root.ts'

// The prerendered HTML has the default choices, and the hydration render reads
// the stored choices from the cookies. A part that puts a choice in its markup
// thus takes the default until hydration ends. Else React reports a mismatch:
// an attribute through `console.error`, and text through `onRecoverableError`.

// Hydrates the server markup of `node` after the reader stored the choice in
// the cookie, and gives the container and the reports of a mismatch.
function hydrateStored(node: React.ReactNode, cookie: [string, string]) {
	// The provider writes the classes of the choices on the root element.
	restoreRootAfterCase()

	onTestFinished(() => document.documentElement.classList.remove(...CHOICE_CLASSES))

	const element = <AppearanceProvider font={false}>{node}</AppearanceProvider>

	const markup = serverMarkup(element)

	writeCookie(...cookie)

	const container = attach(markup)

	return { container, ...hydrate(container, element) }
}

// The classes that the provider writes for a choice that is not the default.
const CHOICE_CLASSES = ['light', 'reduced-motion', 'sidebar-offcanvas', 'surfaces-glass']

function RailProbe() {
	return <div data-mode={useRailMode()} />
}

describe('a stored choice in the markup at hydration', () => {
	it('gives the sidebar toggle the stored mode only after hydration', () => {
		const { container, consoleError, onRecoverableError } = hydrateStored(<SidebarToggle />, [
			'sidebar',
			'offcanvas',
		])

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container.querySelector('button')).toBeCollapsed()
	})

	it('gives the rail the stored mode only after hydration', () => {
		const { container, consoleError, onRecoverableError } = hydrateStored(<RailProbe />, [
			'docs-rail',
			'icons',
		])

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container.querySelector('[data-mode]')).toHaveAttribute('data-mode', 'icons')
	})

	it('shows the stored appearance only after hydration', () => {
		const { container, consoleError, onRecoverableError } = hydrateStored(<CurrentAppearance />, [
			'motion',
			'reduced',
		])

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container).toHaveTextContent('Motion: Reduced')
	})
})
