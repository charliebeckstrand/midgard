import type { ReactNode } from 'react'
import { StackedLayout } from 'ui/layouts'

/** Props for {@link RecordsLayout}. */
export type RecordsLayoutProps = {
	header: ReactNode
	children: ReactNode
}

/** The layout of a page of records. The Grid scrolls its rows, so with it the page is as high as the screen and no higher. */
export function RecordsLayout({ header, children }: RecordsLayoutProps) {
	return (
		<StackedLayout className="min-h-dvh has-data-[view=grid]:h-dvh" header={header}>
			{children}
		</StackedLayout>
	)
}
