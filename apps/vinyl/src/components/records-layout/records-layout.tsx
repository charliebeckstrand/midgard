import type { ReactNode } from 'react'
import { StackedLayout } from 'ui/layouts'

/** Props for {@link RecordsLayout}. */
export type RecordsLayoutProps = {
	header: ReactNode
	children: ReactNode
}

/**
 * The layout of a page of records. The header stays at the top while the wall
 * or phone list scrolls. The Grid scrolls its rows, so with it the page is as high as the
 * screen and no higher.
 */
export function RecordsLayout({ header, children }: RecordsLayoutProps) {
	return (
		<StackedLayout stickyHeader className="min-h-dvh sm:has-data-[view=list]:h-dvh" header={header}>
			{children}
		</StackedLayout>
	)
}
