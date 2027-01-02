'use client'

import type { User } from 'auth'
import { CircleUserRound, LogIn, Settings2 } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'

/** Props for {@link UserMenu}. */
export type UserMenuProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
	/** Opens the settings. */
	onSettings: () => void
}

/**
 * The menu of the signed-in user: send a verification link when the email is
 * not verified, open the account page, open the settings, and sign out. A visitor has only the settings and the sign-in.
 *
 * @remarks The items are `VerifyEmailMenuItem`, `AccountMenuItem`, and
 * `SignOutMenuItem` from `shared/auth`.
 */
export function UserMenu({ user, onSettings }: UserMenuProps) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton variant="flush" icon={CircleUserRound} aria-label="Account" />
			</MenuTrigger>

			<MenuContent>
				{user && (
					<>
						<VerifyEmailMenuItem user={user} />

						<AccountMenuItem user={user} />
					</>
				)}

				<MenuItem onAction={onSettings}>
					<Icon icon={<Settings2 />} />
					<MenuLabel>Settings</MenuLabel>
				</MenuItem>

				{user ? (
					<SignOutMenuItem />
				) : (
					<MenuItem href="/login">
						<Icon icon={<LogIn />} />
						<MenuLabel>Sign in</MenuLabel>
					</MenuItem>
				)}
			</MenuContent>
		</Menu>
	)
}
