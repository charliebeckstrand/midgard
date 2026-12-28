'use client'

import type { ReactNode } from 'react'
import { Trail } from 'shared/trail'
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
 * that under a cover of the wall. In the search, the title is a trail that leads
 * back to the results.
 */
export function AlbumHeader({ title, menu, children }: AlbumHeaderProps) {
	const { allHref } = useCollectionAddress()

	const onReturn = useSearchReturn()

	const row = (heading: ReactNode) => (
		<Flex justify="between" align="center" gap="md">
			{heading}

			{menu}
		</Flex>
	)

	if (!onReturn) {
		return (
			<DrawerHeader closable>
				{row(
					<div className="min-w-0">
						<DrawerTitle>{title}</DrawerTitle>

						<DrawerDescription className="mt-1.5">{children}</DrawerDescription>
					</div>,
				)}
			</DrawerHeader>
		)
	}

	return (
		<DialogHeader closable>
			{row(
				<div className="min-w-0 flex-1">
					<DialogTitle className="sr-only">{title}</DialogTitle>

					<Trail
						className="text-base/7"
						steps={[
							// The search has no address, so a new tab opens the page that has it.
							{ label: 'Search', link: { href: allHref, onPick: onReturn } },
							{ label: title },
						]}
					/>

					<DialogDescription>{children}</DialogDescription>
				</div>,
			)}
		</DialogHeader>
	)
}

/** Props for {@link AlbumBody}. */
export type AlbumBodyProps = DialogBodyProps

/** The part of an album that scrolls. */
export function AlbumBody(props: AlbumBodyProps) {
	return useSearchReturn() ? <DialogBody {...props} /> : <DrawerBody {...props} />
}

/** Props for {@link AlbumFooter}. */
export type AlbumFooterProps = DialogFooterProps

/** The actions at the foot of an album. */
export function AlbumFooter(props: AlbumFooterProps) {
	return useSearchReturn() ? <DialogFooter {...props} /> : <DrawerFooter {...props} />
}
