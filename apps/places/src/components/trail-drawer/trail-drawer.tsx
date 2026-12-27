'use client'

import type { ReactNode } from 'react'
import { Drawer, DrawerBody, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type { PlaceTrailStep } from '../place-trail'
import { PlaceTrail } from '../place-trail'

/** Props for {@link TrailDrawer}. */
export type TrailDrawerProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The trail in the header, outermost first. It also names the panel. */
	steps: readonly PlaceTrailStep[]
	/** The menu of the open record, beside the close, or `null` on a list. */
	menu?: ReactNode
	/** A class for the panel, for a step that states its own cap. */
	className?: string
	/** A class for the body, for a step that scrolls within its own content. */
	bodyClassName?: string
	/** The body of the step that the trail ends on. */
	children: ReactNode
}

/**
 * The drawer that a reader navigates within: a breadcrumb trail for a title,
 * and the body of the step that the trail ends on.
 *
 * The title is the trail rather than a name, so it is also the way back: each
 * crumb returns to the list it names. There is no Back button, because the crumb
 * is one.
 */
export function TrailDrawer({
	open,
	onOpenChange,
	steps,
	menu,
	className,
	bodyClassName,
	children,
}: TrailDrawerProps) {
	const title = steps.map((step) => step.label).join(' › ')

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerPanel
				// Grown to what each step holds, because this panel is navigated: the
				// crumb walks between a list and one record, and the two are not the same
				// size. A fixed height fits one of them: a list of twelve scrolls inside a
				// box built for one record, and a record sits in a box built for the list
				// with half of it empty under the review.
				//
				// The travel is what makes that work rather than the size: a container
				// moving because its contents changed reads as the panel collapsing under
				// the reader's hand, and the same move at the speed of the crumb reads as
				// the panel following it. A region with records enough covers the map, which
				// is the honest answer for a step with that much to show. The crumb above
				// is how the reader gets back to it.
				height="fit"
				// The header holds the close, so the panel shows no Close row.
				footer={false}
				aria-label={title}
				className={className}
			>
				<DrawerHeader closable>
					<Flex justify="between" align="center" gap="md">
						{/* `min-w-0` is what lets the trail inside give way. Without it this flex
						    child holds its full width, so a long trail runs past the panel edge
						    instead of truncating: the crumbs cannot shrink below a parent that
						    will not. `flex-1` gives the trail the panel's full width, which is the
						    room of its fit. */}
						<Stack gap="sm" className="flex-1 min-w-0">
							{/* The title is the trail, so it doubles as the way back and the panel
							    needs no Back button of its own. `DrawerTitle` names the panel; the
							    crumbs are what the reader reads and act on. */}
							<DrawerTitle className="sr-only">{title}</DrawerTitle>

							<PlaceTrail className="text-base/7" steps={steps} />
						</Stack>

						{/* The menu of the open record sits by the close. A list row in this
						    panel is a way into a record, not a record, so a list has no menu
						    here. */}
						{menu}
					</Flex>
				</DrawerHeader>

				<DrawerBody className={bodyClassName}>{children}</DrawerBody>
			</DrawerPanel>
		</Drawer>
	)
}
