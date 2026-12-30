'use client'

import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Button } from 'ui/button'
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { useHeldOnClose } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel } from 'ui/menu'
import { Text } from 'ui/text'
import { MenuCrumb } from '../menu-crumb'

/** One choice of the menu of a crumb, such as an office of the office crumb. */
export type CrumbChoice = {
	label: string
	/** The choice is where the reader is, so a check marks it. */
	current: boolean
	/** The choice names nothing in this place, so it takes no pick. */
	disabled: boolean
	onPick: () => void
}

/** One crumb of the trail of a {@link ResultDrawer}. */
export type TrailCrumb = {
	label: string
	/**
	 * Fires when the crumb is picked. The Drawer ignores it on the last crumb,
	 * which is where the reader is, so the last crumb is never a link.
	 */
	onPick?: () => void
	/**
	 * The address of the step that the crumb leads back to, beside `onPick`. A
	 * plain click calls `onPick`. A new tab or a copied link opens this address.
	 */
	href?: string
	/**
	 * The choices of the menu of the crumb, such as the offices of a state. A
	 * chevron after a crumb that leads back opens them. A press on any part of a
	 * crumb that leads nowhere opens them.
	 */
	menu?: readonly CrumbChoice[]
}

/**
 * What a {@link ResultDrawer} shows: its trail, an optional subtitle, its
 * body, and an optional way back to the search that opened it.
 */
export type DrawerView = {
	steps: readonly TrailCrumb[]
	/** The type of election below the current crumb. */
	subtitle?: string
	body: ReactNode
	/** The summary that stays visible while the body scrolls. */
	footer?: ReactNode
	/**
	 * Fires on a press of Back to search, above the body. Without it, the panel
	 * shows no such button.
	 */
	onBackToSearch?: () => void
}

/**
 * The label of a crumb: a link back where the crumb acts, or the plain name
 * where it does not. The current crumb is where the reader is, so it does not act.
 */
function CrumbLink({ crumb, current }: { crumb: TrailCrumb; current: boolean }) {
	const onPick = current ? undefined : crumb.onPick

	return (
		<BreadcrumbLink
			current={current}
			href={onPick === undefined ? undefined : crumb.href}
			className="font-semibold"
			onClick={onPick === undefined ? undefined : inPlaceClick(onPick)}
		>
			{crumb.label}
		</BreadcrumbLink>
	)
}

/** Props for {@link ResultDrawer}. */
export type ResultDrawerProps = {
	/** What the Drawer shows, or `null` to close it. */
	view: DrawerView | null
	onClose: () => void
}

/**
 * The panel of a result, a centered Dialog. On a phone it fills the width
 * between its insets, and from `sm` it stops at the `lg` width of a panel.
 * Its title is the trail, as in the summary Drawer of Places. A crumb is the way back along the trail, so the panel needs no Back
 * button. A view that a pick in the search opened leads back to the search,
 * with a button above the body. The close sits at the end of the trail row. A crumb with a menu switches between
 * its choices, as the office crumb does. The panel is as tall as its body, and
 * travels between heights as the step or the view changes. A body taller than
 * the cap of the panel scrolls under the trail, which stays.
 */
export function ResultDrawer({ view, onClose }: ResultDrawerProps) {
	// The last view, so that the body stays while the panel closes.
	const shown = useHeldOnClose(view, view !== null)

	const title = shown?.steps.map((step) => step.label).join(' › ') ?? ''

	return (
		<Dialog open={view !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogPanel height="fit" footer={false} aria-label={title}>
				{/* The trail and the body are children of the panel, so the body is the scroll region of the panel. */}
				<DialogHeader closable>
					<DialogTitle className="sr-only">{title}</DialogTitle>

					<div className="relative">
						<Breadcrumb collapse className="[&_[aria-current=page]]:[anchor-name:--current-crumb]">
							<BreadcrumbList className="text-base/7">
								{shown?.steps.map((step, index) => (
									// biome-ignore lint/suspicious/noArrayIndexKey: only the office crumb holds state (its open menu), and it is always second
									<Fragment key={index}>
										{index > 0 ? <BreadcrumbSeparator /> : null}

										<BreadcrumbItem>
											{step.menu === undefined ? (
												<CrumbLink crumb={step} current={index === shown.steps.length - 1} />
											) : (
												<MenuCrumb
													label={step.label}
													current={index === shown.steps.length - 1}
													link={
														step.onPick === undefined ||
														index === shown.steps.length - 1 ? undefined : (
															<CrumbLink crumb={step} current={index === shown.steps.length - 1} />
														)
													}
												>
													{step.menu.map((choice) => (
														<MenuItem
															key={choice.label}
															checked={choice.current}
															disabled={choice.disabled}
															onAction={choice.onPick}
														>
															<MenuLabel>{choice.label}</MenuLabel>
														</MenuItem>
													))}
												</MenuCrumb>
											)}
										</BreadcrumbItem>
									</Fragment>
								))}
							</BreadcrumbList>
						</Breadcrumb>

						{shown?.subtitle === undefined ? null : (
							<Text tone="muted" className="mt-0.5 h-lh text-sm/5">
								{/* A short last crumb can sit near the edge. Keep 8em for "Special election". */}
								<span className="absolute left-[clamp(0px,anchor(--current-crumb_left,0px),100%-8em)] whitespace-nowrap">
									{shown.subtitle}
								</span>
							</Text>
						)}
					</div>
				</DialogHeader>

				{/* A panel body mutes its text, for the prose of a dialog. The body here holds
				    results, so it takes the default text color, as the page does. The body
				    clips, so it pads its sides for the wash and the ring of a flush button. The
				    margin takes that padding back, and the content does not move. */}
				<DialogBody className="-mx-3 px-3 text-zinc-950 dark:text-white">
					{shown?.onBackToSearch === undefined ? null : (
						<Button
							variant="flush"
							prefix={<Icon icon={<ArrowLeft />} />}
							onClick={shown.onBackToSearch}
							// The body clips at its top edge, so the wash of the button keeps its room there.
							className="mt-0 mb-4"
						>
							Back to search
						</Button>
					)}

					{shown?.body}
				</DialogBody>

				{shown?.footer == null ? null : (
					<DialogFooter className="border-zinc-950/10 border-t pt-3 dark:border-white/10">
						{shown.footer}
					</DialogFooter>
				)}
			</DialogPanel>
		</Dialog>
	)
}
