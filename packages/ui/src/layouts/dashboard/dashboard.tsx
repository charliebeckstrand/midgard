import { SlidersHorizontal } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../../components/button'
import { DrawerBody, DrawerPanel, DrawerTitle, DrawerTrigger } from '../../components/drawer'
import { Icon } from '../../components/icon'
import { cn } from '../../core/cn'
import { IntlMessage } from '../../primitives/intl'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { Landmark } from '../../primitives/landmark/landmark'
import {
	LayoutOffcanvas,
	LayoutOffcanvasDrawer,
	LayoutOffcanvasHold,
	LayoutOffcanvasRegion,
} from '../../primitives/layout/layout-offcanvas'
import { k } from '../../recipes/kata/offcanvas'
import { Flex } from '../../structure/flex'
import { Stack } from '../../structure/stack'
import { hasContent } from '../../utilities/children'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { OFFCANVAS_LAYOUT } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import { mapResponsive, withInitial } from '../../utilities/responsive'

/** The filters and the content stack in the drawer layout, and sit side by side inline. */
const toDirection = (layout: OffcanvasLayout) => (layout === 'inline' ? 'row' : 'col')

/** A row centers its cross axis by default. The rail starts at the top of the main column. */
const toAlign = (layout: OffcanvasLayout) => (layout === 'inline' ? 'start' : 'stretch')

/**
 * Props for {@link DashboardLayout}: the filter panel and the main region beside
 * it. The root `<div>` takes the rest.
 */
export type DashboardLayoutProps = ComponentProps<'div'> & {
	/**
	 * Optional filter controls. In the inline layout they render as an `aside`
	 * beside the main column. In the drawer layout they collapse behind a
	 * "Filters" button that opens them in a `Drawer`.
	 *
	 * @remarks
	 * A prop and not a compound child, deliberately. The layout renders this
	 * content in two places at once (the inline rail and the drawer) and
	 * hides one by breakpoint. A compound child sits where it is written, so
	 * it can fill one of the two. The second would have to come from a registry
	 * that re-renders the same tree elsewhere, duplicating the content's own
	 * state and ids. That is the rule the layout family reads by:
	 * a wrapping region composes, and an off-tree panel is a prop.
	 */
	filters?: ReactNode
	/**
	 * Where the filters are: in a `drawer` behind a "Filters" button, or `inline`
	 * beside the main column. A per-breakpoint map sets the layout from each
	 * breakpoint, mobile-first. A single value sets it at each width.
	 * @defaultValue {@link OFFCANVAS_LAYOUT}
	 */
	layout?: Responsive<OffcanvasLayout>
	/**
	 * Fires when the filter drawer opens or closes, whatever drove it: the
	 * "Filters" button, Escape, a click on the backdrop, a swipe down on the drawer, or
	 * the viewport widening to the inline layout.
	 *
	 * Observation only. The layout owns the drawer and there is no `open` prop to pair
	 * with. The inline rail does not open, so it reports nothing.
	 *
	 * A function cannot go from a server module to a client part, so only a
	 * client module can give it.
	 */
	onOpenChange?: (open: boolean) => void
}

/**
 * Stacked content layout with a responsive filter rail: a min-height-collapsing
 * {@link Stack} column. When `filters` is given, it shows them beside the main
 * column or inside an offcanvas drawer. `layout` chooses between the two at each breakpoint: a
 * drawer on a compact or a medium viewport, and inline when expanded.
 *
 * @remarks
 * A static layout: it renders on the server, and its filter drawer is a client
 * part. The layout renders `filters` two times: in the inline rail, and in the
 * drawer. In the drawer layout, the inline copy is in a hidden `<Activity>`. It
 * keeps its DOM and its state, and its effects do not run. The drawer copy
 * mounts only while the drawer is open. Thus only the copy on screen runs
 * effects. The server reads the layout at the widest breakpoint. When that
 * layout is inline, the server markup holds the inline copy. In the drawer
 * layout, the CSS hides the copy until the render after hydration hides it.
 * When the viewport moves the filters with the focus in them, the focus goes
 * from the rail to the "Filters" button, or from the drawer or the button to
 * the rail.
 *
 * The rail and the main column sit in a row in the inline layout, where the
 * rail shows. In the drawer layout the rail is hidden and the column is the
 * only child, so the axis does not show.
 *
 * The main column is a `<main>`. Inside the main slot of another layout, it is
 * a `<div>`, so the page keeps one main landmark.
 */
export function DashboardLayout({
	filters,
	layout: layoutProp = OFFCANVAS_LAYOUT,
	onOpenChange,
	className,
	children,
	...props
}: DashboardLayoutProps) {
	// The breakpoints with no value take the drawer, as the offcanvas part reads them.
	const layout = withInitial(layoutProp, 'drawer')

	const slots = k({ layout })

	return (
		<Stack data-slot="dashboard-layout" {...props} className={cn('min-h-0', className)}>
			<Flex
				direction={mapResponsive(layout, toDirection)}
				align={mapResponsive(layout, toAlign)}
				gap="md"
			>
				{hasContent(filters) && (
					<LayoutOffcanvas layout={layoutProp}>
						<LayoutOffcanvasDrawer onOpenChange={onOpenChange}>
							{/* One filter landmark at each width: the filters in the inline layout,
							    and the trigger of the drawer in the drawer layout. The trigger is
							    then in a landmark. */}
							<Landmark
								as="aside"
								label={intlMessages.filters}
								data-slot="filters"
								className="shrink-0"
							>
								<LayoutOffcanvasRegion layout="inline" className={slots.inline.block}>
									<LayoutOffcanvasHold name="dashboard-layout-filters">
										<Stack>{filters}</Stack>
									</LayoutOffcanvasHold>
								</LayoutOffcanvasRegion>

								<LayoutOffcanvasRegion layout="drawer" className={slots.drawer.block}>
									<DrawerTrigger>
										<Button type="button" variant="outline">
											<Icon icon={SlidersHorizontal} />
											<IntlMessage message={intlMessages.filters} />
										</Button>
									</DrawerTrigger>
								</LayoutOffcanvasRegion>
							</Landmark>

							{/* Filter drawer */}
							<DrawerPanel>
								<DrawerTitle>
									<IntlMessage message={intlMessages.filters} />
								</DrawerTitle>
								<DrawerBody>
									<Stack>{filters}</Stack>
								</DrawerBody>
							</DrawerPanel>
						</LayoutOffcanvasDrawer>
					</LayoutOffcanvas>
				)}

				<Landmark as="main" data-slot="main" className="min-w-0 flex-1">
					{children}
				</Landmark>
			</Flex>
		</Stack>
	)
}
