'use client'

import type { ReactNode } from 'react'
import { Activity, useEffect } from 'react'
import { formatTitle } from 'shared/pages'
import { Container } from 'ui/structure/container'
import { Stack } from 'ui/structure/stack'
import { useView } from '../../hooks/use-view'
import type { OfficeItem } from '../../utilities/trail'
import { APP_NAME } from '../../utilities/trail'
import { PageTitle } from '../page-title'

/** A view of a page of an election: the title of its page, the heading over the view, and the view. */
export type ElectionView = {
	title: string
	heading: string
	overline?: string | null
	view: ReactNode
	/** A control of the view beside the office switch, such as `AtlasSwitch`. */
	control?: ReactNode
}

/**
 * The views of an election or a region. The view of
 * the current page is visible. The other views stay mounted and hidden, so a
 * switch to them shows a view that is already rendered.
 *
 * The heading and the office switch are over the views, not in each view. Thus
 * one switch stays in place, and its mark travels to the item of a pick.
 *
 * `useView` gives the view of the current page, so the view that an office switch
 * picks shows at once, with no wait for the router.
 *
 * @param base - The path of the overview: the election, or a region.
 * @param items - The items of the office switch.
 * @param views - The view of each key: `OVERVIEW`, or the slug of an office.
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
	const key = useView(base, Object.keys(views))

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
					<PageTitle
						heading={shown.heading}
						overline={shown.overline}
						items={items}
						value={key}
						control={shown.control}
					/>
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
