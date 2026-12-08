'use client'

import type { User } from 'auth'
import { CircleUserRound } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { isVirtualClick } from 'ui/core'
import { useIntentLoad } from 'ui/hooks'
import { Icon } from 'ui/icon'
import type { UserMenuPanel } from './user-menu-panel'

/**
 * Loads the module of the menu, which carries the menu code of ui. The page
 * loads it in idle time after the hydration. Thus the home page does not load
 * the menu code before it hydrates, and the first press does not wait for it.
 */
const loadMenu = () => import('./user-menu-panel')

/** Props for {@link UserMenu}. */
export type UserMenuProps = {
	user: User
	/** The number of places that My places opens on, or `undefined` to show no count. */
	count?: number
	onAdd: () => void
	/** Opens My places. Without it, the menu has no My places item. */
	onList?: () => void
	/** The number of trips that My trips opens on, or `undefined` to show no count. */
	tripCount?: number
	onAddTrip: () => void
	/** Opens My trips. Without it, the menu has no My trips item. */
	onListTrips?: () => void
}

/**
 * The menu of the signed-in user: add a place or a trip, open their lists, and
 * sign out. A user whose email is not verified can also send a verification
 * link.
 *
 * @remarks The menu loads in idle time after the hydration. A pointer on the
 * button or a focus on it starts the load sooner. Until the first press, this
 * is the button of the menu alone. A press opens the menu, with its trigger in
 * place of the button. When the module is there, the menu opens in the render
 * of the press. Before that, it opens when the module arrives. A press from the
 * keyboard opens the menu on its first row, as a key opens the menu.
 *
 * The trigger replaces the button only on a press, not in idle time. A swap in
 * idle time can come between the pointer down and the click of a press, and
 * the press is then lost. A swap under a keyboard focus moves the focus to a
 * new element.
 */
export function UserMenu(props: UserMenuProps) {
	const [menu, setMenu] = useState<{
		module: { UserMenuPanel: typeof UserMenuPanel }
		byKey: boolean
	} | null>(null)

	const { request, preload } = useIntentLoad(loadMenu)

	if (menu !== null) return <menu.module.UserMenuPanel {...props} byKey={menu.byKey} />

	const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
		// A key or a screen reader press opens the menu on its first row, as it
		// opens the menu from its own trigger.
		const byKey = isVirtualClick(event.nativeEvent)

		request((module) => setMenu({ module, byKey }))
	}

	return (
		<Button
			variant="bare"
			aria-label="User menu"
			aria-haspopup="menu"
			aria-expanded={false}
			onPointerEnter={preload}
			onPointerDown={preload}
			onFocus={preload}
			onClick={handleClick}
		>
			<Icon icon={<CircleUserRound />} />
		</Button>
	)
}
