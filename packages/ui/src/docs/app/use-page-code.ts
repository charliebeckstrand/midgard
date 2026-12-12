// The code of a page of the docs, for the load of a link, a tab and a search result.
//
// React Router imports the module of each route that a page needs. When an
// import fails, it reloads the page, so a tab that a deploy left on deleted
// chunks gets the new build. The `PrefetchPageLinks` of React Router also
// imports each module, to read its `links`. Thus a prefetch that failed also
// reloaded the page, and a scroll that started on a link closed an open menu.
// When a navigation failed, the reload loaded the current page, not the page of
// the navigation. And the import of a route module found each level of its
// chunks only after the level above it loaded.
//
// Thus the docs find the code of a page here, from the manifest of the build,
// and load it themselves. A prefetch only preloads the files, so a failed
// prefetch does nothing (`PagePreload`). An open preloads each file at once,
// imports the route modules, and then goes to the page through the router.
// When an import fails, the open loads the document of the page
// (`usePageOpen`).

import { use, useCallback } from 'react'
import type { UNSAFE_AssetsManifest } from 'react-router'
import { UNSAFE_DataRouterContext, UNSAFE_FrameworkContext } from 'react-router'

type ManifestRoute = NonNullable<UNSAFE_AssetsManifest['routes'][string]>

/** The code of a page. */
type PageCode = {
	/** The manifest entry of each route that matches the page. */
	routes: ManifestRoute[]
	/** Each module file of those routes, and each chunk that the modules import. */
	files: string[]
}

/** A page that has no code to load, such as a URL that no route matches. */
const NO_CODE: PageCode = { routes: [], files: [] }

/**
 * Gives the function that finds the code of the page at `page`, a URL with the
 * basename. The function gives no code outside the framework of React
 * Router, which has no manifest. The router and the manifest do not change on
 * a navigation, so the function does not change.
 */
export function usePageCode(): (page: string) => PageCode {
	const router = use(UNSAFE_DataRouterContext)?.router

	const manifest = use(UNSAFE_FrameworkContext)?.manifest

	return useCallback(
		(page: string) => {
			if (!router || !manifest) return NO_CODE

			const routes = (router.match(page) ?? []).flatMap(
				({ route }) => manifest.routes[route.id] ?? [],
			)

			// The same files as the module preloads of `PrefetchPageLinks`.
			const files = routes.flatMap((route) => [
				route.module,
				...(route.clientActionModule ? [route.clientActionModule] : []),
				...(route.clientLoaderModule ? [route.clientLoaderModule] : []),
				...(route.imports ?? []),
			])

			return { routes, files: [...new Set(files)] }
		},
		[router, manifest],
	)
}
