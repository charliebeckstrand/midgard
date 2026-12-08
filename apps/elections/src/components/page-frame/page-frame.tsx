import type { ReactNode } from 'react'
import { StackedLayout } from 'ui/layouts'
import { Container } from 'ui/structure/container'
import { Stack } from 'ui/structure/stack'
import type { Crumb } from '../../utilities/trail'
import type { ElectionsFooterProps } from '../elections-footer'
import { ElectionsFooter } from '../elections-footer'
import { ElectionsHeader } from '../elections-header'

/** Props for {@link PageBody}. */
export type PageBodyProps = {
	/**
	 * The status of the footer. A page with no results leaves it out, and then
	 * the page has no footer: the footer gives the sources of the results.
	 */
	status?: ElectionsFooterProps
	children: ReactNode
}

/** Props for {@link PageFrame}. */
export type PageFrameProps = PageBodyProps & {
	crumbs: readonly Crumb[]
	/** The search of the header, such as the search of every election. */
	search?: ReactNode
}

/** The content and the footer of a page, in a column at least as tall as the body. */
function PageContent({ status, children }: PageBodyProps) {
	return (
		// At least as tall as the body, so the footer is at the bottom of a short page.
		<div className="flex min-h-full flex-col">
			<Container size="lg" padding="lg" className="py-6">
				<Stack gap="xl">{children}</Stack>
			</Container>

			{status === undefined ? null : <ElectionsFooter {...status} />}
		</div>
	)
}

/**
 * The body and the footer of a view: the box that scrolls under the header. The
 * layout of an election puts each view under its header, which stays in place
 * from page to page. The header, the body, and the footer share one container
 * width, so their edges line up.
 *
 * Each view has a layout of its own that fills the body of the column. Thus
 * each view has its own box that scrolls, and the body of the column does not
 * scroll. A view does not keep its scroll position from switch to switch:
 * `Activity` hides each other view with `display: none`, which drops the
 * scroll position of its box.
 */
export function PageBody(props: PageBodyProps) {
	return (
		<StackedLayout className="h-full print:h-auto">
			<PageContent {...props} />
		</StackedLayout>
	)
}

/** Props for {@link PageColumn}. */
export type PageColumnProps = {
	/** The bar at the top of the page, such as `ElectionsHeader`. */
	header: ReactNode
	children: ReactNode
}

/**
 * The column of a page: the header on top, and the body under it. The column
 * has the height of the viewport, and the body scrolls in it, so the document
 * is never taller than the screen (see `StackedLayout`). In print, the column
 * has the height of its content, so each page prints whole.
 */
export function PageColumn({ header, children }: PageColumnProps) {
	return (
		<StackedLayout className="h-dvh print:h-auto" header={header}>
			{children}
		</StackedLayout>
	)
}

/** The frame of a page outside an election: the header with the trail, and the body. */
export function PageFrame({ crumbs, search, ...body }: PageFrameProps) {
	return (
		<PageColumn header={<ElectionsHeader crumbs={crumbs} search={search} />}>
			<PageContent {...body} />
		</PageColumn>
	)
}
