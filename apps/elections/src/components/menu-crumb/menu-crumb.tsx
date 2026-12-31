'use client'

import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { TrailMenu } from 'shared/trail'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'
import { Flex } from 'ui/structure/flex'

/** Props for {@link MenuCrumb}. */
export type MenuCrumbProps = {
	label: string
	/** The crumb is where the reader is. */
	current: boolean
	/**
	 * The label as a link, for a crumb that leads somewhere. Omit it for a crumb
	 * that leads nowhere.
	 */
	link?: ReactNode
	/** The items of the menu. */
	children: ReactNode
}

/**
 * A crumb with a menu, such as the office crumb of the Drawer. A crumb that
 * leads somewhere keeps its label as the link, and a chevron after it opens the
 * menu. A crumb that leads nowhere is one button of its label and its chevron,
 * so a press on any part of it opens the menu. In both forms the chevron is at
 * the same place, the label gives way to a mark when the row runs out of room,
 * and the chevron stays.
 */
export function MenuCrumb({ label, current, link, children }: MenuCrumbProps) {
	if (link === undefined) {
		return <TrailMenu label={label} current={current} rows={children} />
	}

	return (
		<Flex as="span" align="center" gap="xs" className="min-w-0">
			{link}

			<Menu placement="bottom-start">
				<MenuTrigger>
					<Button
						type="button"
						// The padding takes no room, so the crumb is as tall as its line and its
						// label stands on the line of the other crumbs.
						variant="flush"
						aria-label={`Switch from ${label}`}
						className="shrink-0"
					>
						<Icon icon={<ChevronDown />} />
					</Button>
				</MenuTrigger>

				<MenuContent>{children}</MenuContent>
			</Menu>
		</Flex>
	)
}
