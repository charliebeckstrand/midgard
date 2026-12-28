'use client'

import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { BreadcrumbLink } from 'ui/breadcrumb'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'
import { Flex } from 'ui/structure/flex'
import { FOCUS_RING } from '../focus-ring'
import { StepCount } from './step-count'

/** Props for {@link TrailMenu}. */
export type TrailMenuProps = {
	label: string
	/** How many items the step has, in parentheses after its label. */
	count?: number
	/** Marks the step as the place where the reader is. */
	current: boolean
	/** The icon before the label. */
	icon?: ReactNode
	/** The title of the menu. */
	title?: string
	/** The rows of the menu, such as the other folders. */
	rows: ReactNode
}

/**
 * A step of a trail with a menu, as one button of its icon, its label, and a
 * chevron. A press on any part of it opens the menu. The label gives way when the
 * row runs out of room, and the icon, the count, and the chevron stay.
 */
export function TrailMenu({ label, count, current, icon, title, rows }: TrailMenuProps) {
	return (
		<Menu placement="bottom-start">
			<MenuTrigger>
				{/* The children of a button are presentational, so the button carries the current mark. */}
				<button
					type="button"
					aria-current={current ? 'page' : undefined}
					className={cn(
						'group inline-flex min-w-0 max-w-full cursor-pointer text-start',
						FOCUS_RING,
					)}
				>
					<Flex as="span" align="center" gap="sm" className="min-w-0">
						{icon}

						<Flex as="span" align="center" gap="xs" className="min-w-0">
							<StepCount count={count}>
								<BreadcrumbLink current={current} className="font-semibold">
									{label}
								</BreadcrumbLink>
							</StepCount>

							{/* The gray marks the state at rest, so it is not a muted Text, whose ink on
							    glass is the ink of the hover. */}
							<Icon
								icon={<ChevronDown />}
								className="text-zinc-500 group-hover:text-zinc-950 dark:text-zinc-400 dark:group-hover:text-white"
							/>
						</Flex>
					</Flex>
				</button>
			</MenuTrigger>

			<MenuContent title={title}>{rows}</MenuContent>
		</Menu>
	)
}
