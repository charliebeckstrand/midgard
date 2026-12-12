import { use, useCallback, useRef } from 'react'
import { preloadModule } from 'react-dom'
import { UNSAFE_DataRouterContext, UNSAFE_FrameworkContext } from 'react-router'
import { usePageCode } from './use-page-code.ts'

/**
 * Gives the function that opens the page at `page`, a URL with the basename.
 * The function calls `go`, which goes to the page through the router.
 *
 * When each route of the page has its module, the function calls `go` at once.
 * Otherwise it preloads each file of the page, so each level of chunks loads at
 * the same time. Then it imports the route modules, and it calls `go` when they
 * load. The router then finds the modules in the module map of the browser.
 * When an import fails, the function loads the document of `page` in place of
 * `go`, so the reader gets the new build and the page that the reader chose.
 *
 * A later open, or a navigation such as the back button, cancels an open that
 * waits for its modules, so the last choice of the reader wins.
 *
 * The shell calls the hook one time and gives the function to the links
 * (`PageOpenContext` in `context.ts`). The function does not change on a
 * navigation, so a link that reads it does not render again.
 */
export function usePageOpen(): (page: string, go: () => void) => void {
	const code = usePageCode()

	const router = use(UNSAFE_DataRouterContext)?.router

	const routeModules = use(UNSAFE_FrameworkContext)?.routeModules

	// The count of the opens, so an open knows when a later open started.
	const opens = useRef(0)

	return useCallback(
		(page: string, go: () => void) => {
			const open = ++opens.current

			const { routes, files } = code(page)

			const pending = routes.filter((route) => !routeModules?.[route.id])

			if (pending.length === 0) {
				go()

				return
			}

			for (const href of files) preloadModule(href)

			const from = router?.state.location

			// An open is current while no later open started and the router has not moved.
			const current = () => open === opens.current && router?.state.location === from

			Promise.all(pending.map((route) => import(/* @vite-ignore */ route.module))).then(
				() => {
					if (current()) go()
				},
				() => {
					if (current()) window.location.assign(page)
				},
			)
		},
		[code, router, routeModules],
	)
}
