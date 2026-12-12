import { use } from 'react'
import { preloadModule } from 'react-dom'
import { UNSAFE_FrameworkContext } from 'react-router'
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
 */
export function usePageOpen(): (page: string, go: () => void) => void {
	const code = usePageCode()

	const routeModules = use(UNSAFE_FrameworkContext)?.routeModules

	return (page, go) => {
		const { routes, files } = code(page)

		const pending = routes.filter((route) => !routeModules?.[route.id])

		if (pending.length === 0) {
			go()

			return
		}

		for (const href of files) preloadModule(href)

		Promise.all(pending.map((route) => import(/* @vite-ignore */ route.module))).then(go, () =>
			window.location.assign(page),
		)
	}
}
