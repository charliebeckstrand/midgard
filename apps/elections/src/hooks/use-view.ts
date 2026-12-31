'use client'

import { OVERVIEW } from '../utilities/trail'
import { useAddressPath } from './use-address'

/**
 * The key of the view of a path under `base`: {@link OVERVIEW} for `base`, else
 * the next segment. `null` for a path that is not under `base`.
 */
function viewKey(base: string, path: string): string | null {
	if (path === base) return OVERVIEW

	if (!path.startsWith(`${base}/`)) return null

	return path.slice(base.length + 1).split('/')[0] ?? null
}

/**
 * The key of the view that a page of an election or a region shows, or `null`
 * for a page with none of the views.
 *
 * The current page is the path of the browser (`useAddressPath`), so the view
 * that an office switch picks shows at once, with no wait for the router. A
 * path that names no view here, such as Back to a state under the layout of
 * the election, keeps the view of the router until the router renders that
 * page. The bar under the header reads the same key as the views, so the two
 * change together.
 *
 * @param base - The path of the overview: the election, or a region.
 * @param keys - The keys of the views: {@link OVERVIEW}, and the slug of each office.
 */
export function useView(base: string, keys: readonly string[]): string | null {
	const { path, pathname } = useAddressPath()

	const shown = [viewKey(base, path), viewKey(base, pathname)].find(
		(key) => key !== null && keys.includes(key),
	)

	return shown ?? null
}
