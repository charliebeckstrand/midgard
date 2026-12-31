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
import { Stack } from 'ui/structure/stack'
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
	/** The type of election below the race label. */
	subtitle?: string
}

/**
 * What a {@link ResultDrawer} shows: its trail, its
 * body, and an optional way back to the search that opened it.
 */
export type DrawerView = {
	steps: readonly TrailCrumb[]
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
			className={
				crumb.subtitle === undefined ? 'font-semibold' : 'font-semibold [&>:first-child]:leading-8'
			}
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

					<Breadcrumb collapse>
						{/* The collapsing list measures its row and overflow marks in line heights.
						    Match the two lines of the race (8 + 5). */}
						<BreadcrumbList
							className={
								shown?.steps.some((step) => step.subtitle !== undefined)
									? 'text-base/13'
									: 'text-base/7'
							}
						>
							{shown?.steps.map((step, index) => {
								const current = index === shown.steps.length - 1
								const label =
									step.menu === undefined ? (
										<CrumbLink crumb={step} current={current} />
									) : (
										<MenuCrumb
											label={step.label}
											current={current}
											link={
												step.onPick === undefined || current ? undefined : (
													<CrumbLink crumb={step} current={current} />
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
									)

								return (
									// biome-ignore lint/suspicious/noArrayIndexKey: only the office crumb holds state (its open menu), and it is always second
									<Fragment key={index}>
										{index > 0 ? <BreadcrumbSeparator /> : null}
										<BreadcrumbItem>
											<Stack
												gap={0}
												align="start"
												className={
													step.subtitle === undefined
														? 'min-w-0 [&>:first-child]:max-w-full'
														: 'min-w-0 [&>:first-child]:max-w-full [&_button]:leading-8'
												}
											>
												{label}
												{step.subtitle === undefined ? null : (
													<Text as="span" tone="muted" className="max-w-full truncate text-sm/5">
														{step.subtitle}
													</Text>
												)}
											</Stack>
										</BreadcrumbItem>
									</Fragment>
								)
							})}
						</BreadcrumbList>
					</Breadcrumb>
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
