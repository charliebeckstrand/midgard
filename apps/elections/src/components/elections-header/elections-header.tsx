'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Link } from 'ui/link'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Container } from 'ui/structure/container'
import { Flex } from 'ui/structure/flex'
import type { Crumb } from '../../utilities/trail'
import { SearchBar } from '../search-bar'

/**
 * The label of a crumb. A crumb that leads to another page is a link. The crumb
 * of the page that the reader is on is the plain name, marked as the current
 * page: it leads nowhere, or it leads to this page, as the election crumb does
 * on the overview.
 */
function CrumbLink({ crumb }: { crumb: Crumb }) {
	const pathname = usePathname()

	return crumb.href === undefined || crumb.href === pathname ? (
		<BreadcrumbLink current className="font-semibold">
			{crumb.label}
		</BreadcrumbLink>
	) : (
		<BreadcrumbLink href={crumb.href} render={<Link href={crumb.href} />} className="font-semibold">
			{crumb.label}
		</BreadcrumbLink>
	)
}

/** Props for {@link ElectionsHeader}. */
export type ElectionsHeaderProps = {
	crumbs: readonly Crumb[]
	/** The search of the page, before the appearance settings, such as `RaceSearch` on a page of an election. */
	search?: ReactNode
	/** The search in the bar under the header, such as the search of the map. Without it, the page has no bar. */
	bar?: ReactNode
}

/** The line under the header, and under its bar. */
const LINE = 'border-b border-zinc-950/10 dark:border-white/10'

/**
 * The bar at the top of each page. The title is the trail, such as
 * `Elections › 2026 › United States › Midterms`, where each crumb leads to its
 * level: `United States` leads to the elections of the country in the year. The
 * last crumb is the current page only where it is the page: on the page of an
 * office, the election crumb leads up to the overview. The trail gives way from
 * the left, as the trail of Places does.
 * The search and the settings sit on its right. The settings add the Surfaces
 * picker to the appearance pickers. The bar is at the top of the page, and it
 * scrolls with the page (`PageColumn`).
 *
 * The bar under it (`bar`) holds the search of the page. It has no fill, and the
 * same line under it as the header.
 */
export function ElectionsHeader({ crumbs, search, bar }: ElectionsHeaderProps) {
	return (
		<>
			<div className={LINE}>
				<Container width="lg" padding="lg">
					<Flex justify="between" align="center" gap="md" className="h-16">
						{/* `min-w-0` lets the trail give way, and `flex-1` gives it the room of its fit. */}
						<div className="min-w-0 flex-1">
							<Breadcrumb collapse>
								<BreadcrumbList className="text-lg/7 sm:text-xl/8">
									{crumbs.map((crumb, index) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: the trail grows and shrinks only at its tail
										<Fragment key={index}>
											{index > 0 ? <BreadcrumbSeparator /> : null}

											<BreadcrumbItem>
												<CrumbLink crumb={crumb} />
											</BreadcrumbItem>
										</Fragment>
									))}
								</BreadcrumbList>
							</Breadcrumb>
						</div>

						<Flex
							align="center"
							gap="lg"
							className="density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
						>
							{search}

							<AppearanceSettings variant="flush" />
						</Flex>
					</Flex>
				</Container>
			</div>

			{bar == null ? null : (
				<div className={LINE}>
					<SearchBar>
						<Container width="lg" padding="lg" className="min-w-0">
							{bar}
						</Container>
					</SearchBar>
				</div>
			)}
		</>
	)
}
