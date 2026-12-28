import type { ReactNode } from 'react'
import { DrawerDescription, DrawerTitle } from 'ui/drawer'

/** Props for {@link AlbumHeading}. */
export type AlbumHeadingProps = {
	title: string
	/** The credit of the artist. */
	children: ReactNode
}

/** The title and the artist at the top of a drawer. The space between them is that under a cover of the wall. */
export function AlbumHeading({ title, children }: AlbumHeadingProps) {
	return (
		<div className="min-w-0">
			<DrawerTitle>{title}</DrawerTitle>

			<DrawerDescription className="mt-1.5">{children}</DrawerDescription>
		</div>
	)
}
