'use client'

import type { User } from 'auth'
import { CircleUserRound } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { IconButton } from 'ui/icon-button'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'

/**
 * The menu of the signed-in user: send a verification link when the email is
 * not verified, open the account page, and sign out.
 *
 * @remarks The items are `VerifyEmailMenuItem`, `AccountMenuItem`, and
 * `SignOutMenuItem` from `shared/auth`.
 */
export function UserMenu({ user }: { user: User }) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton icon={CircleUserRound} aria-label="Account" />
			</MenuTrigger>

			<MenuContent>
				<VerifyEmailMenuItem user={user} />

				<AccountMenuItem user={user} />

				<SignOutMenuItem />
			</MenuContent>
		</Menu>
	)
}
