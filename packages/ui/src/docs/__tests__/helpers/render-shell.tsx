import { render } from '@testing-library/react'
import type { RouteObject } from 'react-router'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { AppearanceProvider } from 'ui/providers/appearance'
import { onTestFinished } from 'vitest'
import { stubMatchMedia } from '../../../__tests__/helpers/stub-match-media.ts'
import App, { ErrorBoundary } from '../../app/root.tsx'
import { restoreRootAfterCase } from './restore-root.ts'

/**
 * Renders the shell of the docs (`app/root.tsx`) at `path`, with `children`
 * as the routes under the root route, and under `basename` when a case gives
 * one. The root route takes the error boundary
 * of the module, as in the app. The shell reads the matched routes, so
 * it needs a data router, as the app has. The viewport is a desktop, so the
 * sidebar is the inline panel, as on a desktop. In the drawer layout, the
 * panel copy of the sidebar rests in a hidden Activity (`SidebarLayout`).
 *
 * @returns The router, so a case can navigate.
 */
export function renderShell(
	path: string,
	{ children, basename }: { children: RouteObject[]; basename?: string },
): ReturnType<typeof createMemoryRouter> {
	restoreRootAfterCase()

	stubMatchMedia((query) => query.includes('min-width'))

	const router = createMemoryRouter([{ path: '/', Component: App, ErrorBoundary, children }], {
		initialEntries: [path],
		basename,
	})

	// The router adds a window "pagehide" listener, and its disposal removes it.
	onTestFinished(() => router.dispose())

	render(
		<AppearanceProvider>
			<RouterProvider router={router} />
		</AppearanceProvider>,
	)

	return router
}
