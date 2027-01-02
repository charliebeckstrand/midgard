import type { ReactNode } from 'react'
import { StackedLayout } from 'ui/layouts'

/** Props for {@link RecordsLayout}. */
export type RecordsLayoutProps = {
	header: ReactNode
	children: ReactNode
}

/**
 * The layout of a page of records. The header stays at the top while the page scrolls.
 */
export function RecordsLayout({ header, children }: RecordsLayoutProps) {
	return (
		<StackedLayout stickyHeader className="min-h-dvh" header={header}>
			{children}
		</StackedLayout>
	)
}
