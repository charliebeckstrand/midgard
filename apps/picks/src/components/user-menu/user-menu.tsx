'use client'

import type { User } from 'auth'
import { CircleUserRound } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'

/**
 * The menu of the signed-in user: the account page, sign out, and send a
 * verification link when the email is not verified. The account item
 * shows the email of the user.
 *
 * @remarks The items are `VerifyEmailMenuItem`, `AccountMenuItem`, and
 * `SignOutMenuItem` from `shared/auth`.
 */
export function UserMenu({ user }: { user: User }) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="plain" aria-label="User menu">
					<Icon icon={<CircleUserRound />} />
				</Button>
			</MenuTrigger>

			<MenuContent>
				<VerifyEmailMenuItem user={user} />

				<AccountMenuItem user={user} />

				<SignOutMenuItem />
			</MenuContent>
		</Menu>
	)
}
