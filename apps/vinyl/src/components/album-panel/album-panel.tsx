'use client'

import type { ReactNode } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { cn } from 'ui/core'
import type { DialogBodyProps, DialogFooterProps } from 'ui/dialog'
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'ui/dialog'
import { DrawerBody, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from 'ui/drawer'
import { Flex } from 'ui/structure/flex'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSearchReturn } from './context'

/** Props for {@link AlbumHeader}. */
export type AlbumHeaderProps = {
	title: string
	/** The menu of the album, beside the close. */
	menu?: ReactNode
	/** The credit of the artist. */
	children: ReactNode
}

/**
 * The title and the artist at the top of an album. The space between them is
 * that under a cover of the wall. In the search, the way back to the results is
 * before the two and centered on them, so the artist lines up with the title. The
 * type is one step smaller there, because the way back takes room from the title.
 */
export function AlbumHeader({ title, menu, children }: AlbumHeaderProps) {
	const { allHref } = useCollectionAddress()

	const onReturn = useSearchReturn()

	const [Header, Title, Description] = onReturn
		? [DialogHeader, DialogTitle, DialogDescription]
		: [DrawerHeader, DrawerTitle, DrawerDescription]

	return (
		<Header closable>
			<Flex justify="between" align="center" gap="md">
				<Flex align="center" gap="sm" className="min-w-0">
					{onReturn && (
						<Breadcrumb className="shrink-0">
							<BreadcrumbList className="text-base/5">
								<BreadcrumbItem>
									{/* The search has no address, so a new tab opens the page that has it. */}
									<BreadcrumbLink
										href={allHref}
										onClick={inPlaceClick(onReturn)}
										className="font-semibold"
									>
										Search
									</BreadcrumbLink>
								</BreadcrumbItem>

								<BreadcrumbSeparator />
							</BreadcrumbList>
						</Breadcrumb>
					)}

					<div className="min-w-0">
						<Title className={onReturn && 'text-base/5'}>{title}</Title>

						<Description className="mt-1.5">{children}</Description>
					</div>
				</Flex>

				{menu}
			</Flex>
		</Header>
	)
}

/** Props for {@link AlbumBody}. */
export type AlbumBodyProps = DialogBodyProps

/**
 * The part of an album that scrolls. On a phone, it asks for the height of the
 * screen and gives back what the panel does not have. The panel thus has its full
 * height from the start, and tracks that load later do not move it.
 */
export function AlbumBody({ className, ...props }: AlbumBodyProps) {
	const Body = useSearchReturn() ? DialogBody : DrawerBody

	return <Body {...props} className={cn('max-md:basis-[100dvh]', className)} />
}

/** Props for {@link AlbumFooter}. */
export type AlbumFooterProps = DialogFooterProps

/** The actions at the foot of an album. */
export function AlbumFooter(props: AlbumFooterProps) {
	return useSearchReturn() ? <DialogFooter {...props} /> : <DrawerFooter {...props} />
}
