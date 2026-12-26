'use client'

import type { ReactNode } from 'react'
import { Activity, useEffect } from 'react'
import { formatTitle } from 'shared/pages'
import { Container } from 'ui/structure/container'
import { Stack } from 'ui/structure/stack'
import { useAddressPath } from '../../hooks/use-address'
import type { OfficeItem } from '../../utilities/trail'
import { APP_NAME, OVERVIEW } from '../../utilities/trail'
import { PageTitle } from '../page-title'

/** A view of a page of an election: the title of its page, the heading over the view, and the view. */
export type ElectionView = { title: string; heading: string; view: ReactNode }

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
 * The view of each page of an election, which the layout renders. The view of
 * the current page is visible. The other views stay mounted and hidden, so a
 * switch to them shows a view that is already rendered.
 *
 * The heading and the office switch are over the views, not in each view. Thus
 * one switch stays in place, and its mark travels to the item of a pick.
 *
 * The current page is the path of the browser (`useAddressPath`), so the view
 * that an office switch picks shows at once, with no wait for the router. A
 * path that names no view here, such as Back to a state under the layout of
 * the election, keeps the view of the router until the router renders that
 * page.
 *
 * @param base - The path of the overview: the election, or a region.
 * @param items - The items of the office switch.
 * @param views - The view of each key: {@link OVERVIEW}, or the slug of an office.
 */
export function ElectionViews({
	base,
	items,
	views,
}: {
	base: string
	items: readonly OfficeItem[]
	views: Readonly<Record<string, ElectionView>>
}) {
	const { path, pathname } = useAddressPath()

	const browserKey = viewKey(base, path)

	const key = browserKey !== null && browserKey in views ? browserKey : viewKey(base, pathname)

	const shown = key === null ? undefined : views[key]

	// The router changes the title with the metadata of the page, but only once it
	// follows the browser. The title takes the template of the root layout.
	useEffect(() => {
		if (shown !== undefined) document.title = formatTitle(shown.title, APP_NAME)
	}, [shown])

	return (
		<Stack gap="xl" className="grow pt-6" hidden={shown === undefined}>
			{key === null || shown === undefined ? null : (
				<Container width="lg" padding="lg" className="h-auto">
					<PageTitle heading={shown.heading} items={items} value={key} />
				</Container>
			)}

			{Object.entries(views).map(([name, { view }]) => (
				<Activity key={name} mode={name === key ? 'visible' : 'hidden'}>
					{view}
				</Activity>
			))}
		</Stack>
	)
}
