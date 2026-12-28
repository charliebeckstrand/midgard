'use client'

import type { User } from 'auth'
import { CircleUserRound, Library } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { useSharedId } from '../../hooks/use-shared-id'

/**
 * The menu of the signed-in user: send a verification link when the email is
 * not verified, open the account page, and sign out. On a shared page, it also
 * leads to the collection of the user.
 *
 * @remarks The items are `VerifyEmailMenuItem`, `AccountMenuItem`, and
 * `SignOutMenuItem` from `shared/auth`.
 */
export function UserMenu({ user }: { user: User }) {
	const isShared = useSharedId() !== undefined

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton icon={CircleUserRound} aria-label="Account" />
			</MenuTrigger>

			<MenuContent>
				{isShared && (
					<MenuItem href="/">
						<Icon icon={<Library />} />
						<MenuLabel>Your collection</MenuLabel>
					</MenuItem>
				)}

				<VerifyEmailMenuItem user={user} />

				<AccountMenuItem user={user} />

				<SignOutMenuItem />
			</MenuContent>
		</Menu>
	)
}
